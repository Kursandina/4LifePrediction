"""Resumen por país para la vista consolidada (Oportunidades → Países). Solo lee datasets ya procesados."""
import gzip
import json
import os
import zlib

import countries
import processor
import storage

_cache = {}          # país -> (versión del dataset, resumen)


def forget(code):
    _cache.pop(code, None)


def summarize(data):
    """Cifras de un dataset (compacto v7 o expandido). Mismos criterios que el Dashboard."""
    data = processor.hydrate_dataset(data)
    people = data.get('affiliates') or []
    current = (data.get('network') or {}).get('current') or {}
    out = {'activeMonth': data.get('activeMonth'), 'generatedAt': data.get('generatedAt'),
           'people': len(people), 'inTarget': 0, 'activeNow': 0,
           'activeLastClosed': current.get('networkActiveLastClosed'),
           'advancedThisMonth': 0, 'ready': 0, 'expected1': 0.0, 'expected3': 0.0, 'atRisk': 0}
    for a in people:
        churn = a.get('churn') or {}
        if churn and not churn.get('secured') and (churn.get('risk') or 0) >= 40:
            out['atRisk'] += 1
        if not a.get('inTargetReport'):
            continue
        out['inTarget'] += 1
        out['activeNow'] += 1 if (a.get('vp') or 0) >= 100 else 0
        out['advancedThisMonth'] += 1 if a.get('advancedThisMonth') else 0
        fc = a.get('forecast') or {}
        ev = a.get('advancementEval') or {}
        if not fc.get('eligible') or a.get('rankId') == 'preferred_customer' or ev.get('status') == 'below_highrank':
            continue
        prob = fc.get('probability') or {}
        out['ready'] += 1 if (ev.get('isReady') or (prob.get('0') or 0) >= 90) else 0
        out['expected1'] += (prob.get('1') or 0) / 100.0
        out['expected3'] += (prob.get('3') or 0) / 100.0
    out['expected1'] = round(out['expected1'], 1)
    out['expected3'] = round(out['expected3'], 1)
    return out


def _load(code, dataset_path):
    """(versión, función que lee el dataset) o (None, None) si el país no tiene datos."""
    if storage.enabled():
        meta = storage.dataset_meta(code)
        if not meta:
            return None, None
        return meta.get('version'), lambda: json.loads(zlib.decompress(storage.dataset_gz(code), 16 + zlib.MAX_WBITS))
    path = dataset_path
    if not os.path.exists(path):
        path += '.gz'
    if not os.path.exists(path):
        return None, None

    def read():
        opener = gzip.open if path.endswith('.gz') else open
        with opener(path, 'rt', encoding='utf-8') as f:
            return json.load(f)
    return os.path.getmtime(path), read


def for_countries(allowed, dataset_file):
    """[{code, name, flag, currency, data | None}] para los países que el usuario puede ver."""
    out = []
    for c in allowed:
        code = c['code']
        row = {'code': code, 'name': c.get('name'), 'flag': c.get('flag'), 'data': None}
        try:
            version, read = _load(code, dataset_file(code))
            if version is not None:
                hit = _cache.get(code)
                if not hit or hit[0] != version:
                    hit = _cache[code] = (version, summarize(read()))
                row['data'] = hit[1]
        except Exception as e:                       # un país dañado no debe tumbar la vista completa
            print(f"[summary] {code}: {e}")
            row['error'] = True
        out.append(row)
    return out
