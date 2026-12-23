"""
countries.py — Soporte multi-país: catálogo de países, rutas de datos por país y país "actual" por hilo.

· Cada país tiene su propio dataset, reportes subidos y snapshots. Colombia (CO) conserva las rutas/claves
  originales para no perder datos ya cargados; los demás usan sufijo/carpeta con su código.
· Los países salen de config/countries.json + los creados desde la app (guardados en data/countries_custom.json
  o en MongoDB si está activo).
· El país "actual" vive en un thread-local: el servidor lo fija al inicio de cada petición (o hilo de proceso).
"""
import json
import os
import shutil
import re
import threading
import unicodedata

import storage

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(BASE_DIR, 'config', 'countries.json')
GEO_DIR = os.path.join(BASE_DIR, 'data', 'geo')
LEGACY = 'CO'                      # conserva las rutas y claves originales
_local = threading.local()
_lock = threading.Lock()
_CODE_RE = re.compile(r'^[A-Z]{2}$')


def _custom_file():
    return os.path.join(storage.data_dir(), 'countries_custom.json')


def _static():
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        cfg = {}
    return cfg.get('default') or LEGACY, [c for c in cfg.get('countries', []) if isinstance(c, dict) and c.get('code')]


def _custom():
    if storage.enabled():
        try:
            return storage.countries_load()
        except Exception:
            return []
    try:
        with open(_custom_file(), 'r', encoding='utf-8') as f:
            return [c for c in json.load(f).get('countries', []) if isinstance(c, dict) and c.get('code')]
    except (OSError, ValueError):
        return []


def default_code():
    return _static()[0]


def list_countries():
    """[{code,name,flag,currency,geo,custom}] — los creados en la app no pisan a los del archivo."""
    _, base = _static()
    out = {c['code'].upper(): dict(c, code=c['code'].upper(), custom=False) for c in base}
    for c in _custom():
        code = str(c['code']).upper()
        if code not in out:
            out[code] = dict(c, code=code, custom=True)
    for c in out.values():
        c.setdefault('currency', 'USD')
        c.setdefault('flag', '🏳️')
        c.setdefault('geo', None)
    return list(out.values())


def get(code):
    code = (code or '').upper()
    for c in list_countries():
        if c['code'] == code:
            return c
    return None


def valid(code):
    return get(code) is not None


def add_country(code, name, currency='USD', flag='🏳️'):
    code = str(code or '').strip().upper()
    name = str(name or '').strip()
    if not _CODE_RE.match(code):
        raise ValueError('El código del país debe tener 2 letras (ISO), por ejemplo VE.')
    if not (2 <= len(name) <= 60):
        raise ValueError('Escribe el nombre del país (2 a 60 caracteres).')
    if get(code):
        raise ValueError(f'El país {code} ya existe.')
    cur = str(currency or 'USD').strip().upper()[:4] or 'USD'
    rec = {'code': code, 'name': name, 'currency': cur, 'flag': str(flag or '🏳️')[:8], 'geo': None}
    with _lock:
        items = _custom() + [rec]
        if storage.enabled():
            storage.countries_save(items)
        else:
            os.makedirs(storage.data_dir(), exist_ok=True)
            with open(_custom_file(), 'w', encoding='utf-8') as f:
                json.dump({'countries': items}, f, ensure_ascii=False, indent=2)
    return get(code)


def delete_country(code):
    """Borra un país creado en la app junto con sus datos. Los que vienen en config/countries.json no se borran.
    La carpeta import/<PAÍS>/ no se toca: son archivos que puso el usuario."""
    code = str(code or '').strip().upper()
    c = get(code)
    if not c:
        raise ValueError('Ese país no existe.')
    if not c.get('custom') or code in (LEGACY, default_code()):
        raise ValueError('Ese país viene con la aplicación y no se puede borrar.')
    with _lock:
        items = [x for x in _custom() if str(x['code']).upper() != code]
        if storage.enabled():
            storage.country_delete(code)
        else:
            with open(_custom_file(), 'w', encoding='utf-8') as f:
                json.dump({'countries': items}, f, ensure_ascii=False, indent=2)
    for path in (dataset_file(code), dataset_file(code) + '.gz', dp_cache_file(code), dp_cache_file(code) + '.meta.json',
                 followups_file(code)):
        if os.path.exists(path):
            os.remove(path)
    for folder in (uploads_dir(code), snap_dir(code)):
        shutil.rmtree(folder, ignore_errors=True)


# ───────────── País actual (por hilo) ─────────────
def set_current(code):
    _local.code = (code or '').upper() or default_code()


def current():
    return getattr(_local, 'code', None) or default_code()


def resolve(code):
    """Código válido o el país por defecto."""
    code = (code or '').upper()
    return code if valid(code) else default_code()


# ───────────── Rutas por país ─────────────
def _suffix(code):
    return '' if code == LEGACY else f'_{code}'


def data_dir(code=None):
    return storage.data_dir()


def dataset_file(code=None):
    code = code or current()
    return os.path.join(storage.data_dir(), f'dataset{_suffix(code)}.json')


def dp_cache_file(code=None):
    code = code or current()
    return os.path.join(storage.data_dir(), f'dp_cache{_suffix(code)}.json.gz')


def uploads_dir(code=None):
    code = code or current()
    return os.path.join(storage.data_dir(), 'uploads' + _suffix(code))


def snap_dir(code=None):
    code = code or current()
    return os.path.join(storage.data_dir(), 'snapshots' + _suffix(code))


def followups_file(code=None):
    code = code or current()
    return os.path.join(storage.data_dir(), f'followups{_suffix(code)}.json')


def import_dir(code=None):
    """Carpeta opcional 'import/' (o 'import/<CODE>/' para los demás países)."""
    code = code or current()
    base = os.path.join(BASE_DIR, 'import')
    return base if code == LEGACY else os.path.join(base, code)


def key(code=None):
    """Clave para MongoDB: '' (Colombia, compatibilidad) o 'XX'."""
    code = code or current()
    return '' if code == LEGACY else code


# ───────────── Mapa y departamentos ─────────────
_geo_cache = {}


def _norm(txt):
    t = unicodedata.normalize('NFKD', str(txt or '')).encode('ascii', 'ignore').decode('ascii').upper()
    return ''.join(ch for ch in t if ch.isalnum())


def geo(code=None):
    code = code or current()
    c = get(code)
    fn = c and c.get('geo')
    if not fn or '/' in fn or '\\' in fn:
        return None
    if fn in _geo_cache:
        return _geo_cache[fn]
    try:
        with open(os.path.join(GEO_DIR, fn), 'r', encoding='utf-8') as f:
            g = json.load(f)
    except (OSError, ValueError):
        g = None
    _geo_cache[fn] = g
    return g


_lookup_cache = {}


def _lookup(code):
    g = geo(code)
    if not g:
        return {}, {}
    k = id(g)
    if k not in _lookup_cache:
        by, names, suffix = {}, {}, {}
        for d in g.get('depts', []):
            names[d['code']] = d['name']
            for s in {d['name'], d['code'], *d.get('aliases', [])}:
                n = _norm(s)
                if n:
                    by.setdefault(n, d['code'])
            if '-' in d['code']:
                suffix.setdefault(_norm(d['code'].split('-')[-1]), []).append(d['code'])
        # Abreviatura (parte final del código): en regiones con varios países puede repetirse; solo se usa si es única
        for n, codes in suffix.items():
            if n and len(codes) == 1:
                by.setdefault(n, codes[0])
        _lookup_cache[k] = (by, names)
    return _lookup_cache[k]


def dept_code(name, code=None):
    """Código de departamento/estado/provincia del mapa del país a partir del texto del reporte (None si no coincide)."""
    by, _ = _lookup(code or current())
    n = _norm(name)
    if not n:
        return None
    if n in by:
        return by[n]
    # "Estado Zulia", "Provincia de Panamá"…: prueba quitando prefijos comunes
    for pre in ('ESTADO', 'PROVINCIA', 'DEPARTAMENTO', 'DISTRITO', 'DEPARTMENTOF', 'STATEOF', 'PROVINCEOF', 'DE', 'DEL'):
        if n.startswith(pre) and n[len(pre):] in by:
            return by[n[len(pre):]]
    return None


def dept_name(code_, code=None):
    return _lookup(code or current())[1].get(code_, code_)
