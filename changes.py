"""
changes.py — Compara cada carga de reportes con la anterior.

  · load_previous(): resumen del dataset vigente antes de reemplazarlo.
  · review():        validación previa (¿el reporte nuevo es creíble frente a lo que ya había?).
  · diff():          "Qué cambió": ascensos, quién quedó cerca, quién dejó de estar activo… Viaja dentro del dataset.
"""
import gzip
import json
import os
from collections import namedtuple

import storage

ACTIVE_VP = 100
MAX_LIST = 300                # por categoría: el conteo es siempre el total real
MIN_PEOPLE = 50               # con menos gente los porcentajes no dicen nada

# peak: orden del rango más alto; vp: del mes en curso (None = fuera del Target Report); near: cumple su meta o tiene 50% o más de probabilidad a 3 meses (None = no se sabe)
Person = namedtuple('Person', 'peak rank vp near')


class NeedsConfirm(ValueError):
    """Los datos se ven sospechosos: no se procesan hasta que una persona lo confirme (force)."""

    def __init__(self, check):
        super().__init__(' '.join(check['alerts']) + ' Si es correcto, procésalo con "forzar".')
        self.check = check


def _totals(vps):
    return {'people': len(vps), 'vp': round(sum(vps)), 'active': sum(1 for v in vps if v >= ACTIVE_VP)}


def load_previous(dataset_file, rank_by_id):
    """Resumen del dataset vigente del país, o None si no hay (o es de un formato anterior)."""
    try:
        if storage.enabled():
            raw = storage.dataset_gz()
        else:
            raw = None
            if os.path.exists(dataset_file):
                with open(dataset_file, 'rb') as f:
                    raw = f.read()
        if not raw:
            return None
        data = json.loads(gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw)
        if data.get('version', 0) < 7 or not data.get('activeMonth'):
            return None
        ranks = (data.get('tables') or {}).get('ranks') or ['']
        order = [rank_by_id.get(r, {'order': 0})['order'] for r in ranks]
        people = {}
        for r in data['rows']:
            cur, high = r[5], r[8]                       # columnas de processor.pack_dataset
            top = high if order[high] >= order[cur] else cur
            ev = r[25]
            people[r[0]] = Person(order[top], ranks[top], r[9] if r[17] & 2 else None, 
                                  bool(ev.get('isReady') or ev.get('isClose')) if ev else None)
        return {'month': data['activeMonth'], 'generatedAt': data.get('generatedAt'),
                'lastClosed': (data.get('monthsTracked') or [None])[0], 'changes': data.get('changes'),
                'totals': _totals([p.vp for p in people.values() if p.vp is not None]), 'people': people}
    except Exception as e:                               # sin comparación no se bloquea una carga
        print(f'[cambios] no se pudo leer el dataset anterior: {type(e).__name__}: {e}')
        return None


def review(prev, month, affiliates, parse_stats):
    """Resumen del Target Report nuevo frente a la carga anterior. 'alerts' no vacío = pedir confirmación."""
    now = _totals([a['vp'] for a in affiliates])
    rows, skipped = parse_stats.get('rows') or 0, parse_stats.get('skipped') or 0
    alerts = []
    n = lambda x: f'{round(x):,}'.replace(',', '.')
    if rows >= MIN_PEOPLE and skipped > rows * 0.2:
        alerts.append(f'{n(skipped)} de {n(rows)} filas no tienen ID o nombre y se descartarían.')
    if now['people'] >= MIN_PEOPLE and not any(a['ov'] for a in affiliates):
        alerts.append('Nadie tiene volumen de organización (OV): puede faltar una columna en el reporte.')
    if prev:
        old = prev['totals']
        if month < prev['month']:
            alerts.append(f'El Target Report es de {month} y el dataset actual es de {prev["month"]}. Parece un archivo viejo.')
        if min(old['people'], now['people']) >= MIN_PEOPLE:
            known = sum(1 for a in affiliates if a['id'] in prev['people'])
            if known < now['people'] * 0.5:
                alerts.append(f'Solo {n(known)} de {n(now["people"])} personas estaban en la carga anterior: puede ser el reporte de otro país.')
        if old['people'] >= MIN_PEOPLE and now['people'] < old['people'] * 0.5:
            alerts.append(f'Trae {n(now["people"])} personas y la carga anterior tenía {n(old["people"])}: puede estar incompleto.')
        if month == prev['month'] and old['vp'] >= 1000 and now['vp'] < old['vp'] * 0.8:
            alerts.append(f'El VP total bajó de {n(old["vp"])} a {n(now["vp"])} dentro del mismo mes, y solo debería subir.')
        if old['vp'] >= 1000 and now['vp'] > old['vp'] * 10:
            alerts.append(f'El VP total pasó de {n(old["vp"])} a {n(now["vp"])}: revisa el formato de los números.')
    return {'month': month, 'rows': rows, 'skipped': skipped, **now, 'alerts': alerts,
            'prev': dict(prev['totals'], month=prev['month'], generatedAt=prev['generatedAt']) if prev else None}


def diff(prev, month, last_closed, affiliates, rank_by_id):
    """Cambios frente a la carga anterior. Cada fila: [id, antes, ahora]. None si no hay con qué comparar."""
    if not prev or month < prev['month']:
        return None
    same_month = month == prev['month']
    new_close = bool(last_closed and prev['lastClosed'] and last_closed > prev['lastClosed'])
    out = {k: [] for k in ('rankUp', 'near', 'activated', 'stopped', 'dropped', 'new')}
    for a in affiliates:
        aid, vp = a['id'], a.get('vp') or 0
        old = prev['people'].get(aid)
        hist = a.get('history') or []
        if new_close and len(hist) > 1:
            before, after = hist[1].get('vp') or 0, hist[0].get('vp') or 0
            if before >= ACTIVE_VP > after:
                out['stopped'].append((hist[1].get('ov') or 0, [aid, round(before), round(after)]))
        if old is None:
            if a.get('inTargetReport'):
                out['new'].append((vp, [aid, None, round(vp)]))
            continue
        cur, high = (rank_by_id.get(a.get(k), {'order': 0, 'id': 'affiliate'}) for k in ('rankId', 'highestRank'))
        top = high if high['order'] >= cur['order'] else cur
        if top['order'] > old.peak:
            out['rankUp'].append((top['order'], [aid, old.rank, top['id']]))
        ev = a.get('advancementEval') or {}
        if (ev.get('isReady') or ev.get('isClose')) and old.near is False:
            pct = round(((a.get('forecast') or {}).get('probability') or {}).get('3') or 0)
            out['near'].append((pct, [aid, a.get('targetRankId') or ev.get('nextRankId'), pct]))
        if same_month and a.get('inTargetReport') and old.vp is not None:
            if old.vp < ACTIVE_VP <= vp:
                out['activated'].append((vp, [aid, round(old.vp), round(vp)]))
            elif vp < ACTIVE_VP <= old.vp:
                out['dropped'].append((old.vp, [aid, round(old.vp), round(vp)]))
    if same_month and not any(out.values()):
        return prev['changes']                           # mismo reporte otra vez: se conserva la última comparación útil
    lists = {k: [row for _, row in sorted(v, key=lambda x: -x[0])[:MAX_LIST]] for k, v in out.items()}
    return {'since': prev['generatedAt'], 'fromMonth': prev['month'], 'month': month,
            'closedMonth': last_closed if new_close else None, 'counts': {k: len(v) for k, v in out.items()}, 'lists': lists}
