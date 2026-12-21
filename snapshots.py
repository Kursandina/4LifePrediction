"""
snapshots.py — Historial propio de pronósticos y medición de precisión REAL.

Cada vez que se procesan los reportes se guarda un snapshot compacto del pronóstico del mes
(data/snapshots/YYYY-MM.json). Al procesar un mes posterior se compara lo que se predijo con lo
que realmente pasó (¿alcanzó un nuevo pico de rango?) y se calcula Brier, AUC y confiabilidad.
"""

import glob
import json
import os
from datetime import datetime

import predictor

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
import storage
SNAP_DIR = os.path.join(storage.data_dir(), 'snapshots')   # Colombia (compatibilidad)


def default_snap_dir():
    """Carpeta de snapshots del país actual."""
    import countries
    return SNAP_DIR if countries.current() == countries.LEGACY else countries.snap_dir()
MAX_HORIZON_MONTHS = 6


def _month_index(key):
    y, m = key.split('-')
    return int(y) * 12 + int(m)


def peak_order(aff, rank_by_id):
    cur = rank_by_id.get(aff.get('rankId'), {'order': 0})['order']
    hi = rank_by_id.get(aff.get('highestRank'), {'order': 0})['order']
    return max(cur, hi)


def save_snapshot(month, affiliates, rank_by_id, snap_dir=None):
    """Guarda items {id: [peak, p1, p3, p6, targetOrder]} de afiliados con pronóstico elegible."""
    snap_dir = snap_dir or default_snap_dir()
    os.makedirs(snap_dir, exist_ok=True)
    items = {}
    for a in affiliates:
        fc = a.get('forecast') or {}
        if not fc.get('eligible'):
            continue
        pr = fc.get('probability', {})
        tgt = rank_by_id.get(a.get('targetRankId'), {'order': 0})['order']
        items[a['id']] = [peak_order(a, rank_by_id), pr.get('1', 0), pr.get('3', 0), pr.get('6', 0), tgt]
    path = os.path.join(snap_dir, f'{month}.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'month': month, 'generatedAt': datetime.now().isoformat(timespec='seconds'),
                   'count': len(items), 'items': items}, f, separators=(',', ':'))
    return path


def list_snapshots(snap_dir=None):
    snap_dir = snap_dir or default_snap_dir()
    return sorted(glob.glob(os.path.join(snap_dir, '????-??.json')))


def evaluate_accuracy(current_month, affiliates, rank_by_id, snap_dir=None):
    files = list_snapshots(snap_dir)
    now_peaks = {a['id']: peak_order(a, rank_by_id) for a in affiliates}
    rows, by_month = [], []
    cur_idx = _month_index(current_month)

    for path in files:
        with open(path, 'r', encoding='utf-8') as f:
            snap = json.load(f)
        d = cur_idx - _month_index(snap['month'])
        if d < 1 or d > MAX_HORIZON_MONTHS:
            continue
        col = 1 if d <= 1 else (2 if d <= 3 else 3)  # p1 / p3 / p6
        n = hits = 0
        for aid, v in snap['items'].items():
            if aid not in now_peaks:
                continue  # no sigue en el reporte actual: resultado desconocido
            y = 1 if now_peaks[aid] > v[0] else 0
            rows.append((v[col] / 100.0, y))
            n += 1
            hits += y
        by_month.append({'snapshot': snap['month'], 'monthsAhead': d, 'compared': n, 'advanced': hits})

    out = {'available': bool(rows), 'snapshots': len(files), 'byMonth': by_month}
    if not rows:
        out['message'] = ('Primer snapshot guardado. La precisión real aparecerá cuando proceses los '
                          'reportes del mes siguiente.')
        return out

    ps = [r[0] for r in rows]
    ys = [r[1] for r in rows]
    n = len(rows)
    base = sum(ys) / n
    out.update({
        'n': n, 'advanced': sum(ys), 'baseRate': round(base * 100, 2),
        'brier': round(sum((p - y) ** 2 for p, y in zip(ps, ys)) / n, 4),
        'brierNaive': round(sum((base - y) ** 2 for y in ys) / n, 4),
        'auc': None if predictor._auc(ps, ys) is None else round(predictor._auc(ps, ys), 3),
    })
    order = sorted(range(n), key=lambda i: -ps[i])
    top = order[:max(1, n // 10)]
    out['top10pctCapturesAdvances'] = round(sum(ys[i] for i in top) / sum(ys) * 100, 1) if sum(ys) else None
    bins = []
    for lo, hi in [(0, .03), (.03, .1), (.1, .25), (.25, .5), (.5, 1.01)]:
        idx = [i for i, p in enumerate(ps) if lo <= p < hi]
        if idx:
            bins.append({'range': f"{round(lo * 100)}-{min(100, round(hi * 100))}%", 'n': len(idx),
                         'predicted': round(sum(ps[i] for i in idx) / len(idx) * 100, 1),
                         'observed': round(sum(ys[i] for i in idx) / len(idx) * 100, 1)})
    out['reliability'] = bins
    return out
