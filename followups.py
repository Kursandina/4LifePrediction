"""
followups.py — Seguimiento compartido de "Qué hacer hoy": quién contactó a quién, cuándo y con qué resultado.

Un registro por mes, afiliado y tipo de tarea, con sus últimos cambios. En MongoDB (colección followups) o, en local,
en followups.json (followups_XX.json para los demás países) dentro de la carpeta de datos.
"""
import json
import os
import re
import threading

import clock
import countries
import storage

STATUSES = ('pending', 'contacted', 'committed', 'no_answer', 'declined')      # pending = se deshizo la marca
TYPES = ('close', 'early_retention', 'retention', 'churn')
MAX_NOTE = 500
MAX_LOG = 20
_MONTH = re.compile(r'^\d{4}-(0[1-9]|1[0-2])$')
_lock = threading.Lock()


def _file():
    return countries.followups_file()


def _load():
    try:
        with open(_file(), encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def _check_month(month):
    if not isinstance(month, str) or not _MONTH.match(month):
        raise ValueError('Mes inválido.')
    return month


def for_month(month):
    """{'id:tipo': {status, note, by, at, log}} del país actual."""
    _check_month(month)
    if storage.enabled():
        return storage.followups_get(month)
    return {k[8:]: v for k, v in _load().items() if k.startswith(month + ':')}


def save(data, by):
    """Valida y guarda una marca; devuelve (clave, registro)."""
    if not isinstance(data, dict):
        raise ValueError('Datos inválidos.')
    month, aid, kind, status = _check_month(data.get('month')), data.get('id'), data.get('type'), data.get('status')
    note = data.get('note') or ''
    if not isinstance(aid, str) or not 1 <= len(aid) <= 40 or ':' in aid or kind not in TYPES or status not in STATUSES \
            or not isinstance(note, str):
        raise ValueError('Datos inválidos.')
    rec = {'status': status, 'note': note.strip()[:MAX_NOTE], 'by': by, 'at': clock.iso()}
    key = f'{aid}:{kind}'
    if storage.enabled():
        return key, storage.followup_put(month, key, rec, MAX_LOG)
    with _lock:
        items = _load()
        old = items.get(f'{month}:{key}') or {}
        full = items[f'{month}:{key}'] = {**rec, 'log': ((old.get('log') or []) + [rec])[-MAX_LOG:]}
        os.makedirs(os.path.dirname(_file()), exist_ok=True)
        tmp = _file() + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(items, f, ensure_ascii=False)
        os.replace(tmp, _file())
    return key, full
