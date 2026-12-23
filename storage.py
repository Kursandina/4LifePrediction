"""
storage.py — Persistencia en MongoDB (Atlas gratis) para cuando la app corre en un servidor sin disco permanente (Vercel).

Si NO hay MONGODB_URI, la app sigue guardando todo en archivos locales (carpeta data/) y este módulo no se usa.

Qué se guarda en MongoDB:
  · users      — correos autorizados y roles.
  · audit      — registro de auditoría (inicios de sesión, importaciones, cambios).
  · blobs      — el dataset procesado (comprimido y troceado, un documento admite 16 MB) y los reportes subidos por partes.
  · snapshots  — pronósticos mensuales para medir la precisión real.
  · meta       — datos del dataset vigente.
  · followups  — seguimiento compartido de "Qué hacer hoy" (quién contactó a quién y el resultado).
  · models     — coeficientes entrenados de los modelos de cada país (la nube solo hace inferencia con ellos).

Variables de entorno:
  MONGODB_URI       Cadena de conexión de Atlas (mongodb+srv://...). "mongomock://" usa una base falsa en memoria (solo pruebas).
  MONGODB_DB        Nombre de la base (por defecto "fourlife").
  FOURLIFE_DATA_DIR Carpeta de trabajo para archivos temporales (en Vercel: /tmp/4life).
"""
import gzip
import json
import os
import re
import threading
import time

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CHUNK = 3 * 1024 * 1024          # tamaño de cada trozo guardado (bien por debajo de los 16 MB de Mongo)


def data_dir():
    d = os.environ.get('FOURLIFE_DATA_DIR')
    if d:
        return d
    if os.environ.get('VERCEL'):
        return '/tmp/4life'
    return os.path.join(BASE_DIR, 'data')


_client = None
_db = None
_lock = threading.Lock()
_cache = {}          # {clave de país: {'version', 'gz'}}


def _cc(country=None):
    """Clave de país para MongoDB: '' = Colombia (claves originales, compatibles), 'XX' = otro país."""
    import countries
    return countries.key(country)


def _k(country, base):
    cc = _cc(country)
    return f'{cc}:{base}' if cc else base


def enabled():
    return bool(os.environ.get('MONGODB_URI')) or _db is not None


def set_database(db):
    """Para pruebas: inyecta una base (p. ej. mongomock) y limpia la caché."""
    global _db
    _db = db
    _cache.clear()


def db():
    global _client, _db
    if _db is not None:
        return _db
    uri = os.environ.get('MONGODB_URI')
    if not uri:
        raise RuntimeError('MONGODB_URI no está definida.')
    with _lock:
        if _db is None:
            if uri.startswith('mongomock://'):
                import mongomock
                _client = mongomock.MongoClient()
            else:
                import pymongo
                kw = {'serverSelectionTimeoutMS': 8000, 'appname': '4life-predict'}
                if uri.startswith('mongodb+srv://') or 'tls=true' in uri.lower() or 'ssl=true' in uri.lower():
                    try:
                        import certifi
                        kw['tlsCAFile'] = certifi.where()
                    except ImportError:
                        pass
                _client = pymongo.MongoClient(uri, **kw)
            _db = _client[os.environ.get('MONGODB_DB', 'fourlife')]
    return _db


# ───────────── Usuarios ─────────────
def users_load():
    return [{k: v for k, v in d.items() if k != '_id'} | {'email': d['_id']} for d in db().users.find()]


def users_save(users):
    col = db().users
    keep = {u['email'].lower() for u in users}
    for u in users:
        doc = {k: v for k, v in u.items() if k != 'email'}
        col.replace_one({'_id': u['email'].lower()}, doc, upsert=True)
    col.delete_many({'_id': {'$nin': list(keep)}})


# ───────────── Países creados desde la app ─────────────
def countries_load():
    return [{k: v for k, v in d.items() if k != '_id'} | {'code': d['_id']} for d in db().countries.find()]


def countries_save(items):
    col = db().countries
    for c in items:
        col.replace_one({'_id': c['code']}, {k: v for k, v in c.items() if k != 'code'}, upsert=True)


def country_delete(code):
    """Quita un país creado en la app y todo lo guardado con su prefijo "XX:"."""
    if not re.fullmatch(r'[A-Z]{2}', code or '') or not _cc(code):
        raise ValueError('Código de país inválido.')            # nunca un prefijo vacío: borraría Colombia
    pre = {'$regex': f'^{code}:'}
    d = db()
    for col in (d.meta, d.snapshots, d.uploads):
        col.delete_many({'_id': pre})
    d.blobs.delete_many({'$or': [{'_id': pre}, {'_id': {'$regex': f'^upload:{code}:'}}, {'batchOf': f'{code}:batch'}]})
    d.followups.delete_many({'scope': pre})
    d.models.delete_one({'_id': code})
    d.countries.delete_one({'_id': code})
    _cache.pop(code, None)


# ───────────── Auditoría ─────────────
def audit_add(rec):
    db().audit.insert_one(dict(rec))


def audit_read(n=200):
    return [{k: v for k, v in d.items() if k != '_id'} for d in db().audit.find().sort('_id', -1).limit(n)]


# ───────────── Seguimiento compartido ─────────────
def followups_get(month, country=None):
    drop = ('_id', 'scope', 'key')
    return {d['key']: {k: v for k, v in d.items() if k not in drop}
            for d in db().followups.find({'scope': _k(country, month)})}


def followup_put(month, key, rec, max_log, country=None):
    scope = _k(country, month)
    _id = f'{scope}:{key}'
    db().followups.update_one({'_id': _id}, {'$set': {**rec, 'scope': scope, 'key': key},
                                             '$push': {'log': {'$each': [rec], '$slice': -max_log}}}, upsert=True)
    return {k: v for k, v in db().followups.find_one({'_id': _id}).items() if k not in ('_id', 'scope', 'key')}


# ───────────── Blobs troceados (dataset y reportes subidos) ─────────────
def _blob_put(blob_id, raw):
    col = db().blobs
    n = 0
    for i in range(0, max(len(raw), 1), CHUNK):
        col.replace_one({'_id': f'{blob_id}:{i // CHUNK}'}, {'blob': blob_id, 'i': i // CHUNK, 'data': raw[i:i + CHUNK]}, upsert=True)
        n += 1
    return n


def _blob_get(blob_id, chunks):
    col = db().blobs
    parts = []
    for i in range(chunks):
        d = col.find_one({'_id': f'{blob_id}:{i}'})
        if d is None:
            raise IOError(f'Falta el trozo {i} de {blob_id}')
        parts.append(bytes(d['data']))
    return b''.join(parts)


def _blob_delete(blob_id):
    db().blobs.delete_many({'blob': blob_id})


# ───────────── Dataset procesado ─────────────
def dataset_put(json_bytes, meta, country=None, gz_bytes=None, json_len=None):
    """Guarda el dataset (comprimido) de un país y sus metadatos como versión vigente; borra la anterior."""
    gz = gz_bytes if gz_bytes is not None else gzip.compress(json_bytes, compresslevel=1)
    raw_len = json_len if json_len is not None else (len(json_bytes) if json_bytes is not None else len(gz))
    version = str(int(time.time() * 1000))
    chunks = _blob_put(_k(country, f'dataset:{version}'), gz)
    mid = _k(country, 'dataset')
    old = db().meta.find_one({'_id': mid})
    db().meta.replace_one({'_id': mid}, {**meta, 'version': version, 'chunks': chunks, 'gzBytes': len(gz),
                                         'jsonBytes': raw_len}, upsert=True)
    if old and old.get('version'):
        _blob_delete(_k(country, f'dataset:{old["version"]}'))
    _cache.pop(_cc(country), None)
    return version


def dataset_meta(country=None):
    d = db().meta.find_one({'_id': _k(country, 'dataset')})
    return {k: v for k, v in d.items() if k != '_id'} if d else None


def dataset_gz(country=None):
    """Bytes gzip del dataset vigente del país (con caché en memoria por versión) o None."""
    m = dataset_meta(country)
    if not m:
        return None
    c = _cache.get(_cc(country))
    if c and c['version'] == m['version'] and c['gz']:
        return c['gz']
    gz = _blob_get(_k(country, f'dataset:{m["version"]}'), m['chunks'])
    _cache[_cc(country)] = {'version': m['version'], 'gz': gz}
    return gz


# ───────────── Caché de Distributor Performance (sincronización Target-only) ─────────────
def dp_cache_put(gz_bytes, meta, country=None):
    """Guarda en MongoDB el caché comprimido del Distributor Performance por país."""
    version = str(int(time.time() * 1000))
    chunks = _blob_put(_k(country, f'dp_cache:{version}'), gz_bytes)
    mid = _k(country, 'dp_cache')
    old = db().meta.find_one({'_id': mid})
    db().meta.replace_one({'_id': mid}, {**meta, 'version': version, 'chunks': chunks, 'gzBytes': len(gz_bytes)}, upsert=True)
    if old and old.get('version'):
        _blob_delete(_k(country, f'dp_cache:{old["version"]}'))
    return version


def dp_cache_meta(country=None):
    d = db().meta.find_one({'_id': _k(country, 'dp_cache')})
    return {k: v for k, v in d.items() if k != '_id'} if d else None


def dp_cache_gz(country=None):
    m = dp_cache_meta(country)
    if not m:
        return None
    return _blob_get(_k(country, f'dp_cache:{m["version"]}'), m['chunks'])


# ───────────── Modelos entrenados ─────────────
def models_put(country_code, rec):
    db().models.replace_one({'_id': country_code}, {'data': json.dumps(rec, ensure_ascii=False, separators=(',', ':')),
                                                    'trainedAt': rec.get('trainedAt')}, upsert=True)


def models_get(country_code):
    d = db().models.find_one({'_id': country_code})
    return json.loads(d['data']) if d else None


# ───────────── Snapshots mensuales ─────────────
def snapshots_down(directory, country=None):
    """Copia los snapshots guardados del país a una carpeta local para que snapshots.py los lea."""
    os.makedirs(directory, exist_ok=True)
    cc = _cc(country)
    n = 0
    for d in db().snapshots.find({'_id': {'$regex': f'^{cc}:' if cc else '^[^:]+$'}}):
        sid = str(d['_id'])
        if cc:
            if not sid.startswith(cc + ':'):
                continue
            sid = sid[len(cc) + 1:]
        elif ':' in sid:
            continue
        with open(os.path.join(directory, f'{sid}.json'), 'w', encoding='utf-8') as f:
            f.write(d['data'])
        n += 1
    return n


def snapshots_up(directory, country=None, changed=None):
    """Sube los snapshots de la carpeta. Con `changed` (nombres sin .json) no reenvía los demás que ya estén en la base."""
    n = 0
    have = {str(d['_id']) for d in db().snapshots.find({}, {'_id': 1})} if changed is not None else set()
    for fn in os.listdir(directory) if os.path.isdir(directory) else []:
        if fn.endswith('.json') and (changed is None or fn[:-5] in changed or _k(country, fn[:-5]) not in have):
            with open(os.path.join(directory, fn), 'r', encoding='utf-8') as f:
                db().snapshots.replace_one({'_id': _k(country, fn[:-5])}, {'data': f.read()}, upsert=True)
            n += 1
    return n


# ───────────── Reportes subidos por partes ─────────────
# Los reportes de cada país se guardan con id "XX:nombre" (Colombia conserva el id original = el nombre).
def _uid(name, country):
    return _k(country, name)


def upload_start(name, kind, total, size, country=None):
    """Reinicia la subida de un archivo (descarta partes anteriores con el mismo nombre)."""
    uid = _uid(name, country)
    db().uploads.delete_many({'_id': uid})
    _blob_delete(f'upload:{uid}')
    db().uploads.insert_one({'_id': uid, 'name': name, 'country': _cc(country), 'kind': kind, 'total': int(total),
                             'size': int(size), 'got': 0, 't': time.time()})


def upload_part(name, idx, data, country=None):
    uid = _uid(name, country)
    meta = db().uploads.find_one({'_id': uid})
    if not meta:
        raise ValueError('Subida no iniciada.')
    if not 0 <= idx < meta['total']:
        raise ValueError('Parte fuera de rango.')
    db().blobs.replace_one({'_id': f'upload:{uid}:{idx}'}, {'blob': f'upload:{uid}', 'i': idx, 'data': data}, upsert=True)
    got = db().blobs.count_documents({'blob': f'upload:{uid}'})
    db().uploads.update_one({'_id': uid}, {'$set': {'got': got}})
    return {'got': got, 'total': meta['total'], 'complete': got >= meta['total'], 'kind': meta.get('kind')}


def _uploads_of(country):
    cc = _cc(country)
    for d in db().uploads.find():
        # compatibilidad: registros antiguos sin campo 'country' son de Colombia
        if d.get('country', '') == cc:
            yield d


def uploads_complete(country=None):
    """[{name, kind, size}] de los archivos del país con todas sus partes."""
    return [{'name': d.get('name') or d['_id'], 'kind': d.get('kind'), 'size': d.get('size', 0)}
            for d in _uploads_of(country) if d.get('got', 0) >= d.get('total', 1)]


def uploads_materialize(directory, country=None):
    """Arma en disco (carpeta temporal) los reportes completos del país. Devuelve {name: ruta}."""
    os.makedirs(directory, exist_ok=True)
    out = {}
    for u in uploads_complete(country):
        uid = _uid(u['name'], country)
        meta = db().uploads.find_one({'_id': uid})
        path = os.path.join(directory, u['name'])
        with open(path, 'wb') as f:
            for i in range(meta['total']):
                d = db().blobs.find_one({'_id': f'upload:{uid}:{i}'})
                if d is None:
                    raise IOError(f'Falta la parte {i} de {u["name"]}')
                f.write(bytes(d['data']))
        out[u['name']] = path
    return out


def upload_bytes(name, country=None):
    """Bytes completos de un archivo subido por partes."""
    uid = _uid(name, country)
    meta = db().uploads.find_one({'_id': uid})
    if not meta or meta.get('got', 0) < meta.get('total', 1):
        raise ValueError('La subida no está completa.')
    return _blob_get(f'upload:{uid}', meta['total'])


def upload_delete(name, country=None):
    uid = _uid(name, country)
    _blob_delete(f'upload:{uid}')
    db().uploads.delete_many({'_id': uid})


# ───────────── Lotes de reportes limpios (js/csvworker.js) ─────────────
def batch_put(upload_id, idx, total, data, country=None):
    """Guarda un lote y devuelve cuántos distintos han llegado. Los de cargas abandonadas (más de 1 hora) se borran."""
    pre = _k(country, 'batch')
    if idx == 0:
        db().blobs.delete_many({'batchOf': pre, 't': {'$lt': time.time() - 3600}})
    db().blobs.replace_one({'_id': f'{pre}:{upload_id}:{idx}'},
                           {'blob': f'{pre}:{upload_id}', 'batchOf': pre, 'i': idx, 'total': total, 't': time.time(), 'data': data}, upsert=True)
    return db().blobs.count_documents({'blob': f'{pre}:{upload_id}'})


def batch_get_all(upload_id, total, country=None):
    return [_blob_get_one(f'{_k(country, "batch")}:{upload_id}:{i}') for i in range(total)]


def batch_clear(upload_id, country=None):
    _blob_delete(f'{_k(country, "batch")}:{upload_id}')


def _blob_get_one(_id):
    d = db().blobs.find_one({'_id': _id})
    if d is None:
        raise IOError(f'Falta el trozo {_id}')
    return bytes(d['data'])


def dataset_part(i, version, country=None):
    """Trozo i del dataset vigente (gzip). None si la versión ya cambió."""
    m = dataset_meta(country)
    if not m or m['version'] != version or not 0 <= i < m['chunks']:
        return None
    return _blob_get_one(_k(country, f'dataset:{version}:{i}'))


def uploads_clear(country=None, keep_names=(), kind=None):
    """Borra los reportes subidos del país, salvo los nombres en keep_names (p. ej. el Distributor Performance
    vigente, que solo se sube una vez al mes y se reutiliza al procesar cada Target Report)."""
    for d in list(_uploads_of(country)):
        if (d.get('name') or d['_id']) in keep_names or (kind and d.get('kind') != kind):
            continue
        _blob_delete(f'upload:{d["_id"]}')
        db().uploads.delete_many({'_id': d['_id']})
