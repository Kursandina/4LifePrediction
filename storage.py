"""
storage.py — Persistencia en MongoDB (Atlas gratis) para cuando la app corre en un servidor sin disco permanente (Vercel).

Si NO hay MONGODB_URI, la app sigue guardando todo en archivos locales (carpeta data/) y este módulo no se usa.

Qué se guarda en MongoDB:
  · users      — correos autorizados y roles.
  · audit      — registro de auditoría (inicios de sesión, importaciones, cambios).
  · blobs      — el dataset procesado (comprimido y troceado, un documento admite 16 MB) y los reportes subidos por partes.
  · snapshots  — pronósticos mensuales para medir la precisión real.
  · meta       — datos del dataset vigente.

Variables de entorno:
  MONGODB_URI       Cadena de conexión de Atlas (mongodb+srv://...). "mongomock://" usa una base falsa en memoria (solo pruebas).
  MONGODB_DB        Nombre de la base (por defecto "fourlife").
  FOURLIFE_DATA_DIR Carpeta de trabajo para archivos temporales (en Vercel: /tmp/4life).
"""
import gzip
import json
import os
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
_cache = {'version': None, 'gz': None}


def enabled():
    return bool(os.environ.get('MONGODB_URI')) or _db is not None


def set_database(db):
    """Para pruebas: inyecta una base (p. ej. mongomock) y limpia la caché."""
    global _db
    _db = db
    _cache.update({'version': None, 'gz': None})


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


# ───────────── Auditoría ─────────────
def audit_add(rec):
    db().audit.insert_one(dict(rec))


def audit_read(n=200):
    return [{k: v for k, v in d.items() if k != '_id'} for d in db().audit.find().sort('_id', -1).limit(n)]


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
def dataset_put(json_bytes, meta):
    """Guarda el dataset (comprimido) y sus metadatos como versión vigente; borra la anterior."""
    gz = gzip.compress(json_bytes, compresslevel=6)
    version = str(int(time.time() * 1000))
    chunks = _blob_put(f'dataset:{version}', gz)
    old = db().meta.find_one({'_id': 'dataset'})
    db().meta.replace_one({'_id': 'dataset'}, {**meta, 'version': version, 'chunks': chunks, 'gzBytes': len(gz),
                                              'jsonBytes': len(json_bytes)}, upsert=True)
    if old and old.get('version'):
        _blob_delete(f'dataset:{old["version"]}')
    _cache.update({'version': None, 'gz': None})
    return version


def dataset_meta():
    d = db().meta.find_one({'_id': 'dataset'})
    return {k: v for k, v in d.items() if k != '_id'} if d else None


def dataset_gz():
    """Bytes gzip del dataset vigente (con caché en memoria por versión) o None."""
    m = dataset_meta()
    if not m:
        return None
    if _cache['version'] == m['version'] and _cache['gz']:
        return _cache['gz']
    gz = _blob_get(f'dataset:{m["version"]}', m['chunks'])
    _cache.update({'version': m['version'], 'gz': gz})
    return gz


# ───────────── Snapshots mensuales ─────────────
def snapshots_down(directory):
    """Copia los snapshots guardados a una carpeta local para que snapshots.py los lea."""
    os.makedirs(directory, exist_ok=True)
    n = 0
    for d in db().snapshots.find():
        with open(os.path.join(directory, f'{d["_id"]}.json'), 'w', encoding='utf-8') as f:
            f.write(d['data'])
        n += 1
    return n


def snapshots_up(directory):
    n = 0
    for fn in os.listdir(directory) if os.path.isdir(directory) else []:
        if fn.endswith('.json'):
            with open(os.path.join(directory, fn), 'r', encoding='utf-8') as f:
                db().snapshots.replace_one({'_id': fn[:-5]}, {'data': f.read()}, upsert=True)
            n += 1
    return n


# ───────────── Reportes subidos por partes ─────────────
def upload_start(name, kind, total, size):
    """Reinicia la subida de un archivo (descarta partes anteriores con el mismo nombre)."""
    db().uploads.delete_many({'_id': name})
    _blob_delete(f'upload:{name}')
    db().uploads.insert_one({'_id': name, 'kind': kind, 'total': int(total), 'size': int(size), 'got': 0, 't': time.time()})


def upload_part(name, idx, data):
    meta = db().uploads.find_one({'_id': name})
    if not meta:
        raise ValueError('Subida no iniciada.')
    if not 0 <= idx < meta['total']:
        raise ValueError('Parte fuera de rango.')
    db().blobs.replace_one({'_id': f'upload:{name}:{idx}'}, {'blob': f'upload:{name}', 'i': idx, 'data': data}, upsert=True)
    got = db().blobs.count_documents({'blob': f'upload:{name}'})
    db().uploads.update_one({'_id': name}, {'$set': {'got': got}})
    return {'got': got, 'total': meta['total'], 'complete': got >= meta['total'], 'kind': meta.get('kind')}


def uploads_complete():
    """[{name, kind, size}] de los archivos con todas sus partes."""
    return [{'name': d['_id'], 'kind': d.get('kind'), 'size': d.get('size', 0)}
            for d in db().uploads.find() if d.get('got', 0) >= d.get('total', 1)]


def uploads_materialize(directory):
    """Arma en disco (carpeta temporal) los reportes completos. Devuelve {name: ruta}."""
    os.makedirs(directory, exist_ok=True)
    out = {}
    for u in uploads_complete():
        meta = db().uploads.find_one({'_id': u['name']})
        path = os.path.join(directory, u['name'])
        with open(path, 'wb') as f:
            for i in range(meta['total']):
                d = db().blobs.find_one({'_id': f'upload:{u["name"]}:{i}'})
                if d is None:
                    raise IOError(f'Falta la parte {i} de {u["name"]}')
                f.write(bytes(d['data']))
        out[u['name']] = path
    return out


def uploads_clear():
    for d in list(db().uploads.find()):
        _blob_delete(f'upload:{d["_id"]}')
    db().uploads.delete_many({})
