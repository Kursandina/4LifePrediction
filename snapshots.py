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


def accuracy_log_path(snap_dir=None):
    return os.path.join(snap_dir or default_snap_dir(), 'accuracy_log.json')


def load_accuracy_log(snap_dir=None):
    path = accuracy_log_path(snap_dir)
    try:
        if os.path.exists(path):
            with open(path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            if isinstance(data, list):
                return data
    except (OSError, ValueError):
        pass
    return []


def _save_accuracy_log(entries, snap_dir=None):
    path = accuracy_log_path(snap_dir)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(entries[:36], f, ensure_ascii=False, separators=(',', ':'))


def evaluate_accuracy(current_month, affiliates, rank_by_id, snap_dir=None):
    snap_dir = snap_dir or default_snap_dir()
    files = list_snapshots(snap_dir)
    now_peaks = {a['id']: peak_order(a, rank_by_id) for a in affiliates}
    aff_by_id = {a['id']: a for a in affiliates}
    order_to_name = {spec.get('order'): spec.get('name', '') for spec in rank_by_id.values() if isinstance(spec, dict)}
    rows, by_month = [], []
    cur_idx = _month_index(current_month)

    for path in files:
        with open(path, 'r', encoding='utf-8') as f:
            snap = json.load(f)
        d = cur_idx - _month_index(snap['month'])
        if d < 1 or d > MAX_HORIZON_MONTHS:
            continue
        col = 1 if d <= 1 else (2 if d <= 3 else 3)  # p1 / p3 / p6
        n = hits = pred_high = pred_high_hits = surprises = misses = 0
        hit_list, surprise_list = [], []
        for aid, v in snap['items'].items():
            if aid not in now_peaks:
                continue  # no sigue en el reporte actual: resultado desconocido
            p_pct = v[col]
            y = 1 if now_peaks[aid] > v[0] else 0
            rows.append((p_pct / 100.0, y))
            n += 1
            hits += y
            if p_pct >= 50:
                pred_high += 1
                if y:
                    pred_high_hits += 1
                    hit_list.append((p_pct, aid))
                else:
                    misses += 1
            elif y and p_pct < 20:
                surprises += 1
                surprise_list.append((p_pct, aid))

        def _fmt(pair_list, rev=True):
            out_items = []
            for p_pct, aid in sorted(pair_list, key=lambda x: x[0], reverse=rev)[:6]:
                a = aff_by_id.get(aid) or {}
                out_items.append({
                    'id': aid,
                    'name': a.get('name') or aid,
                    'p': round(p_pct, 1),
                    'newRank': order_to_name.get(now_peaks.get(aid), ''),
                })
            return out_items

        by_month.append({
            'snapshot': snap['month'],
            'evaluatedMonth': current_month,
            'monthsAhead': d,
            'compared': n,
            'advanced': hits,
            'predHigh': pred_high,
            'predHighHits': pred_high_hits,
            'hitRate': round(100.0 * pred_high_hits / pred_high, 1) if pred_high else None,
            'surprises': surprises,
            'misses': misses,
            'hitNames': _fmt(hit_list, rev=True),
            'surpriseNames': _fmt(surprise_list, rev=False),
        })

    history_log = load_accuracy_log(snap_dir)
    out = {'available': bool(rows), 'snapshots': len(files), 'byMonth': by_month, 'historyLog': history_log}
    if not rows:
        out['message'] = ('Primer snapshot guardado. La precisión real aparecerá cuando proceses los '
                          'reportes del mes siguiente.')
        return out

    ps = [r[0] for r in rows]
    ys = [r[1] for r in rows]
    n = len(rows)
    base = sum(ys) / n
    auc_val = predictor._auc(ps, ys)
    auc_round = None if auc_val is None else round(auc_val, 3)
    brier_round = round(sum((p - y) ** 2 for p, y in zip(ps, ys)) / n, 4)
    out.update({
        'n': n, 'advanced': sum(ys), 'baseRate': round(base * 100, 2),
        'brier': brier_round,
        'brierNaive': round(sum((base - y) ** 2 for y in ys) / n, 4),
        'auc': auc_round,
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

    # Bitácora histórica mes vs. mes (se persiste para ver aciertos vs. sorpresas a lo largo de los cierres)
    now_iso = datetime.now().isoformat(timespec='seconds')
    by_key = {(e.get('evaluatedMonth'), e.get('snapshot')): e for e in history_log if isinstance(e, dict)}
    for m in by_month:
        by_key[(m['evaluatedMonth'], m['snapshot'])] = {
            **m,
            'auc': auc_round,
            'brier': brier_round,
            'recordedAt': now_iso,
        }
    merged_log = sorted(by_key.values(), key=lambda x: (x.get('evaluatedMonth') or '', x.get('snapshot') or ''), reverse=True)[:36]
    try:
        _save_accuracy_log(merged_log, snap_dir)
    except OSError:
        pass
    out['historyLog'] = merged_log
    return out
