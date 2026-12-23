"""Vista previa de los reportes: cuántos datos traen y si cuadran, SIN procesar ni guardar nada."""
import os

import changes
import processor

SAMPLE = 5
# Columnas del Target que, si vienen en cero para todos, suelen indicar que el reporte está incompleto o mal exportado
TARGET_FIELDS = (('vp', 'VP'), ('lp3', 'LP 3 niveles'), ('ov', 'OV'), ('enrolled', 'Inscritos totales'),
                 ('frontlineEnrolled', 'Inscritos frontales'))


def _target(month, people, name):
    stats = processor.PARSE_STATS.get('target') or {}
    ids = [a['id'] for a in people]
    return {
        'file': name, 'month': month, 'rows': stats.get('rows', len(people)), 'loaded': len(people),
        'skipped': stats.get('skipped', 0), 'duplicates': len(ids) - len(set(ids)),
        'vp': round(sum(a.get('vp') or 0 for a in people)), 'ov': round(sum(a.get('ov') or 0 for a in people)),
        'active': sum(1 for a in people if (a.get('vp') or 0) >= 100),
        'withPhone': sum(1 for a in people if a.get('phone')),
        'empty': [label for key, label in TARGET_FIELDS if people and not any(a.get(key) for a in people)],
        'sample': [{k: a.get(k) for k in ('id', 'name', 'rankId', 'vp', 'lp3', 'ov')} for a in people[:SAMPLE]],
    }


def _performance(months, history, stats, name):
    latest = [(r.get('history') or [{}])[0] for r in history.values()]
    return {
        'file': name, 'rows': stats.get('rows', len(history)), 'loaded': len(history),
        'skipped': stats.get('skipped', 0), 'duplicates': stats.get('duplicates', 0),
        'months': len(months), 'firstMonth': min(months) if months else None, 'lastMonth': max(months) if months else None,
        'active': sum(1 for m in latest if (m.get('vp') or 0) >= 100),
        'vp': round(sum(m.get('vp') or 0 for m in latest)),
        'sample': [{'id': r['id'], 'name': r['name'], 'rankId': r.get('highestRank'),
                    **{k: (r['history'][0] if r['history'] else {}).get(k) for k in ('vp', 'lp3', 'ov')}}
                   for r in list(history.values())[:SAMPLE]],
    }


def build(dataset_file, target=None, performance=None):
    """target: (mes, afiliados, archivo) o None. performance: (meses, historial, stats, archivo, en_cache) o None."""
    out = {'target': None, 'performance': None, 'previous': None, 'alerts': []}
    previous = changes.load_previous(dataset_file, processor.RANK_BY_ID)
    if previous:
        out['previous'] = dict(previous['totals'], month=previous['month'])
    if target:
        month, people, name = target
        out['target'] = _target(month, people, name)
        check = changes.review(previous, month, people, processor.PARSE_STATS.get('target') or {})
        out['alerts'] += check['alerts']
        if not people:
            out['alerts'].append('El Target Report no trae afiliados válidos.')
        if out['target']['duplicates']:
            out['alerts'].append(f'Hay {out["target"]["duplicates"]} ID repetidos en el Target Report.')
        for label in out['target']['empty']:
            out['alerts'].append(f'La columna «{label}» viene vacía para todos.')
    if performance:
        months, history, stats, name, cached = performance
        out['performance'] = dict(_performance(months, history, stats, name), cached=cached)
        if not history:
            out['alerts'].append('El Distributor Performance no trae afiliados válidos.')
        month = out['target'] and out['target']['month']
        if month and months:
            y, m = (int(x) for x in month.split('-'))
            expected = f'{y - 1}-12' if m == 1 else f'{y}-{m - 1:02d}'
            if max(months) != expected:
                out['alerts'].append(f'El Distributor Performance llega hasta {max(months)} y el Target es de {month}: lo esperado es {expected}.')
    return out


def from_files(dataset_file, target_path, dp_path):
    """Lee los archivos del servidor. Sin Performance nuevo (o si es el mismo) se usa el que está en caché."""
    target = None
    if target_path:
        month, people = processor.process_target_report(target_path)
        target = (month, people, os.path.basename(target_path))
    performance = None
    cached = processor._load_dp_cache()
    if dp_path and not (cached and (cached.get('signature') or {}).get('key') == processor._dp_signature(dp_path)['key']):
        months, history = processor.process_distributor_performance(dp_path)
        performance = (months, history, dict(processor.PARSE_STATS.get('dp') or {}), os.path.basename(dp_path), False)
    elif cached:
        performance = (cached['monthsList'], cached['dpHistory'], cached.get('dpStats') or {},
                       (cached.get('signature') or {}).get('name') or 'Distributor Performance', True)
    return build(dataset_file, target, performance)
