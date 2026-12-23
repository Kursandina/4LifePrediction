"""
server.py — 4Life Predict Intelligence Hub
Servidor HTTP local de alto rendimiento con API de ingesta en segundo plano.
Puerto: 8765
"""

import http.server
import socket
import socketserver
import os
import sys
import json
import re
import time
import zlib
from urllib.parse import urlparse, parse_qs, urlencode, unquote

# Asegurar directorio de trabajo
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
os.chdir(BASE_DIR)
import changes
import clock
import followups
import storage
DATA_DIR = storage.data_dir()
UPLOADS_DIR = os.path.join(DATA_DIR, 'uploads')
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(UPLOADS_DIR, exist_ok=True)

DATASET_FILE = os.path.join(DATA_DIR, 'dataset.json')

# Importar processor
import processor
import mailer
import auth
import countries
import country_summary
import preview
import posixpath
from urllib.parse import unquote
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

_uploads_sig = {}          # por país


def _dataset_file(code=None):
    """Dataset del país actual (Colombia conserva DATASET_FILE)."""
    code = code or countries.current()
    return DATASET_FILE if code == countries.LEGACY else countries.dataset_file(code)


def _uploads_dir(code=None):
    code = code or countries.current()
    d = UPLOADS_DIR if code == countries.LEGACY else countries.uploads_dir(code)
    os.makedirs(d, exist_ok=True)
    return d


def _sync_uploads_from_storage():
    """Con MongoDB, los reportes subidos viven en la base: se arman en disco temporal si faltan o cambiaron."""
    by_kind = {'target': [], 'dp': []}
    if not storage.enabled():
        return by_kind
    cc, udir = countries.current(), _uploads_dir()
    try:
        completed = storage.uploads_complete()
        sig = tuple(sorted((u['name'], u['size']) for u in completed))
        missing = any(not os.path.exists(os.path.join(udir, u['name'])) for u in completed)
        if sig != _uploads_sig.get(cc) or missing:
            storage.uploads_materialize(udir)
            _uploads_sig[cc] = sig
        for u in completed:
            p = os.path.join(udir, u['name'])
            if os.path.exists(p) and u.get('kind') in by_kind:
                by_kind[u['kind']].append(p)
    except Exception as e:
        print(f'[storage] no se pudieron preparar los reportes subidos: {e}')
    return by_kind


def find_candidate_files():
    """Busca automáticamente los archivos más recientes en MongoDB, import/, data/uploads/, Desktop y Downloads."""
    import glob
    storage_by_kind = _sync_uploads_from_storage()
    search_dirs = [
        countries.import_dir(),  # Carpeta prioritaria mensual (import/ para Colombia, import/<PAÍS>/ para los demás)
        _uploads_dir(),
    ]
    # Descargas/Escritorio solo para el país por defecto: en otros países no se sabría de cuál son los reportes
    if not os.environ.get('VERCEL') and countries.current() == countries.LEGACY:
        search_dirs.extend([
            os.path.expanduser(r'~\Downloads'),
            os.path.expanduser(r'~\Desktop'),
        ])

    target_candidates = list(storage_by_kind.get('target') or [])
    dp_candidates = list(storage_by_kind.get('dp') or [])

    for sdir in search_dirs:
        if not os.path.exists(sdir):
            continue
        # Target Report
        for pattern in ['*Target*.xls*', '*Target*.csv*', '*Who*is*Close*.xls*', '*Who*is*Close*.csv*']:
            for p in glob.glob(os.path.join(sdir, pattern)):
                if not os.path.basename(p).startswith('~$') and p not in target_candidates:
                    target_candidates.append(p)
        # Distributor Performance
        for pattern in ['*Distributor*Performance*.csv*', '*Distributor*Performance*.txt*', '*Distributor*Performance*.xls*']:
            for p in glob.glob(os.path.join(sdir, pattern)):
                if not os.path.basename(p).startswith('~$') and p not in dp_candidates:
                    dp_candidates.append(p)

    target_candidates.sort(key=lambda x: os.path.getmtime(x), reverse=True)
    dp_candidates.sort(key=lambda x: os.path.getmtime(x), reverse=True)

    def pick_best(candidates):
        if not candidates:
            return None
        first = candidates[0]
        csv_alts = [c for c in candidates if c.lower().endswith(('.csv', '.csv.gz'))]
        if csv_alts:
            if abs(os.path.getmtime(first) - os.path.getmtime(csv_alts[0])) < 3600:
                return csv_alts[0]
        return first

    best_target = pick_best(target_candidates)
    best_dp = pick_best(dp_candidates)

    return {
        'targetReport': best_target,
        'distributorPerformance': best_dp,
        'allFoundTargets': target_candidates[:3],
        'allFoundDPs': dp_candidates[:3]
    }

_cached_info = {}          # ruta del dataset -> (mtime, info)

def get_cached_dataset_info():
    if storage.enabled():
        try:
            m = storage.dataset_meta()
        except Exception as e:
            return {'exists': True, 'error': str(e)}
        if not m:
            return {'exists': False}
        return {'exists': True, 'generatedAt': m.get('generatedAt'), 'activeMonth': m.get('activeMonth'),
                'executionTimeSeconds': m.get('executionTimeSeconds'), 'stats': m.get('stats'),
                'fileSizeBytes': m.get('jsonBytes'), 'updatedBy': m.get('updatedBy'),
                'targetFile': m.get('targetFile'), 'dpFile': m.get('dpFile'),
                'importedFrom': m.get('importedFrom')}
    ds_file = _dataset_file()
    if not os.path.exists(ds_file):
        return {'exists': False}
    try:
        mtime = os.path.getmtime(ds_file)
        hit = _cached_info.get(ds_file)
        if hit and hit[0] == mtime:
            return hit[1]
        with open(ds_file, 'r', encoding='utf-8') as f:
            meta = json.load(f)
            info = {
                'exists': True,
                'generatedAt': meta.get('generatedAt'),
                'activeMonth': meta.get('activeMonth'),
                'executionTimeSeconds': meta.get('executionTimeSeconds'),
                'stats': meta.get('stats'),
                'fileSizeBytes': os.path.getsize(ds_file),
                'updatedBy': meta.get('updatedBy'),
                'targetFile': meta.get('targetFile'),
                'dpFile': meta.get('dpFile'),
                'importedFrom': meta.get('importedFrom'),
            }
            _cached_info[ds_file] = (mtime, info)
            return info
    except Exception as e:
        return {'exists': True, 'error': str(e)}


def get_dp_cache_info():
    """Metadatos del caché de Distributor Performance (MongoDB en nube o disco en local)."""
    if storage.enabled():
        try:
            m = storage.dp_cache_meta()
            if m:
                return {**m, 'exists': True}
        except Exception:
            pass
    return processor.get_dp_cache_info()


def _sync_dp_cache_down():
    """Sincroniza dp_cache.json.gz desde MongoDB al disco temporal si falta o quedó desactualizado."""
    if not storage.enabled():
        return
    try:
        m = storage.dp_cache_meta()
        if not m:
            return
        local_meta = processor.get_dp_cache_info()
        gz_path = countries.dp_cache_file()
        if os.path.exists(gz_path) and local_meta.get('dpKey') == m.get('dpKey'):
            return
        gz = storage.dp_cache_gz()
        if not gz:
            return
        os.makedirs(os.path.dirname(gz_path), exist_ok=True)
        with open(gz_path, 'wb') as f:
            f.write(gz)
        with open(gz_path + '.meta.json', 'w', encoding='utf-8') as f:
            json.dump({**m, 'exists': True}, f, ensure_ascii=False, separators=(',', ':'))
    except Exception as e:
        print(f'[dp_cache] no se pudo descargar de MongoDB: {e}')


def _sync_dp_cache_up(result):
    """Guarda dp_cache.json.gz en MongoDB cuando se parseó un DP nuevo o aún no existe en nube."""
    if not storage.enabled():
        return
    try:
        info = result.get('dpCacheInfo') or {}
        if info.get('cached') and storage.dp_cache_meta():
            return
        gz_path = countries.dp_cache_file()
        if not os.path.exists(gz_path):
            return
        with open(gz_path, 'rb') as f:
            gz = f.read()
        meta = processor.get_dp_cache_info()
        meta.pop('exists', None)
        storage.dp_cache_put(gz, meta)
    except Exception as e:
        print(f'[dp_cache] no se pudo subir a MongoDB: {e}')


def describe_candidates(c):
    """Nombre, fecha y tamaño de los reportes detectados + si son más nuevos que el dataset actual."""
    ds_file = _dataset_file()
    ds_m = os.path.getmtime(ds_file) if os.path.exists(ds_file) else 0
    if storage.enabled():
        try:
            ga = (storage.dataset_meta() or {}).get('generatedAt')
            ds_m = datetime.fromisoformat(ga).timestamp() if ga else 0
        except Exception:
            ds_m = 0
    out = {}
    for key, path in (('target', c.get('targetReport')), ('dp', c.get('distributorPerformance'))):
        if path and os.path.exists(path):
            m = os.path.getmtime(path)
            out[key] = {'name': os.path.basename(path), 'modified': clock.from_timestamp(m).isoformat(timespec='seconds'),
                        'sizeMB': round(os.path.getsize(path) / 1e6, 1), 'newerThanDataset': m > ds_m + 5}
        else:
            out[key] = None
    out['anyNewer'] = any(v and v['newerThanDataset'] for v in (out['target'], out['dp']))
    return out


ALLOWED_UPLOAD_EXT = ('.csv', '.txt', '.xls', '.xlsx', '.xlsb',
                      '.csv.gz', '.txt.gz', '.xls.gz', '.xlsx.gz', '.xlsb.gz',
                      '.json', '.json.gz')           # .json/.json.gz: dataset ya procesado (dataset_PAÍS_AAAA-MM-DD)
DATASET_NAME_RE = re.compile(r'^dataset_([A-Z]{2})_(\d{4}-\d{2}-\d{2})\.json(\.gz)?$')
EXPORT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'exports')


def export_name(code=None, day=None):
    """Nombre del dataset listo para enviar a la nube: dataset_<PAÍS>_<AAAA-MM-DD del día de carga>.json"""
    return f'dataset_{(code or countries.current()).upper()}_{day or clock.now().strftime("%Y-%m-%d")}.json'


def _export_dataset():
    """Tras procesar en local: copia el dataset del país a exports/ con el nombre dataset_<PAÍS>_<fecha>.json."""
    if os.environ.get('VERCEL') or storage.enabled():
        return None
    try:
        os.makedirs(EXPORT_DIR, exist_ok=True)
        name = export_name()
        import shutil
        shutil.copyfile(_dataset_file(), os.path.join(EXPORT_DIR, name))
        return name
    except OSError as e:
        print(f'[export] no se pudo copiar el dataset: {e}')
        return None


def _import_dataset(name, raw, updated_by=None):
    """Instala un dataset ya procesado (subido como dataset_<PAÍS>_<fecha>.json[.gz]) sin procesar nada en la nube."""
    m = DATASET_NAME_RE.match(name)
    if not m:
        raise ValueError('El nombre debe ser dataset_<PAÍS>_<AAAA-MM-DD>.json, por ejemplo dataset_CA_2026-12-21.json.')
    code = m.group(1)
    if code != countries.current():
        raise ValueError(f'Ese dataset es del país {code} y estás en {countries.current()}. Cambia de país arriba a la derecha y vuelve a subirlo.')
    if raw[:2] == b'\x1f\x8b':
        raw_gz = raw
        raw = zlib.decompress(raw, 16 + zlib.MAX_WBITS)
    else:
        raw_gz = None
    try:
        data = json.loads(raw.decode('utf-8'))
    except ValueError:
        raise ValueError('El archivo no es un dataset válido (no se pudo leer como JSON).')
    if not isinstance(data, dict) or not data.get('activeMonth') or not ('rows' in data or 'affiliates' in data):
        raise ValueError('El archivo no parece un dataset procesado de 4Life (falta activeMonth o los afiliados).')
    meta = {'generatedAt': data.get('generatedAt'), 'activeMonth': data.get('activeMonth'),
            'executionTimeSeconds': data.get('executionTimeSeconds'), 'stats': data.get('stats'),
            'country': code, 'importedFrom': name, 'updatedBy': updated_by}
    _install_models(code, data.get('forecastModel') or {})
    if storage.enabled():
        storage.dataset_put(None if raw_gz is not None else raw, meta, gz_bytes=raw_gz, json_len=len(raw))
    else:
        f = _dataset_file()
        os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f, 'wb') as fh:
            fh.write(raw)
        with open(f + '.gz', 'wb') as fh:
            fh.write(raw_gz if raw_gz is not None else __import__('gzip').compress(raw, compresslevel=1))
    _cached_info.clear()
    return {'activeMonth': data.get('activeMonth'), 'country': code, 'name': name}

def _install_models(code, fm):
    """Los coeficientes entrenados en local viajan dentro del dataset: se guardan en MongoDB para las cargas de la nube."""
    if not storage.enabled() or not fm.get('models') or not fm.get('churnModel') or not fm.get('trainedAt'):
        return
    try:
        old = storage.models_get(code)
        if old and (old.get('trainedAt') or '') >= fm['trainedAt']:
            return
        storage.models_put(code, {'trainedAt': fm['trainedAt'], 'dpKey': None, 'calib_curve': fm['models'],
                                  'rank_stats': fm.get('rankStats'), 'bt_metrics': fm.get('backtest'),
                                  'churn_res': {'metrics': fm.get('churn'), 'model': fm['churnModel'],
                                                'retention': fm.get('retention')}})
    except Exception as e:
        print(f'[modelos] no se pudieron guardar los del dataset importado: {e}')


MAX_UPLOAD_BYTES = 400 * 1024 * 1024
_PROC = {'country': None, 'running': False, 'stage': '', 'pct': 0, 'result': None, 'error': None, 'startedAt': None, 'warning': None, 'check': None}
_PROC_LOCK = threading.Lock()


def classify_report(name, head):
    """'target' | 'dp' | None según el nombre del archivo o su encabezado (soporta .gz)."""
    if DATASET_NAME_RE.match(name):
        return 'dataset'
    n = name.lower()
    if 'target' in n or ('who' in n and 'close' in n):
        return 'target'
    if 'distributor' in n and 'performance' in n:
        return 'dp'
    raw = head
    if isinstance(raw, (bytes, bytearray)) and raw[:2] == b'\x1f\x8b':
        try:
            raw = zlib.decompressobj(16 + zlib.MAX_WBITS).decompress(bytes(raw))
        except Exception:
            pass
    h = raw.decode('utf-8', errors='ignore').lower() if isinstance(raw, (bytes, bytearray)) else str(raw).lower()
    if 'frontlineenrolled' in h and 'distid' in h:
        return 'target'
    if 'distributor performance' in h or ('distid' in h and 'parameters' in h):
        return 'dp'
    return None


def _read_target(path):
    try:
        return processor.process_target_report(path)
    except Exception:
        return None                       # run_integration lo vuelve a leer y reporta el error


def _parallel(*tasks):
    """Ejecuta tareas de red a la vez (cada hilo con el país actual, que es por hilo) y propaga el primer error."""
    code = countries.current()

    def run(fn):
        countries.set_current(code)
        return fn()

    with ThreadPoolExecutor(len(tasks)) as ex:
        for f in [ex.submit(run, t) for t in tasks]:
            f.result()


def _before_process(need_dp_cache=True):
    """Con MongoDB: baja los snapshots previos (para medir precisión real) antes de procesar."""
    if storage.enabled():
        import snapshots
        tasks = [lambda: storage.snapshots_down(snapshots.default_snap_dir()),
                 storage.dataset_gz]                  # queda en caché para comparar con la carga anterior
        if need_dp_cache:
            tasks.append(_sync_dp_cache_down)
        _parallel(*tasks)


def _after_process(result, keep=(), meta_extra=None):
    """Con MongoDB: guarda el dataset nuevo, los snapshots y borra los reportes subidos (ya no hacen falta)."""
    if not storage.enabled():
        return
    import snapshots
    ds_file = _dataset_file()
    ds_gz = ds_file + '.gz'
    meta = {'generatedAt': result.get('generatedAt'), 'activeMonth': result.get('activeMonth'),
            'executionTimeSeconds': result.get('executionTimeSeconds'), 'stats': result.get('stats'),
            'country': countries.current()}
    if meta_extra:
        meta.update({k: v for k, v in meta_extra.items() if v is not None})

    def save_dataset():
        if os.path.exists(ds_gz):
            with open(ds_gz, 'rb') as f:
                gz = f.read()
            storage.dataset_put(None, meta, gz_bytes=gz, json_len=result.get('_jsonBytes'))
        else:
            with open(ds_file, 'rb') as f:
                raw = f.read()
            storage.dataset_put(raw, meta)

    _parallel(save_dataset,
              lambda: storage.snapshots_up(snapshots.default_snap_dir(), changed=(result.get('activeMonth'), 'accuracy_log')),
              lambda: _sync_dp_cache_up(result))
    storage.uploads_clear(keep_names=keep)          # el Distributor Performance usado se conserva para el próximo Target
    _clear_local_uploads(keep)


def _clear_local_uploads(keep=()):
    _uploads_sig.pop(countries.current(), None)
    udir = _uploads_dir()
    for fn in os.listdir(udir):
        if fn in keep:
            continue
        try:
            os.remove(os.path.join(udir, fn))
        except OSError:
            pass


def _execute_process(target_f, dp_f, force=False, progress=None, updated_by=None, target_data=None, dp_clean=None, retrain=False):
    """Ejecuta la integración completa (compartido entre modo síncrono/Vercel y hilo en segundo plano).
    target_data / dp_clean: reportes ya limpios enviados por el navegador (no se lee ningún archivo)."""
    t0 = time.time()
    _before_process(need_dp_cache=not dp_clean)
    previous = changes.load_previous(_dataset_file(), processor.RANK_BY_ID)
    target_data = target_data or _read_target(target_f)
    check = None
    if target_data:
        check = changes.review(previous, *target_data, processor.PARSE_STATS.get('target') or {})
        if check['alerts'] and not force:
            raise changes.NeedsConfirm(check)
    result = processor.run_integration(target_f, dp_f, progress=progress, target_data=target_data, dp_clean=dp_clean, retrain=retrain,
                                       previous=previous)
    result['check'] = check
    _cached_info.clear()
    dp_name = os.path.basename(dp_f) if dp_f else ((result.get('dpCacheInfo') or {}).get('dpFile') or 'DP caché')
    _after_process(result, keep=(os.path.basename(dp_f),) if dp_f else (), meta_extra={
        'updatedBy': updated_by, 'targetFile': os.path.basename(target_f), 'dpFile': dp_name,
    })
    result['exportFile'] = _export_dataset()
    dp_last = (result.get('monthsTracked') or [None])[0]
    warning = None
    if dp_last and result.get('activeMonth'):
        y, m = [int(x) for x in result['activeMonth'].split('-')]
        exp = f'{y - 1}-12' if m == 1 else f'{y}-{m - 1:02d}'
        if dp_last != exp:
            warning = (f'El Distributor Performance llega hasta {dp_last} y el Target Report es de {result["activeMonth"]}: '
                       f'lo esperado es {exp}. Revisa que ambos reportes sean del mismo corte.')
    return result, round(time.time() - t0, 2), warning


# ───────────── Importación directa: datos ya limpios desde el navegador (js/csvworker.js) ─────────────
MAX_BATCH_BYTES = 4_400_000               # Vercel corta en 4,5 MB
MAX_BATCH_RAW = 250 * 1024 * 1024         # tope descomprimido por lote (protege de un gzip malicioso)
_UPLOAD_ID_RE = re.compile(r'^[A-Za-z0-9-]{8,64}$')


def _batch_dir(upload_id):
    return os.path.join(DATA_DIR, 'batches', f'{countries.current()}_{upload_id}')


def _batch_put(upload_id, idx, total, data):
    if storage.enabled():
        return storage.batch_put(upload_id, idx, total, data)
    d = _batch_dir(upload_id)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, f'{idx}.gz'), 'wb') as f:
        f.write(data)
    return len(os.listdir(d))


def _batch_get_all(upload_id, total):
    if storage.enabled():
        return storage.batch_get_all(upload_id, total)
    out = []
    for i in range(total):
        with open(os.path.join(_batch_dir(upload_id), f'{i}.gz'), 'rb') as f:
            out.append(f.read())
    return out


def _batch_clear(upload_id):
    if storage.enabled():
        return storage.batch_clear(upload_id)
    import shutil
    shutil.rmtree(_batch_dir(upload_id), ignore_errors=True)


def _decode_batch(gz):
    def bad_constant(name):
        raise ValueError(f'Número inválido en los datos: {name}')

    try:
        d = zlib.decompressobj(16 + zlib.MAX_WBITS)          # gzip en memoria, con tope de tamaño
        raw = d.decompress(gz, MAX_BATCH_RAW)
        if d.unconsumed_tail:
            raise ValueError('El lote descomprimido es demasiado grande.')
        if not d.eof:
            raise ValueError('El lote llegó incompleto; reintenta.')
        data = json.loads(raw, parse_constant=bad_constant)
    except zlib.error:
        raise ValueError('El lote no es un gzip válido.')
    if not isinstance(data, dict) or data.get('v') != 1 or not (data.get('target') or data.get('dp')):
        raise ValueError('Formato de datos no reconocido. Recarga la página y reintenta.')
    return data


def _preview_clean(batches):
    """La misma vista previa, con los datos limpios que envió el navegador. No guarda nada."""
    data = [_decode_batch(b) for b in batches]
    names = data[0].get('meta') or {}
    name_of = lambda kind, default: os.path.basename(str((names.get(kind) or {}).get('name') or default))[:120]
    targets = [d['target'] for d in data if d.get('target')]
    dps = [d['dp'] for d in data if d.get('dp')]
    try:
        target = performance = None
        if targets:
            month, people = processor.target_from_clean(targets)
            target = (month, people, name_of('target', 'Target Report'))
        if dps:
            months, hist = processor.dp_from_clean(dps)
            performance = (months, hist, dict(processor.PARSE_STATS.get('dp') or {}), name_of('dp', 'Distributor Performance'), False)
        elif get_dp_cache_info().get('exists'):
            _sync_dp_cache_down()
            cached = processor._load_dp_cache()
            if cached:
                performance = (cached['monthsList'], cached['dpHistory'], cached.get('dpStats') or {},
                               (cached.get('signature') or {}).get('name') or 'Distributor Performance', True)
        return {'success': True, 'kind': 'preview', 'preview': preview.build(_dataset_file(), target, performance)}
    except (KeyError, IndexError, TypeError) as e:
        raise ValueError(f'Los datos llegaron con un formato inesperado ({type(e).__name__}). Recarga la página y reintenta.')


def _import_clean(batches, force=False, retrain=False, updated_by=None):
    """Une los lotes y calcula. Solo Distributor Performance: queda guardado a la espera del Target Report."""
    import hashlib
    t0 = time.time()
    data = [_decode_batch(b) for b in batches]
    targets = [d['target'] for d in data if d.get('target')]
    dps = [d['dp'] for d in data if d.get('dp')]
    names = data[0].get('meta') or {}
    name_of = lambda kind, default: os.path.basename(str((names.get(kind) or {}).get('name') or default))[:120]
    try:
        dp_clean = None
        if dps:
            dp_name = name_of('dp', 'Distributor Performance')
            digest = hashlib.sha256(b''.join(batches)).hexdigest()[:16]
            size = int((names.get('dp') or {}).get('size') or 0)
            dp_clean = (dps, {'name': dp_name, 'size': size, 'headSha': digest, 'key': f'{dp_name}:{size}:{digest}'})
        if not targets:
            months, hist, _, _ = processor.store_dp_clean(*dp_clean)
            _sync_dp_cache_up({})
            if storage.enabled():
                storage.uploads_clear(kind='dp')              # un DP crudo anterior no debe ganarle a este
                _clear_local_uploads()
            return {'success': True, 'kind': 'dp', 'dpFile': dp_name, 'affiliates': len(hist), 'lastClosedMonth': months[0],
                    'seconds': round(time.time() - t0, 1)}
        target_data = processor.target_from_clean(targets)
        if not target_data[1]:
            raise ValueError('El Target Report no trae afiliados válidos.')
    except (KeyError, IndexError, TypeError) as e:
        raise ValueError(f'Los datos llegaron con un formato inesperado ({type(e).__name__}). Recarga la página y reintenta.')
    target_name = name_of('target', 'Target Report')
    result, _, warning = _execute_process(target_name, None, force=force, updated_by=updated_by,
                                          target_data=target_data, dp_clean=dp_clean, retrain=retrain)
    total_t = round(time.time() - t0, 2)
    return {'success': True, 'kind': 'full', 'executionTimeSeconds': total_t, 'seconds': round(total_t, 1),
            'activeMonth': result.get('activeMonth'), 'stats': result.get('stats'), 'targetFile': target_name,
            'dpFile': (result.get('dpCacheInfo') or {}).get('dpFile') or 'DP caché', 'exportFile': result.get('exportFile'),
            'warning': warning, 'check': result.get('check')}


def _run_process_thread(target_f, dp_f, force, country=None, updated_by=None):
    countries.set_current(country)

    def prog(stage, pct):
        _PROC['stage'], _PROC['pct'] = stage, pct

    try:
        result, total_t, warning = _execute_process(target_f, dp_f, force=force, progress=prog, updated_by=updated_by)
        dp_name = os.path.basename(dp_f) if dp_f else ((result.get('dpCacheInfo') or {}).get('dpFile') or 'DP caché')
        _PROC.update({'country': countries.current(), 'result': {'activeMonth': result.get('activeMonth'), 'stats': result.get('stats'),
                                 'seconds': round(total_t, 1), 'targetFile': os.path.basename(target_f),
                                 'dpFile': dp_name, 'exportFile': result.get('exportFile'), 'check': result.get('check')},
                      'warning': warning, 'error': None, 'pct': 100, 'stage': 'Listo'})
    except changes.NeedsConfirm as e:
        _PROC.update({'error': str(e), 'check': e.check, 'result': None, 'stage': 'Por confirmar'})
    except Exception as e:
        import traceback
        traceback.print_exc()
        _PROC.update({'error': str(e), 'result': None, 'stage': 'Error'})
    finally:
        _PROC['running'] = False


class IntelligenceHubHandler(http.server.SimpleHTTPRequestHandler):
    
    # Rutas públicas: solo la carcasa de la app (sin datos). Todo lo demás exige sesión o se niega.
    PUBLIC_FILES = ('/', '/index.html')
    PUBLIC_PREFIXES = ('/css/', '/js/', '/img/', '/data/geo/', '/templates/')
    AUTH_FILES = ('/data/dataset.json', '/data/dataset.json.gz', '/api/dataset')
    AUTH_OPEN_API = ('/api/auth/config', '/api/auth/google', '/api/auth/logout', '/api/auth/me')
    # Rutas que no dependen de un país concreto
    COUNTRY_FREE = ('/api/auth/', '/api/admin/', '/api/countries')
    ADMIN_API_PREFIXES = ('/api/admin', '/api/email', '/api/contacts')
    # Cargar archivos y procesar: administradores, o usuarios con permiso de edición sobre el país elegido
    EDIT_API_PREFIXES = ('/api/upload', '/api/preview', '/api/process', '/api/import/', '/api/models/', '/api/dataset/export')

    CSP = ("default-src 'self'; "
           "script-src 'self' 'unsafe-inline' https://accounts.google.com https://cdn.sheetjs.com; "
           "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; "
           "font-src 'self' data: https://fonts.gstatic.com; "
           "img-src 'self' data: https://*.googleusercontent.com; "
           "frame-src https://accounts.google.com; "
           "connect-src 'self' https://accounts.google.com; "
           "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")

    def end_headers(self):
        # Siempre revalidar archivos estáticos: evita ver CSS/JS viejos tras una actualización
        self.send_header('Cache-Control', 'no-store' if self.path.startswith(('/api/', '/data/')) else 'no-cache, must-revalidate')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'same-origin')
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
        self.send_header('Content-Security-Policy', self.CSP)
        if auth.secure_cookie():
            self.send_header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
        super().end_headers()

    # ───── Autenticación / autorización ─────
    def _user(self):
        """Usuario de la sesión. Con el login desactivado (solo desarrollo) es un administrador local."""
        if not auth.auth_enabled():
            return {'email': 'local', 'name': 'Local', 'role': 'admin', 'open': True}
        return auth.session_from_cookie_header(self.headers.get('Cookie'))

    def _same_origin(self):
        origin = self.headers.get('Origin')
        if not origin:
            return True
        from urllib.parse import urlparse as _up
        host = (self.headers.get('X-Forwarded-Host') or self.headers.get('Host') or '').split(',')[0].strip().lower()
        return (_up(origin).netloc or '').lower() == host

    def _normalize_vercel_path(self):
        """Restaura la ruta original cuando Vercel reescribe hacia /api/index.py?__path=..."""
        parsed = urlparse(self.path)
        qs = parse_qs(parsed.query, keep_blank_values=True)
        orig = (qs.pop('__path', None) or [None])[0]
        if not orig and parsed.path == '/api/index.py':
            for hdr in ('x-invoke-path', 'x-forwarded-uri', 'x-original-url'):
                val = self.headers.get(hdr)
                if val and val != '/api/index.py':
                    orig = urlparse(val).path
                    break
        if orig:
            if not orig.startswith('/'):
                orig = '/' + orig
            clean_q = urlencode(qs, doseq=True)
            self.path = orig + ('?' + clean_q if clean_q else '')
            parsed = urlparse(self.path)
        return parsed

    def _static_policy(self, path):
        """'public' | 'auth' | 'deny' para una ruta que no es /api."""
        norm = posixpath.normpath(unquote(path))
        if '..' in norm.split('/') or '\\' in norm:
            return 'deny'
        if norm in self.PUBLIC_FILES or norm.startswith(self.PUBLIC_PREFIXES):
            return 'public'
        if norm in self.AUTH_FILES:
            return 'auth'
        return 'deny'

    def _admin_ok(self):
        """Operaciones de administración: rol admin con login; sin login, solo desde localhost."""
        if auth.auth_enabled():
            u = self._user()
            return bool(u and u['role'] == 'admin')
        return self._is_local_request()

    def _edit_ok(self, user):
        """Cargar/procesar datos del país actual: admin o permiso de edición sobre ese país."""
        if not auth.auth_enabled():
            return self._is_local_request()
        return auth.can_edit_country(user, countries.current())

    def _gate(self, parsed, method):
        """True si la petición puede continuar; si no, ya respondió."""
        path = parsed.path
        countries.set_current(None)          # el hilo puede reutilizarse: parte siempre del país por defecto
        if method == 'POST' and not self._same_origin():
            self.send_json({'error': 'forbidden', 'message': 'Origen no permitido.'}, status=403)
            return False
        if path.startswith('/api/'):
            if path in self.AUTH_OPEN_API:
                return True
            user = self._user()
            if not user:
                self.send_json({'error': 'auth_required', 'message': 'Inicia sesión.'}, status=401)
                return False
            if path.startswith(self.ADMIN_API_PREFIXES) and not self._admin_ok():
                self.send_json({'error': 'forbidden', 'message': 'Solo administradores.'}, status=403)
                return False
            if self._select_country(parsed, user) is None:
                return False
            if path.startswith(self.EDIT_API_PREFIXES) and not self._edit_ok(user):
                self.send_json({'error': 'forbidden', 'message': 'Solo puedes ver este país; no tienes permiso para editarlo.'}, status=403)
                return False
            return True
        policy = self._static_policy(path)
        if policy == 'deny':
            self.send_json({'error': 'not_found'}, status=404)
            return False
        if policy == 'auth':
            user = self._user()
            if not user:
                self.send_json({'error': 'auth_required', 'message': 'Inicia sesión.'}, status=401)
                return False
            return self._select_country(parsed, user) is not None
        return True

    def _select_country(self, parsed, user):
        """Fija el país de la petición (?country=XX) comprobando que el usuario pueda verlo.
        Sin parámetro: el primer país permitido (Colombia si lo tiene). Responde el error y devuelve None si no procede."""
        path = parsed.path
        if path.startswith(self.COUNTRY_FREE):
            countries.set_current(None)
            return countries.current()
        asked = ((parse_qs(parsed.query).get('country') or [''])[0] or '').strip().upper()
        if asked:
            if not countries.valid(asked):
                self.send_json({'error': 'unknown_country', 'message': f'País desconocido: {asked[:8]}.'}, status=400)
                return None
            code = asked
        else:
            code = self._default_country(user)
        if not auth.can_access_country(user, code):
            self.send_json({'error': 'forbidden', 'message': 'No tienes acceso a este país.'}, status=403)
            return None
        countries.set_current(code)
        return code

    def _default_country(self, user):
        base = countries.default_code()
        if auth.can_access_country(user, base):
            return base
        allowed = [c['code'] for c in countries.list_countries() if auth.can_access_country(user, c['code'])]
        return allowed[0] if allowed else base

    def _client_ip(self):
        fwd = (self.headers.get('X-Forwarded-For') or '').split(',')[0].strip()
        return fwd or (self.client_address[0] if self.client_address else 'unknown')

    def _handle_auth_api(self, method, parsed):
        path = parsed.path
        if not path.startswith('/api/auth/') and not path.startswith('/api/admin/') and path not in ('/api/countries', '/api/countries/summary'):
            return False
        try:
            if path == '/api/auth/config' and method == 'GET':
                u = None
                cfg_err = None
                try:
                    u = self._user()
                except Exception as e:
                    cfg_err = str(e)
                user_info = ({'email': u['email'], 'name': u['name'], 'role': u['role'], 'open': bool(u.get('open')),
                              'countries': u.get('countries') or ['*'],
                              'editCountries': u.get('editCountries') or []} if u else None)
                return self.send_json({'enabled': auth.auth_enabled(), 'clientId': auth.client_id() or None,
                                       'chunkedUpload': storage.enabled(),
                                       'serverless': bool(os.environ.get('VERCEL')),
                                       'user': user_info,
                                       **({'error': cfg_err} if cfg_err else {})}) or True
            if path == '/api/auth/me' and method == 'GET':
                u = self._user()
                if not u:
                    return self.send_json({'error': 'auth_required'}, status=401) or True
                return self.send_json({'email': u['email'], 'name': u['name'], 'role': u['role'], 'open': bool(u.get('open')),
                                       'countries': u.get('countries') or ['*'],
                                       'editCountries': u.get('editCountries') or []}) or True
            if path == '/api/auth/google' and method == 'POST':
                if not auth.LOGIN_LIMITER.allow(self._client_ip()):
                    return self.send_json({'error': 'rate_limited', 'message': 'Demasiados intentos. Espera un minuto.'}, status=429) or True
                body = json.loads(self._read_body(20_000) or '{}')
                try:
                    claims = auth.verify_google_id_token(str(body.get('credential') or ''))
                except auth.AuthError as e:
                    auth.audit('login_failed', ip=self._client_ip(), reason=str(e))
                    return self.send_json({'error': 'invalid_token', 'message': str(e)}, status=401) or True
                role = auth.role_of(claims['email'])
                if not role:
                    auth.audit('login_denied', email=claims['email'], ip=self._client_ip())
                    return self.send_json({'error': 'not_authorized',
                                           'message': f'{claims["email"]} no está autorizado. Pide acceso a un administrador.'}, status=403) or True
                cookie = auth.cookie_header(auth.make_session(claims['email'], claims['name']))
                auth.audit('login', email=claims['email'], role=role, ip=self._client_ip())
                body_out = json.dumps({'email': claims['email'], 'name': claims['name'], 'role': role}, ensure_ascii=False).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Set-Cookie', cookie)
                self.send_header('Content-Length', str(len(body_out)))
                self.end_headers()
                self.wfile.write(body_out)
                return True
            if path == '/api/auth/logout' and method == 'POST':
                u = self._user()
                if u:
                    auth.audit('logout', email=u['email'])
                body_out = b'{"ok":true}'
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Set-Cookie', auth.cookie_header('', max_age=0))
                self.send_header('Content-Length', str(len(body_out)))
                self.end_headers()
                self.wfile.write(body_out)
                return True
            if path == '/api/countries/summary' and method == 'GET':
                u = self._user()
                allowed = [c for c in countries.list_countries() if auth.can_access_country(u, c['code'])]
                return self.send_json({'countries': country_summary.for_countries(allowed, _dataset_file)}) or True
            if path == '/api/countries' and method == 'GET':
                u = self._user()
                allowed = [c for c in countries.list_countries() if auth.can_access_country(u, c['code'])]
                dflt = self._default_country(u)
                return self.send_json({'default': dflt, 'canCreate': bool(u and u.get('role') == 'admin'),
                                       'countries': [{k: c.get(k) for k in ('code', 'name', 'flag', 'currency', 'geo', 'custom')}
                                                     for c in allowed]}) or True
            if path == '/api/admin/countries' and method == 'POST':
                u = self._user()
                body = json.loads(self._read_body(20_000) or '{}')
                if body.get('action') == 'delete':
                    code = str(body.get('code') or '').strip().upper()
                    if str(body.get('confirm') or '').strip().upper() != code:
                        raise ValueError('Escribe el código del país para confirmar que quieres borrarlo.')
                    if _PROC['running'] and _PROC.get('country') == code:
                        raise ValueError('Ese país se está procesando. Espera a que termine.')
                    countries.delete_country(code)
                    auth.forget_country(code)
                    _cached_info.clear()
                    _uploads_sig.pop(code, None)
                    country_summary.forget(code)
                    auth.audit('country_deleted', by=u['email'], country=code)
                    return self.send_json({'success': True}) or True
                c = countries.add_country(body.get('code'), body.get('name'), body.get('currency') or 'USD', body.get('flag') or '🏳️')
                auth.audit('country_created', by=u['email'], country=c['code'], name=c['name'])
                return self.send_json({'success': True, 'country': c}) or True
            if path == '/api/admin/audit' and method == 'GET':
                return self.send_json({'events': auth.read_audit(100)}) or True
            if path == '/api/admin/users':
                u = self._user()
                if method == 'GET':
                    return self.send_json({'users': auth.list_users(), 'me': u['email'], 'open': bool(u.get('open'))}) or True
                if method == 'POST':
                    body = json.loads(self._read_body(20_000) or '{}')
                    action = body.get('action', 'set')
                    if action == 'remove':
                        auth.remove_user(body.get('email'), u['email'])
                        auth.audit('user_removed', by=u['email'], email=str(body.get('email')).lower())
                    else:
                        email_ = str(body.get('email') or '').strip().lower()
                        if 'countries' in body:
                            allowed = body.get('countries')
                            if isinstance(allowed, list):
                                bad = [x for x in allowed if str(x) != '*' and not countries.valid(str(x))]
                                if bad:
                                    raise ValueError('País desconocido: ' + ', '.join(str(b)[:8] for b in bad))
                        else:   # al cambiar solo el rol se conservan sus países
                            prev = next((x for x in auth.list_users() if x['email'] == email_), None)
                            allowed = prev.get('countries') if prev else None
                        if 'editCountries' in body:
                            editable = body.get('editCountries')
                            if isinstance(editable, list):
                                bad = [x for x in editable if str(x) != '*' and not countries.valid(str(x))]
                                if bad:
                                    raise ValueError('País desconocido: ' + ', '.join(str(b)[:8] for b in bad))
                        else:
                            prev = next((x for x in auth.list_users() if x['email'] == email_), None)
                            editable = prev.get('editCountries') if prev else None
                        auth.set_user(body.get('email'), body.get('role', 'viewer'), u['email'], allowed, editable)
                        auth.audit('user_set', by=u['email'], email=email_, role=body.get('role', 'viewer'),
                                   countries=allowed if allowed is not None else ['*'], editCountries=editable or [])
                    return self.send_json({'success': True, 'users': auth.list_users()}) or True
        except ValueError as e:
            return self.send_json({'success': False, 'error': str(e), 'message': str(e)}, status=400) or True
        except Exception as e:
            return self.send_json({'success': False, 'error': 'server_error', 'message': str(e)}, status=500) or True
        return self.send_json({'error': 'not_found'}, status=404) or True

    def log_date_time_string(self):
        return clock.stamp()

    def log_message(self, format, *args):
        sys.stdout.write(f"[{self.log_date_time_string()}] {format % args}\n")
        sys.stdout.flush()

    def send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        # Sin CORS: la app y la API comparten origen.
        self.send_response(204)
        self.end_headers()

    def _is_local_request(self):
        """Solo localhost: cliente loopback, Host de loopback y Origin (si existe) del mismo host."""
        from urllib.parse import urlparse as _up
        ip = self.client_address[0]
        if ip not in ('127.0.0.1', '::1', '::ffff:127.0.0.1'):
            return False
        host = (self.headers.get('Host') or '').rsplit(':', 1)[0].strip('[]').lower()
        if host not in ('localhost', '127.0.0.1', '::1'):
            return False
        origin = self.headers.get('Origin')
        if origin:
            oh = (_up(origin).hostname or '').lower()
            if oh not in ('localhost', '127.0.0.1', '::1'):
                return False
        return True

    def _read_body(self, max_bytes=6_000_000):
        n = int(self.headers.get('Content-Length') or 0)
        if n > max_bytes:
            raise ValueError('Cuerpo demasiado grande')
        return self.rfile.read(n).decode('utf-8', errors='replace') if n else ''

    def _handle_email_api(self, method, parsed):
        """/api/email/* y /api/contacts: devuelve True si manejó la ruta."""
        path = parsed.path
        if not (path.startswith('/api/email/') or path.startswith('/api/contacts')):
            return False
        if not self._is_local_request():
            self.send_json({'error': 'forbidden', 'message': 'Solo disponible desde localhost.'}, status=403)
            return True
        q = parse_qs(parsed.query)
        try:
            if method == 'GET':
                if path == '/api/email/status':
                    cfg = mailer.load_config()
                    smtp = cfg['smtp']
                    contacts = mailer.load_contacts()
                    return self.send_json({
                        'kinds': mailer.KINDS,
                        'liveSendEnabled': cfg['liveSendEnabled'],
                        'smtpConfigured': bool(smtp.get('host') and smtp.get('username') and os.environ.get(smtp.get('passwordEnv') or 'FOURLIFE_SMTP_PASSWORD')),
                        'passwordEnv': smtp.get('passwordEnv'),
                        'contacts': {'total': len(contacts), 'withEmail': sum(1 for c in contacts.values() if c['email']),
                                     'optout': sum(1 for c in contacts.values() if c['optout'])},
                        'config': {k: cfg[k] for k in ('smtp', 'from', 'replyTo', 'unsubscribeEmail', 'liveSendEnabled',
                                                        'showProbabilityToAffiliate', 'limits', 'segments', 'schedule')},
                        'configError': cfg.get('_error'),
                        'sentToday': mailer._sent_today(mailer.read_log(0)),
                    }) or True
                if path == '/api/email/plan':
                    kind = (q.get('kind') or ['avance'])[0]
                    plan = mailer.build_plan(kind)
                    return self.send_json({'kind': kind, 'summary': mailer.plan_summary(plan),
                                           'items': mailer.public_plan(plan)}) or True
                if path == '/api/email/preview':
                    kind = (q.get('kind') or ['avance'])[0]
                    subject, html_body, text = mailer.render_preview(kind, (q.get('id') or [''])[0])
                    return self.send_json({'subject': subject, 'html': html_body, 'text': text}) or True
                if path == '/api/email/log':
                    return self.send_json({'items': list(reversed(mailer.read_log(150)))}) or True
                if path == '/api/contacts/template':
                    return self.send_json({'csv': 'id,email,optout\n5959517,afiliado@ejemplo.com,\n'}) or True
            elif method == 'POST':
                raw = self._read_body()
                if path == '/api/contacts':
                    return self.send_json({'success': True, **mailer.import_contacts_csv(raw)}) or True
                body = json.loads(raw) if raw.strip() else {}
                if path == '/api/email/config':
                    cfg = mailer.save_config(body)
                    return self.send_json({'success': True, 'liveSendEnabled': cfg['liveSendEnabled']}) or True
                if path == '/api/email/test-smtp':
                    mailer.test_smtp()
                    return self.send_json({'success': True, 'message': 'Conexión y login SMTP correctos.'}) or True
                if path == '/api/email/optout':
                    mailer.set_optout(body.get('id'), body.get('value', True))
                    return self.send_json({'success': True}) or True
                if path == '/api/email/send':
                    res = mailer.send_campaign(body.get('kind', 'avance'), live=bool(body.get('live')),
                                               only_ids=body.get('ids'), limit=body.get('limit'))
                    return self.send_json({'success': True, **res}) or True
        except PermissionError as e:
            self.send_json({'success': False, 'error': str(e)}, status=403)
            return True
        except Exception as e:
            self.send_json({'success': False, 'error': str(e)}, status=400)
            return True
        self.send_json({'error': 'not_found'}, status=404)
        return True

    def _handle_chunk_upload(self, parsed):
        """Subida por partes (≤ 3,5 MB cada una) hacia MongoDB: evita el límite de cuerpo de las funciones serverless.
        Parámetros: name, idx (0..total-1), total, size (bytes del archivo completo)."""
        q = parse_qs(parsed.query)
        try:
            raw_name = os.path.basename((q.get('name') or [''])[0])
            name = ''.join(ch for ch in raw_name if ch.isalnum() or ch in ' ._-()')
            idx, total, size = int((q.get('idx') or ['0'])[0]), int((q.get('total') or ['1'])[0]), int((q.get('size') or ['0'])[0])
        except ValueError:
            return self.send_json({'error': 'bad_params', 'message': 'Parámetros inválidos.'}, status=400)
        if not name or not name.lower().endswith(ALLOWED_UPLOAD_EXT):
            return self.send_json({'error': 'bad_name', 'message': 'Solo .csv, .txt, .xls, .xlsx, .xlsb (o .gz).'}, status=400)
        if not (1 <= total <= 160) or not (0 <= idx < total) or size <= 0 or size > MAX_UPLOAD_BYTES:
            return self.send_json({'error': 'bad_size', 'message': 'Archivo vacío o demasiado grande (máx. 400 MB).'}, status=400)
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > 4 * 1024 * 1024:
            return self.send_json({'error': 'bad_chunk', 'message': 'Parte vacía o mayor a 4 MB.'}, status=400)
        data = self.rfile.read(n)
        try:
            if idx == 0:
                kind = classify_report(name, data[:8192])
                if not kind:
                    return self.send_json({'error': 'unknown_report', 'message':
                                           f'No reconozco "{name}" como Target Report, Distributor Performance ni dataset_<PAÍS>_<fecha>.json.'}, status=400)
                storage.upload_start(name, kind, total, size)
            res = storage.upload_part(name, idx, data)
        except ValueError as e:
            return self.send_json({'error': 'bad_chunk', 'message': str(e)}, status=400)
        if res['complete'] and res.get('kind') == 'dataset':
            try:
                info = _import_dataset(name, storage.upload_bytes(name), updated_by=(self._user() or {}).get('email'))
            except (ValueError, zlib.error) as e:
                storage.upload_delete(name)
                return self.send_json({'error': 'bad_dataset', 'message': str(e)}, status=400)
            storage.upload_delete(name)
            auth.audit('dataset_import', by=(self._user() or {}).get('email'), country=countries.current(), name=name[:120])
            return self.send_json({'saved': name, 'kind': 'dataset', 'complete': True, 'activeMonth': info['activeMonth']})
        if res['complete']:
            return self.send_json({'saved': name, 'kind': res['kind'], 'sizeMB': round(size / 1e6, 1), 'complete': True})
        return self.send_json({'partial': True, 'got': res['got'], 'total': res['total']})

    def _handle_direct_import(self, parsed, user):
        """POST /api/import/direct?upload_id&batch_index&total_batches[&force=1][&retrain=1] — cuerpo: gzip de JSON limpio.
        Un lote: se procesa directo, sin guardar nada temporal. Varios: se guardan y el último los une y calcula."""
        q = parse_qs(parsed.query)
        get = lambda k, d: (q.get(k) or [d])[0]
        try:
            idx, total, upload_id = int(get('batch_index', '0')), int(get('total_batches', '1')), get('upload_id', '')
        except ValueError:
            return self.send_json({'error': 'bad_params', 'message': 'Parámetros inválidos.'}, status=400)
        n = int(self.headers.get('Content-Length') or 0)
        if not 1 <= total <= 60 or not 0 <= idx < total or (total > 1 and not _UPLOAD_ID_RE.match(upload_id)):
            return self.send_json({'error': 'bad_params', 'message': 'Parámetros inválidos.'}, status=400)
        if n <= 0 or n > MAX_BATCH_BYTES:
            return self.send_json({'error': 'bad_batch', 'message': 'Lote vacío o demasiado grande.'}, status=400)
        body = self.rfile.read(n)
        try:
            batches = [body]
            if total > 1:
                got = _batch_put(upload_id, idx, total, body)
                if idx < total - 1:
                    return self.send_json({'success': True, 'partial': True, 'got': got, 'total': total})
                if got != total:
                    return self.send_json({'success': False, 'error': 'missing_batches',
                                           'message': f'Llegaron {got} de {total} lotes. Vuelve a subir los reportes.'}, status=409)
                batches = _batch_get_all(upload_id, total)
                _batch_clear(upload_id)
            if get('preview', '0') == '1':
                return self.send_json(_preview_clean(batches))
            auth.audit('import_direct', by=user.get('email'), country=countries.current(), batches=total)
            return self.send_json(_import_clean(batches, force=get('force', '0') == '1', retrain=get('retrain', '0') == '1',
                                                updated_by=user.get('email')))
        except changes.NeedsConfirm as e:
            return self.send_json({'success': False, 'error': str(e), 'message': str(e), 'check': e.check}, status=409)
        except ValueError as e:
            return self.send_json({'success': False, 'error': str(e), 'message': str(e)}, status=400)
        except Exception as e:
            import traceback
            traceback.print_exc()
            return self.send_json({'success': False, 'error': str(e), 'message': str(e)}, status=500)

    def _handle_retrain(self, user):
        """POST /api/models/retrain — backtest completo de 12 meses con el último Distributor Performance cargado."""
        try:
            _sync_dp_cache_down()
            res = processor.retrain_from_cache()
            auth.audit('models_retrain', by=user.get('email'), country=countries.current())
            return self.send_json({'success': True, **res})
        except ValueError as e:
            return self.send_json({'success': False, 'message': str(e)}, status=400)
        except Exception as e:
            import traceback
            traceback.print_exc()
            return self.send_json({'success': False, 'message': str(e)}, status=500)

    def _handle_followups(self, method, parsed):
        """GET ?month=AAAA-MM · POST {month, id, type, status, note}. Lo usa todo el que puede ver el país, no solo quien edita."""
        try:
            if method == 'GET':
                return self.send_json({'items': followups.for_month((parse_qs(parsed.query).get('month') or [''])[0])})
            if not auth.auth_enabled() and not self._is_local_request():
                return self.send_json({'error': 'forbidden', 'message': 'No permitido.'}, status=403)
            key, rec = followups.save(json.loads(self._read_body(10_000) or 'null'), (self._user() or {}).get('email'))
            return self.send_json({'key': key, 'item': rec})
        except ValueError as e:
            return self.send_json({'error': 'bad_request', 'message': str(e)}, status=400)
        except Exception as e:
            print(f'[seguimiento] {type(e).__name__}: {e}')
            return self.send_json({'error': 'storage_error', 'message': 'No se pudo acceder al seguimiento. Reintenta.'}, status=503)

    def _handle_preview(self):
        """Cuenta lo que traen los reportes detectados sin procesarlos."""
        try:
            if storage.enabled():
                _sync_dp_cache_down()
            c = find_candidate_files()
            if not c['targetReport'] and not c['distributorPerformance']:
                return self.send_json({'success': False, 'message': 'No hay reportes para revisar.'}, status=400)
            data = preview.from_files(_dataset_file(), c['targetReport'], c['distributorPerformance'])
            return self.send_json({'success': True, 'preview': data})
        except Exception as e:
            import traceback
            traceback.print_exc()
            return self.send_json({'success': False, 'message': f'No se pudo leer el reporte: {e}'}, status=400)

    def do_HEAD(self):
        parsed = self._normalize_vercel_path()
        if not self._gate(parsed, 'HEAD'):
            return
        return super().do_HEAD()

    def do_GET(self):
        parsed = self._normalize_vercel_path()
        if not self._gate(parsed, 'GET'):
            return
        if self._handle_auth_api('GET', parsed):
            return
        if self._handle_email_api('GET', parsed):
            return
        
        if parsed.path == '/api/followups':
            return self._handle_followups('GET', parsed)

        # Endpoint de estado del dataset y archivos detectados
        if parsed.path == '/api/status':
            candidates = find_candidate_files()
            dataset_info = get_cached_dataset_info()
            dp_cache_info = get_dp_cache_info()
            if not self._admin_ok():
                return self.send_json({'serverStatus': 'running', 'dataset': dataset_info,
                                       'dpCache': {'exists': bool(dp_cache_info.get('exists'))},
                                       'detectedFiles': {'targetReport': None, 'distributorPerformance': None},
                                       'detectedInfo': {}, 'process': {}})

            return self.send_json({
                'serverStatus': 'running',
                'port': 8765,
                'serverless': bool(os.environ.get('VERCEL')),
                'country': countries.current(),
                'storageEnabled': storage.enabled(),
                'dataset': dataset_info,
                'dpCache': dp_cache_info,
                'detectedFiles': candidates,
                'detectedInfo': describe_candidates(candidates),
                'process': dict(_PROC),
            })

        if parsed.path == '/api/process/status':
            return self.send_json(dict(_PROC))

        # Descarga del dataset del país con el nombre listo para la nube: dataset_<PAÍS>_<AAAA-MM-DD>.json
        if parsed.path == '/api/dataset/export':
            try:
                if storage.enabled():
                    gz = storage.dataset_gz()
                    body = zlib.decompress(gz, 16 + zlib.MAX_WBITS) if gz else None
                else:
                    ds = _dataset_file()
                    body = open(ds, 'rb').read() if os.path.exists(ds) else None
            except Exception as e:
                return self.send_json({'error': 'storage_error', 'message': str(e)}, status=503)
            if body is None:
                return self.send_json({'error': 'dataset_not_found', 'message': 'Dataset aún no procesado.'}, status=404)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Disposition', f'attachment; filename="{export_name()}"')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        # Con MongoDB el dataset vive en la base (no en disco)
        if storage.enabled() and parsed.path in ('/data/dataset.json', '/api/dataset'):
            q = parse_qs(parsed.query)
            try:
                # Vercel tampoco deja RESPONDER más de 4,5 MB: los datasets grandes se bajan por partes (js/engine.js)
                if q.get('part'):
                    body = storage.dataset_part(int(q['part'][0]), (q.get('version') or [''])[0])
                    if body is None:
                        return self.send_json({'error': 'stale_version', 'message': 'El dataset cambió; recarga.'}, status=409)
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/octet-stream')
                    self.send_header('Content-Length', str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return
                if q.get('parts'):
                    m = storage.dataset_meta()
                    if m and m.get('gzBytes', 0) > 4_000_000:
                        return self.send_json({'multipart': True, 'parts': m['chunks'], 'version': m['version']})
                gz = storage.dataset_gz()
            except Exception as e:
                return self.send_json({'error': 'storage_error', 'message': str(e)}, status=503)
            if gz is None:
                return self.send_json({'error': 'dataset_not_found', 'message': 'Dataset aún no procesado.'}, status=404)
            if 'gzip' in (self.headers.get('Accept-Encoding') or ''):
                body, enc = gz, 'gzip'
            else:
                import gzip as _gz
                body, enc = _gz.decompress(gz), None
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            if enc:
                self.send_header('Content-Encoding', enc)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        # Servir el dataset del país (en disco)
        if parsed.path in ('/api/dataset', '/data/dataset.json'):
            ds_file = _dataset_file()
            if not os.path.exists(ds_file):
                return self.send_json({'error': 'dataset_not_found', 'message': 'Dataset aún no procesado.'}, status=404)
            gz = ds_file + '.gz'
            if 'gzip' in (self.headers.get('Accept-Encoding') or '') and os.path.exists(gz) \
                    and os.path.getmtime(gz) >= os.path.getmtime(ds_file) - 5:
                path_, enc = gz, 'gzip'
            else:
                path_, enc = ds_file, None
            with open(path_, 'rb') as f:
                body = f.read()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            if enc:
                self.send_header('Content-Encoding', enc)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        # Archivos estáticos normales
        return super().do_GET()

    def do_POST(self):
        parsed = self._normalize_vercel_path()
        if not self._gate(parsed, 'POST'):
            return
        if self._handle_auth_api('POST', parsed):
            return
        if self._handle_email_api('POST', parsed):
            return
        _u = self._user() or {}
        if parsed.path == '/api/upload':
            auth.audit('upload', by=_u.get('email'), country=countries.current(), name=(parse_qs(parsed.query).get('name') or [''])[0][:120])
        if parsed.path == '/api/process':
            auth.audit('process', by=_u.get('email'), country=countries.current())

        if parsed.path == '/api/followups':
            return self._handle_followups('POST', parsed)
        if parsed.path == '/api/import/direct':
            return self._handle_direct_import(parsed, _u)
        if parsed.path == '/api/preview':
            return self._handle_preview()
        if parsed.path == '/api/models/retrain':
            return self._handle_retrain(_u)

        if parsed.path == '/api/upload' and storage.enabled():
            return self._handle_chunk_upload(parsed)

        if parsed.path == '/api/upload':
            q = parse_qs(parsed.query)
            raw_name = os.path.basename((q.get('name') or [''])[0])
            name = ''.join(ch for ch in raw_name if ch.isalnum() or ch in ' ._-()')
            if not name or not name.lower().endswith(ALLOWED_UPLOAD_EXT):
                return self.send_json({'error': 'bad_name', 'message': 'Solo .csv, .txt, .xls, .xlsx, .xlsb (o .gz).'}, status=400)
            n = int(self.headers.get('Content-Length') or 0)
            if n <= 0 or n > MAX_UPLOAD_BYTES:
                return self.send_json({'error': 'bad_size', 'message': 'Archivo vacío o demasiado grande (máx. 400 MB).'}, status=400)
            udir = _uploads_dir()
            tmp = os.path.join(udir, '.incoming_' + name)
            head, left = b'', n
            with open(tmp, 'wb') as f:
                while left > 0:
                    chunk = self.rfile.read(min(1 << 20, left))
                    if not chunk:
                        break
                    if not head:
                        head = chunk[:8192]
                    f.write(chunk)
                    left -= len(chunk)
            if left > 0:
                os.remove(tmp)
                return self.send_json({'error': 'truncated', 'message': 'La subida se interrumpió.'}, status=400)
            kind = classify_report(name, head)
            if not kind:
                os.remove(tmp)
                return self.send_json({'error': 'unknown_report', 'message':
                                       f'No reconozco "{name}" como Target Report, Distributor Performance ni dataset_<PAÍS>_<fecha>.json.'}, status=400)
            if kind == 'dataset':
                try:
                    with open(tmp, 'rb') as fh:
                        info = _import_dataset(name, fh.read(), updated_by=_u.get('email'))
                except (ValueError, zlib.error) as e:
                    os.remove(tmp)
                    return self.send_json({'error': 'bad_dataset', 'message': str(e)}, status=400)
                os.remove(tmp)
                auth.audit('dataset_import', by=_u.get('email'), country=countries.current(), name=name[:120])
                return self.send_json({'saved': name, 'kind': 'dataset', 'activeMonth': info['activeMonth']})
            os.replace(tmp, os.path.join(udir, name))
            return self.send_json({'saved': name, 'kind': kind, 'sizeMB': round(n / 1e6, 1)})

        if parsed.path == '/api/process' and (parse_qs(parsed.query).get('async') or ['0'])[0] == '1':
            candidates = find_candidate_files()
            target_f, dp_f = candidates['targetReport'], candidates['distributorPerformance']
            dp_cache_ok = bool(get_dp_cache_info().get('exists'))
            if not target_f or (not dp_f and not dp_cache_ok):
                return self.send_json({'started': False, 'message': 'No se encontraron ambos archivos (Target Report y Distributor Performance).',
                                       'detected': candidates}, status=400)
            with _PROC_LOCK:
                if _PROC['running']:
                    return self.send_json({'started': False, 'running': True, 'message': 'Ya hay un procesamiento en curso' +
                                           (f" ({_PROC.get('country')})" if _PROC.get('country') else '') + '.'}, status=409)
                _PROC.update({'country': countries.current(), 'running': True, 'stage': 'Iniciando', 'pct': 1, 'result': None, 'error': None,
                              'warning': None, 'check': None, 'startedAt': time.time()})
            force = (parse_qs(parsed.query).get('force') or ['0'])[0] == '1'
            threading.Thread(target=_run_process_thread, args=(target_f, dp_f, force, countries.current(), _u.get('email')), daemon=True).start()
            return self.send_json({'started': True}, status=202)

        # Endpoint para procesar los archivos detectados (modo síncrono: usado también en Vercel serverless)
        if parsed.path == '/api/process':
            try:
                candidates = find_candidate_files()
                target_f = candidates['targetReport']
                dp_f = candidates['distributorPerformance']
                dp_cache_ok = bool(get_dp_cache_info().get('exists'))

                if not target_f or (not dp_f and not dp_cache_ok):
                    return self.send_json({
                        'success': False,
                        'message': 'No se encontraron ambos archivos (Target Report y Distributor Performance).',
                        'detected': candidates
                    }, status=400)

                force = (parse_qs(parsed.query).get('force') or ['0'])[0] == '1'
                result, total_t, warning = _execute_process(target_f, dp_f, force=force, updated_by=_u.get('email'))

                return self.send_json({
                    'success': True,
                    'executionTimeSeconds': total_t,
                    'seconds': round(total_t, 1),
                    'activeMonth': result.get('activeMonth'),
                    'stats': result.get('stats'),
                    'targetFile': os.path.basename(target_f),
                    'dpFile': os.path.basename(dp_f) if dp_f else ((result.get('dpCacheInfo') or {}).get('dpFile') or 'DP caché'),
                    'exportFile': result.get('exportFile'),
                    'warning': warning,
                    'check': result.get('check'),
                    'message': f'¡Procesado con éxito en {total_t} segundos!'
                })
            except changes.NeedsConfirm as e:
                return self.send_json({'success': False, 'error': str(e), 'message': str(e), 'check': e.check}, status=409)
            except Exception as e:
                import traceback
                traceback.print_exc()
                return self.send_json({
                    'success': False,
                    'error': str(e),
                    'message': str(e)
                }, status=500)

        return self.send_json({'error': 'not_found'}, status=404)

STATE_FILE = os.path.join(DATA_DIR, 'scheduler_state.json')


def _scheduler_loop():
    """Revisa cada 30 s si toca ejecutar la rutina programada (config/email_config.json -> schedule)."""
    while True:
        try:
            cfg = mailer.load_config()
            sch = cfg.get('schedule', {})
            now = clock.now()
            if sch.get('enabled') and now.strftime('%H:%M') == sch.get('time', '09:00') \
                    and now.day in sch.get('daysOfMonth', []):
                state = {}
                if os.path.exists(STATE_FILE):
                    with open(STATE_FILE, 'r', encoding='utf-8') as f:
                        state = json.load(f)
                today = now.strftime('%Y-%m-%d')
                if state.get('lastRun') != today:
                    with open(STATE_FILE, 'w', encoding='utf-8') as f:
                        json.dump({'lastRun': today}, f)
                    run_scheduled_job(cfg)
        except Exception as e:
            print(f"[scheduler] error: {e}")
        time.sleep(30)


def run_scheduled_job(cfg=None):
    """Procesa los reportes nuevos (opcional) y ejecuta las campañas configuradas."""
    cfg = cfg or mailer.load_config()
    sch = cfg.get('schedule', {})
    if sch.get('processImportFirst', True):
        c = find_candidate_files()
        if c['targetReport'] and c['distributorPerformance']:
            newest = max(os.path.getmtime(c['targetReport']), os.path.getmtime(c['distributorPerformance']))
            if not os.path.exists(_dataset_file()) or newest > os.path.getmtime(_dataset_file()):
                print('[scheduler] reportes nuevos detectados: procesando...')
                processor.run_integration(c['targetReport'], c['distributorPerformance'])
    live = bool(cfg.get('liveSendEnabled'))
    for kind in sch.get('kinds', []):
        try:
            res = mailer.send_campaign(kind, live=live)
            print(f"[scheduler] {kind}: {res}")
        except Exception as e:
            print(f"[scheduler] {kind} falló: {e}")


class DualStackServer(http.server.ThreadingHTTPServer):
    address_family = socket.AF_INET6 if socket.has_dualstack_ipv6() else socket.AF_INET
    allow_reuse_address = True
    def server_bind(self):
        if self.address_family == socket.AF_INET6:
            try:
                self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
            except Exception:
                pass
        super().server_bind()

if __name__ == '__main__':
    threading.Thread(target=_scheduler_loop, daemon=True).start()
    port = 8765
    print(f"🚀 Iniciando 4Life Intelligence Server en puerto {port}...")
    if auth.auth_enabled():
        print("🔐 Login con Google ACTIVO" + ("" if auth.client_id() else " — pero falta GOOGLE_CLIENT_ID: nadie podrá entrar hasta configurarlo"))
    else:
        print("⚠️  Login DESACTIVADO (modo local sin GOOGLE_CLIENT_ID). No expongas este servidor fuera de tu equipo.")
    bind_addr = '::' if socket.has_dualstack_ipv6() else ''
    try:
        with DualStackServer((bind_addr, port), IntelligenceHubHandler) as httpd:
            print(f"✅ Servidor activo en http://localhost:{port}/ y http://127.0.0.1:{port}/")
            httpd.serve_forever()
    except Exception as e:
        print(f"⚠️ Fallback IPv4: {e}")
        with http.server.ThreadingHTTPServer(('0.0.0.0', port), IntelligenceHubHandler) as httpd:
            print(f"✅ Servidor activo en http://localhost:{port}/ (IPv4)")
            httpd.serve_forever()
