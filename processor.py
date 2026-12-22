"""
processor.py — 4Life Predict Intelligence Hub
Procesador backend ultra-rápido de alto rendimiento en Python.
Implementa las reglas oficiales de calificación 4Life Colombia:
  - 15 Rangos oficiales (Asociado → Platino Élite)
  - Requisitos de LP (VP), Total Enrolled, Frontline Enrolled, Lvl3GLP, Piernas calificadas por rango y OrgLP
  - Regla HighRank: El rango a obtener DEBE SER SUPERIOR al rango más alto alcanzado (HighRank).
    Si actualmente califica a uno menor o igual a su HighRank, NO APLICA como potencial de avance.
  - Filtro inteligente: No exporta afiliados inactivos de hace años para garantizar máxima velocidad en la web.
"""

import os
import sys
import csv
import gzip
import hashlib
import io
import json
import time
import re
from datetime import datetime
import predictor
import churn
import snapshots

# Directorios base
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
import storage
import countries
DATA_DIR = storage.data_dir()
os.makedirs(DATA_DIR, exist_ok=True)
OUTPUT_FILE = os.path.join(DATA_DIR, 'dataset.json')   # Colombia; ver _output_file() para el país actual


def _output_file():
    """Dataset del país actual (Colombia conserva OUTPUT_FILE)."""
    return OUTPUT_FILE if countries.current() == countries.LEGACY else countries.dataset_file()


def _country_name():
    c = countries.get(countries.current())
    return (c['name'] if c else 'Colombia').upper()

# ═══════════════════════════════════════════════════════════════════════════
# TABLA OFICIAL DE RANGOS 4LIFE (Plan Tu Proyecto de Vida)
# ═══════════════════════════════════════════════════════════════════════════
RANK_SPECS = [
    {
        'order': 0,
        'id': 'affiliate',
        'report_name': 'Affiliate',
        'name_es': 'Afiliado',
        'req_lp': 0,
        'req_total_enrolled': 0,
        'req_frontline_enrolled': 0,
        'req_lvl3_glp': 0,
        'req_legs_count': 0,
        'req_legs_rank': None,
        'req_org_lp': 0,
        'notes': 'Nivel base inicial'
    },
    {
        'order': 1,
        'id': 'associate',
        'report_name': 'Associate',
        'name_es': 'Asociado',
        'req_lp': 100,
        'req_total_enrolled': 1,
        'req_frontline_enrolled': 1,
        'req_lvl3_glp': 0,
        'req_legs_count': 0,
        'req_legs_rank': None,
        'req_org_lp': 0,
        'notes': 'No existe requisito de VP para matriculados en Asociado'
    },
    {
        'order': 2,
        'id': 'builder',
        'report_name': 'Builder',
        'name_es': 'Constructor',
        'req_lp': 100,
        'req_total_enrolled': 3,
        'req_frontline_enrolled': 3,
        'req_lvl3_glp': 0,
        'req_legs_count': 0,
        'req_legs_rank': None,
        'req_org_lp': 0,
        'notes': 'Al menos mitad en línea frontal'
    },
    {
        'order': 3,
        'id': 'builder_elite',
        'report_name': 'Builder Elite',
        'name_es': 'Constructor Élite',
        'req_lp': 100,
        'req_total_enrolled': 3,
        'req_frontline_enrolled': 3,
        'req_lvl3_glp': 1000,
        'req_legs_count': 0,
        'req_legs_rank': None,
        'req_org_lp': 0,
        'notes': 'Al menos mitad en línea frontal'
    },
    {
        'order': 4,
        'id': 'diamond',
        'report_name': 'Diamond',
        'name_es': 'Diamante',
        'req_lp': 100,
        'req_total_enrolled': 6,
        'req_frontline_enrolled': 3,
        'req_lvl3_glp': 3000,
        'req_legs_count': 0,
        'req_legs_rank': None,
        'req_org_lp': 0,
        'notes': 'Al menos mitad en línea frontal'
    },
    {
        'order': 5,
        'id': 'diamond_elite',
        'report_name': 'Diamond Elite',
        'name_es': 'Diamante Élite',
        'req_lp': 100,
        'req_total_enrolled': 6,
        'req_frontline_enrolled': 3,
        'req_lvl3_glp': 5000,
        'req_legs_count': 2,
        'req_legs_rank': 'builder_elite',
        'req_org_lp': 0,
        'notes': '2 piernas Constructor Élite'
    },
    {
        'order': 6,
        'id': 'presidential',
        'report_name': 'Presidential',
        'name_es': 'Presidencial',
        'req_lp': 100,
        'req_total_enrolled': 8,
        'req_frontline_enrolled': 4,
        'req_lvl3_glp': 10000,
        'req_legs_count': 2,
        'req_legs_rank': 'diamond',
        'req_org_lp': 0,
        'notes': '2 piernas Diamante'
    },
    {
        'order': 7,
        'id': 'presidential_elite',
        'report_name': 'Presidential Elite',
        'name_es': 'Presidencial Élite',
        'req_lp': 100,
        'req_total_enrolled': 8,
        'req_frontline_enrolled': 4,
        'req_lvl3_glp': 15000,
        'req_legs_count': 2,
        'req_legs_rank': 'diamond_elite',
        'req_org_lp': 0,
        'notes': '2 piernas Diamante Élite'
    },
    {
        'order': 8,
        'id': 'bronze',
        'report_name': 'Bronze',
        'name_es': 'Bronce',
        'req_lp': 100,
        'req_total_enrolled': 10,
        'req_frontline_enrolled': 5,
        'req_lvl3_glp': 20000,
        'req_legs_count': 2,
        'req_legs_rank': 'presidential',
        'req_org_lp': 0,
        'notes': '2 piernas Presidencial'
    },
    {
        'order': 9,
        'id': 'bronze_elite',
        'report_name': 'Bronze Elite',
        'name_es': 'Bronce Élite',
        'req_lp': 100,
        'req_total_enrolled': 10,
        'req_frontline_enrolled': 5,
        'req_lvl3_glp': 20000,
        'req_legs_count': 3,
        'req_legs_rank': 'presidential',
        'req_org_lp': 50000,
        'notes': '3 piernas Presidencial'
    },
    {
        'order': 10,
        'id': 'silver',
        'report_name': 'Silver',
        'name_es': 'Plata',
        'req_lp': 100,
        'req_total_enrolled': 10,
        'req_frontline_enrolled': 5,
        'req_lvl3_glp': 20000,
        'req_legs_count': 3,
        'req_legs_rank': 'presidential_elite',
        'req_org_lp': 100000,
        'notes': '3 piernas Presidencial Élite'
    },
    {
        'order': 11,
        'id': 'silver_elite',
        'report_name': 'Silver Elite',
        'name_es': 'Plata Élite',
        'req_lp': 100,
        'req_total_enrolled': 10,
        'req_frontline_enrolled': 5,
        'req_lvl3_glp': 20000,
        'req_legs_count': 3,
        'req_legs_rank': 'bronze',
        'req_org_lp': 175000,
        'notes': '3 piernas Bronce'
    },
    {
        'order': 12,
        'id': 'gold',
        'report_name': 'Gold',
        'name_es': 'Oro',
        'req_lp': 100,
        'req_total_enrolled': 12,
        'req_frontline_enrolled': 6,
        'req_lvl3_glp': 20000,
        'req_legs_count': 3,
        'req_legs_rank': 'bronze',
        'req_org_lp': 250000,
        'notes': 'Requiere haber alcanzado Plata Élite antes de Oro'
    },
    {
        'order': 13,
        'id': 'gold_elite',
        'report_name': 'Gold Elite',
        'name_es': 'Oro Élite',
        'req_lp': 100,
        'req_total_enrolled': 12,
        'req_frontline_enrolled': 6,
        'req_lvl3_glp': 20000,
        'req_legs_count': 3,
        'req_legs_rank': 'silver',
        'req_org_lp': 500000,
        'notes': '3 piernas Plata'
    },
    {
        'order': 14,
        'id': 'platinum',
        'report_name': 'Platinum',
        'name_es': 'Platino',
        'req_lp': 100,
        'req_total_enrolled': 12,
        'req_frontline_enrolled': 6,
        'req_lvl3_glp': 20000,
        'req_legs_count': 3,
        'req_legs_rank': 'gold',
        'req_org_lp': 1000000,
        'notes': '3 piernas Oro'
    },
    {
        'order': 15,
        'id': 'platinum_elite',
        'report_name': 'Platinum Elite',
        'name_es': 'Platino Élite',
        'req_lp': 100,
        'req_total_enrolled': 12,
        'req_frontline_enrolled': 6,
        'req_lvl3_glp': 20000,
        'req_legs_count': 3,
        'req_legs_rank': 'gold_elite',
        'req_org_lp': 2000000,
        'notes': '3 piernas Oro Élite'
    }
]

RANK_BY_ID = {r['id']: r for r in RANK_SPECS}
RANK_BY_ORDER = {r['order']: r for r in RANK_SPECS}

RANK_NAME_MAP = {
    'affiliate': 'affiliate',
    'preferred customer': 'preferred_customer',
    'associate': 'associate',
    'builder': 'builder',
    'builder elite': 'builder_elite',
    'diamond': 'diamond',
    'diamond elite': 'diamond_elite',
    'presidential': 'presidential',
    'presidential elite': 'presidential_elite',
    'bronze': 'bronze',
    'bronze elite': 'bronze_elite',
    'silver': 'silver',
    'silver elite': 'silver_elite',
    'gold': 'gold',
    'gold elite': 'gold_elite',
    'platinum': 'platinum',
    'platinum elite': 'platinum_elite',
    # Español
    'afiliado': 'affiliate',
    'cliente preferencial': 'preferred_customer',
    'asociado': 'associate',
    'constructor': 'builder',
    'constructor élite': 'builder_elite',
    'constructor elite': 'builder_elite',
    'diamante': 'diamond',
    'diamante élite': 'diamond_elite',
    'diamante elite': 'diamond_elite',
    'presidencial': 'presidential',
    'presidencial élite': 'presidential_elite',
    'presidencial elite': 'presidential_elite',
    'bronce': 'bronze',
    'bronce élite': 'bronze_elite',
    'bronce elite': 'bronze_elite',
    'plata': 'silver',
    'plata élite': 'silver_elite',
    'plata elite': 'silver_elite',
    'oro': 'gold',
    'oro élite': 'gold_elite',
    'oro elite': 'gold_elite',
    'platino': 'platinum',
    'platino élite': 'platinum_elite',
    'platino elite': 'platinum_elite',
}

def clean_rank(val):
    if not val:
        return 'affiliate'
    key = str(val).strip().lower()
    return RANK_NAME_MAP.get(key, 'affiliate')

def clean_num(val):
    if val is None or val == '' or val == '0':
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip()
    if not s or s == '0' or s == 'None' or s == 'none':
        return 0.0
    if ',' in s:
        if '.' in s:
            if s.rfind('.') > s.rfind(','):
                s = s.replace(',', '')       # Formato US: 1,234.56 -> 1234.56
            else:
                s = s.replace('.', '').replace(',', '.')  # Formato CO/EU: 1.234,56 -> 1234.56
        else:
            s = s.replace(',', '.')
    try:
        return float(s)
    except ValueError:
        return 0.0

def clean_id(val):
    if val is None or val == '':
        return None
    s = str(val).strip()
    if not s or s.lower() == 'none':
        return None
    try:
        f = float(s)
        return str(int(f))
    except:
        return s

def clean_date_str(val):
    if not val or str(val).strip().lower() in ('none', ''):
        return None
    s = str(val).strip()
    try:
        f = float(s)
        if f > 20000 and f < 70000:
            import datetime
            epoch = datetime.date(1899, 12, 30)
            d = epoch + datetime.timedelta(days=int(f))
            return d.strftime('%Y-%m')
    except:
        pass
    m = re.search(r'(\d{1,4})[/-](\d{1,2})[/-](\d{2,4})', s)
    if m:
        p1, p2, p3 = m.group(1), m.group(2), m.group(3)
        if len(p1) == 4:
            return f"{p1}-{p2.zfill(2)}"
        elif len(p3) >= 2:
            y = p3 if len(p3) == 4 else f"20{p3}"
            return f"{y}-{p1.zfill(2)}"
    return None

def count_legs_for_rank(legs_by_rank, required_leg_rank):
    """
    Cuenta piernas calificadas al rango requerido o superior.
    Un rango superior siempre califica para un requisito de rango menor.
    """
    if not required_leg_rank:
        return 0
    order_keys = [
        'builder_elite', 'diamond', 'diamond_elite', 'presidential',
        'presidential_elite', 'bronze', 'bronze_elite', 'silver',
        'silver_elite', 'gold', 'gold_elite', 'platinum', 'platinum_elite'
    ]
    if required_leg_rank not in order_keys:
        return 0
    start = order_keys.index(required_leg_rank)
    return sum(legs_by_rank.get(k, 0) for k in order_keys[start:])

def _eval_single_target(aff, target_spec, current_rk, base_order):
    """Evalúa requisitos oficiales de un rango objetivo específico para un afiliado."""
    req_lp = target_spec['req_lp']
    req_tot = target_spec['req_total_enrolled']
    req_front = target_spec['req_frontline_enrolled']
    req_glp = target_spec['req_lvl3_glp']
    req_legs = target_spec['req_legs_count']
    req_leg_rk = target_spec['req_legs_rank']
    req_ov = target_spec['req_org_lp']

    vp = aff.get('vp', 0.0)
    tot = aff.get('enrolled', 0)
    front = aff.get('frontlineEnrolled', 0)
    glp = aff.get('lp3', 0.0)
    ov = aff.get('ov', 0.0)
    legs_by_rank = aff.get('legsByRank', {})
    # Una pierna independiente nace en un afiliado de la línea frontal: no puede haber más piernas que frontales.
    qualified_legs = min(count_legs_for_rank(legs_by_rank, req_leg_rk), front) if req_legs > 0 else 0

    f_vp = min(vp / req_lp, 1.0) if req_lp > 0 else 1.0
    f_tot = min(tot / req_tot, 1.0) if req_tot > 0 else 1.0
    f_front = min(front / req_front, 1.0) if req_front > 0 else 1.0
    f_glp = min(glp / req_glp, 1.0) if req_glp > 0 else 1.0
    f_legs = min(qualified_legs / req_legs, 1.0) if req_legs > 0 else 1.0
    f_ov = min(ov / req_ov, 1.0) if req_ov > 0 else 1.0

    factors_list = [f_vp]
    if req_tot > 0: factors_list.append(f_tot)
    if req_front > 0: factors_list.append(f_front)
    if req_glp > 0: factors_list.append(f_glp)
    if req_legs > 0: factors_list.append(f_legs)
    if req_ov > 0: factors_list.append(f_ov)

    # Progreso "justo": el promedio simple inflaba el avance cuando falta un requisito duro (p. ej. piernas
    # en 0 con todo lo demas cumplido daba ~80%). Se penaliza por el requisito mas debil:
    # 100% solo si todo cumple; con un requisito en 0 el maximo es la mitad del promedio.
    _mean = sum(factors_list) / len(factors_list)
    _weakest = min(factors_list)
    overall_progress = round(_mean * (0.5 + 0.5 * _weakest) * 100, 1)
    met_count = sum(1 for f in factors_list if f >= 1.0)
    total_reqs = len(factors_list)

    missing = []
    if f_vp < 1.0: missing.append(f"Faltan {int(req_lp - vp)} LP personales (VP)")
    if f_front < 1.0: missing.append(f"Faltan {int(req_front - front)} inscritos frontales")
    if f_tot < 1.0: missing.append(f"Faltan {int(req_tot - tot)} inscritos totales")
    if f_glp < 1.0: missing.append(f"Faltan {int(req_glp - glp):,} LP en 3 niveles".replace(',', '.'))
    if f_legs < 1.0: missing.append(f"Faltan {int(req_legs - qualified_legs)} piernas de {RANK_BY_ID.get(req_leg_rk, {}).get('name_es', req_leg_rk)}")
    if f_ov < 1.0: missing.append(f"Faltan {int(req_ov - ov):,} OV organizacional".replace(',', '.'))

    # Oro requiere haber alcanzado Plata Élite antes
    prior_gold_blocked = (target_spec['id'] == 'gold' and base_order < 11 and current_rk['order'] < 12)
    if prior_gold_blocked:
        missing.append("Requiere haber alcanzado Plata Élite antes de Oro")

    volume_met = (f_vp >= 1.0) and (f_glp >= 1.0) and (f_ov >= 1.0)
    legs_met = (req_legs == 0) or (f_legs >= 1.0)
    is_live = current_rk['order'] >= target_spec['order']
    is_ready_paper = all(f >= 1.0 for f in factors_list) and not prior_gold_blocked

    hidden_gap = False
    is_ready = is_ready_paper
    if is_ready_paper and aff.get('inTargetReport') and current_rk['order'] < target_spec['order']:
        hidden_gap = True
        is_ready = False
        overall_progress = min(overall_progress, 99.0)
        missing.append('Cumple en papel, pero el reporte en tiempo real aún no lo sube de rango: '
                       'revisar piernas independientes en la línea frontal y el volumen sin compresión')

    return {
        'spec': target_spec,
        'progress': overall_progress,
        'f_vp': f_vp,
        'factors_list': factors_list,
        'metCount': met_count,
        'totalReqs': total_reqs,
        'missing': missing,
        'qualifiedLegs': qualified_legs,
        'reqLegs': req_legs,
        'volumeMet': volume_met,
        'legsMet': legs_met,
        'isLive': is_live,
        'isReadyPaper': is_ready_paper,
        'isReady': is_ready,
        'hiddenGap': hidden_gap,
        'priorGoldBlocked': prior_gold_blocked,
    }


def evaluate_affiliate_advancement(aff):
    """
    Evalúa el avance de rango con la regla estricta oficial 4Life y soporte de avance múltiple (2+ rangos):
    1. Base de comparación = high_rk (Rango más alto alcanzado en performance/reporte).
    2. Evalúa todos los rangos superiores (base_order + 1 .. 15) para detectar cuando un afiliado
       califica o cumple volumen/requisitos para saltar 2 o más rangos a la vez.
    3. Si actualmente califica a un rango MENOR a su HighRank ("está aplicando a uno menor"),
       NO APLICA COMO POTENCIAL DE AVANCE (debe recalificar su propio rango antes de avanzar),
       aunque conserva en `multiRankTargets` los rangos superiores alcanzables si ya tiene el volumen.
    4. Solo si ya cumple o iguala su HighRank y avanza hacia un rango superior, aplica como potencial.
    """
    current_rk = RANK_BY_ID.get(aff.get('qualifyingRankId') or aff.get('rankId'), RANK_SPECS[0])
    high_rk = RANK_BY_ID.get(aff.get('highestRank'), current_rk)

    # Si HighRank es 'affiliate' o no definido, usar el mayor entre current y high
    base_order = max(current_rk['order'], high_rk['order']) if high_rk['order'] == 0 else high_rk['order']
    if base_order >= 15:
        return {
            'isPotential': False,
            'reason': 'Rango máximo alcanzado (Platino Élite)',
            'currentRank': current_rk['name_es'],
            'highestRank': high_rk['name_es'],
            'targetRank': None,
            'targetRankId': None,
            'ranksAhead': 0,
            'progress': 100.0,
            'status': 'max_rank',
            'isReady': False,
            'isClose': False,
            'missingRequirements': [],
            'qualifiedLegsForTarget': 0,
            'requiredLegs': 0,
            'multiRankTargets': []
        }

    is_below_highrank = (current_rk['order'] < high_rk['order']) and (high_rk['order'] > 0)
    vp = aff.get('vp', 0.0)
    tot = aff.get('enrolled', 0)
    front = aff.get('frontlineEnrolled', 0)
    glp = aff.get('lp3', 0.0)

    # Evaluar rangos superiores desde base_order + 1 hasta 15
    next_order = base_order + 1
    primary_order = next_order
    evals_by_order = {}

    # Si está completamente en cero, solo evaluar el inmediato superior para mantener el archivo liviano
    has_activity = (vp > 0 or glp > 0 or tot > 0 or aff.get('ov', 0.0) > 0 or current_rk['order'] > base_order)
    max_scan = 15 if has_activity else next_order

    for o in range(next_order, max_scan + 1):
        spec_o = RANK_BY_ORDER.get(o)
        if not spec_o:
            break
        ev_o = _eval_single_target(aff, spec_o, current_rk, base_order)
        evals_by_order[o] = ev_o

        if o > next_order and not ev_o['priorGoldBlocked']:
            # ¿Puede saltar directo a este rango superior (+2 o más)?
            # 1) Ya califica en tiempo real en Target Report, o cumple 100% en papel
            # 2) Ya cumple todo el volumen y piernas de este rango superior (con avance estructural >= 50% o progreso >= 65%)
            has_structural_base = (
                tot >= spec_o['req_total_enrolled'] * 0.5
                or front >= spec_o['req_frontline_enrolled'] * 0.5
                or ev_o['progress'] >= 65.0
            )
            meaningful_jump = (
                spec_o['req_lvl3_glp'] > 0
                or spec_o['req_org_lp'] > 0
                or spec_o['req_legs_count'] > 0
                or tot >= 2
            )
            if ev_o['isLive'] or ev_o['isReadyPaper']:
                primary_order = o
            elif not is_below_highrank and ev_o['volumeMet'] and ev_o['legsMet'] and meaningful_jump and has_structural_base:
                primary_order = o

    chosen = evals_by_order[primary_order]
    target_spec = chosen['spec']
    ranks_ahead = target_spec['order'] - base_order
    overall_progress = chosen['progress']
    missing = list(chosen['missing'])

    # Construir escalera de rangos alcanzables cuando hay opciones más allá del +1 o salto múltiple
    multi_targets = []
    if has_activity:
        for o in sorted(evals_by_order.keys()):
            ev_o = evals_by_order[o]
            sp = ev_o['spec']
            # Incluir el +1 inmediato, el objetivo principal, y cualquier rango superior viable
            is_meaningful_vol = sp['req_lvl3_glp'] > 0 or sp['req_org_lp'] > 0 or sp['req_legs_count'] > 0 or tot >= 2
            viable_higher = (
                ev_o['isLive']
                or ev_o['isReadyPaper']
                or (ev_o['volumeMet'] and is_meaningful_vol)
                or (ev_o['progress'] >= 55.0 and o <= primary_order + 2)
            )
            if o in (next_order, primary_order) or (o > next_order and viable_higher):
                multi_targets.append({
                    'rankId': sp['id'],
                    'rankName': sp['name_es'],
                    'order': o,
                    'ranksAhead': o - base_order,
                    'progress': ev_o['progress'],
                    'isPrimary': o == primary_order,
                    'isLive': ev_o['isLive'],
                    'isReady': ev_o['isReady'],
                    'hiddenGap': ev_o['hiddenGap'],
                    'volumeMet': ev_o['volumeMet'],
                    'metCount': ev_o['metCount'],
                    'totalReqs': ev_o['totalReqs'],
                    'missingRequirements': ev_o['missing'],
                })
        # Solo conservar la escalera si aporta información multi-rango (2+ opciones)
        if len(multi_targets) <= 1:
            multi_targets = []
        elif len(multi_targets) > 4:
            # Conservar siempre +1, el primario, y los más avanzados hasta máx. 4
            keep = [m for m in multi_targets if m['order'] in (next_order, primary_order)]
            rest = [m for m in multi_targets if m['order'] not in (next_order, primary_order)]
            multi_targets = sorted(keep + rest[:4 - len(keep)], key=lambda m: m['order'])

    if is_below_highrank:
        return {
            'isPotential': False,
            'currentRank': current_rk['name_es'],
            'highestRank': high_rk['name_es'],
            'targetRank': target_spec['name_es'],
            'targetRankId': target_spec['id'],
            'ranksAhead': ranks_ahead,
            'progress': overall_progress,
            'status': 'below_highrank',
            'isReady': False,
            'isClose': False,
            'reason': f"Califica a {current_rk['name_es']} (menor a su HighRank {high_rk['name_es']}). Debe recalificar antes de avanzar.",
            'missingRequirements': missing,
            'qualifiedLegsForTarget': chosen['qualifiedLegs'],
            'requiredLegs': chosen['reqLegs'],
            'metCount': chosen['metCount'],
            'totalReqs': chosen['totalReqs'],
            'multiRankTargets': multi_targets,
        }

    is_ready = chosen['isReady']
    hidden_gap = chosen['hiddenGap']
    is_close = (overall_progress >= 70.0 and chosen['f_vp'] >= 1.0)
    is_at_risk = (overall_progress >= 40.0 and chosen['f_vp'] >= 1.0)
    jump_tag = f" (+{ranks_ahead} rangos)" if ranks_ahead >= 2 else ""

    if is_ready:
        is_potential = True
        status = 'promoted'
        reason = (f"¡Cumple 100% los requisitos para subir +{ranks_ahead} rangos directo a {target_spec['name_es']}!"
                  if ranks_ahead >= 2 else
                  f"¡Cumple 100% de los requisitos para avanzar a {target_spec['name_es']}!")
    elif is_close:
        is_potential = True
        status = 'onTrack'
        reason = (f"Cumple en papel {target_spec['name_es']}{jump_tag}, pero falta confirmar un requisito (piernas independientes o volumen sin compresión)"
                  if hidden_gap else f"Alto potencial para avanzar a {target_spec['name_es']}{jump_tag} ({overall_progress}%)")
    elif is_at_risk:
        is_potential = True
        status = 'atRisk'
        reason = f"Potencial medio para avanzar a {target_spec['name_es']}{jump_tag} ({overall_progress}%)"
    else:
        is_potential = False
        status = 'maintaining'
        reason = f"Manteniendo rango {high_rk['name_es']}. Progreso a {target_spec['name_es']}{jump_tag}: {overall_progress}%"

    return {
        'isPotential': is_potential,
        'currentRank': current_rk['name_es'],
        'highestRank': high_rk['name_es'],
        'targetRank': target_spec['name_es'],
        'targetRankId': target_spec['id'],
        'ranksAhead': ranks_ahead,
        'progress': overall_progress,
        'status': status,
        'isReady': is_ready,
        'isClose': is_close,
        'reason': reason,
        'missingRequirements': missing,
        'qualifiedLegsForTarget': chosen['qualifiedLegs'],
        'requiredLegs': chosen['reqLegs'],
        'metCount': chosen['metCount'],
        'totalReqs': chosen['totalReqs'],
        'hiddenGap': hidden_gap,
        'multiRankTargets': multi_targets,
    }

def calculate_builder_bonus(aff, sponsor_map):
    """
    Reglas Oficiales Builder Bonus 4Life Colombia en COP:
    - Yo y mis 3: 120.000 COP (Constructor o Constructor Élite)
    - Yo y mis 9: 480.000 COP (Constructor, Constructor Élite, Diamante o Diamante Élite)
    - Yo y mis 27: 1.920.000 COP (Todos los rangos; si su HighRank es Bronce o superior, DEBE calificar a su HighRank en el mes)
    """
    vp = aff.get('vp', 0.0)
    enrolled = aff.get('frontlineEnrolled', 0) or aff.get('enrolled', 0)
    lp3 = aff.get('lp3', 0.0)
    base_ok = (vp >= 100.0) and (enrolled >= 3) and (lp3 >= 600.0)

    curr_rk_id = aff.get('qualifyingRankId') or aff.get('rankId', 'affiliate')
    high_rk_id = aff.get('highestRank', curr_rk_id)
    curr_spec = RANK_BY_ID.get(curr_rk_id, RANK_SPECS[0])
    high_spec = RANK_BY_ID.get(high_rk_id, curr_spec)

    curr_order = curr_spec['order']
    high_order = high_spec['order']

    direct_children = sponsor_map.get(aff['id'], [])
    tier1_children = [
        c for c in direct_children
        if (c.get('vp', 0.0) >= 100.0) and ((c.get('frontlineEnrolled', 0) or c.get('enrolled', 0)) >= 3) and (c.get('lp3', 0.0) >= 600.0)
    ]

    tier = 0
    tier_name = ''
    bonus_cop = 0
    eligible = False
    ineligibility_reason = ''

    # Tier 3: Yo y mis 27 -> 1.920.000 COP
    if base_ok and len(tier1_children) >= 3:
        level2_children = []
        for dc in direct_children:
            level2_children.extend(sponsor_map.get(dc['id'], []))
        tier1_level2 = [
            c for c in level2_children
            if (c.get('vp', 0.0) >= 100.0) and ((c.get('frontlineEnrolled', 0) or c.get('enrolled', 0)) >= 3) and (c.get('lp3', 0.0) >= 600.0)
        ]

        if len(tier1_level2) >= 9:
            if high_order >= 8: # Bronce o superior
                if curr_order >= high_order:
                    tier = 3
                    tier_name = 'Yo y mis 27'
                    bonus_cop = 1920000
                    eligible = True
                else:
                    ineligibility_reason = f"Rango más alto es {high_spec['name_es']}. Debe calificar a su rango más alto en el mes para cobrar el bono de 1.920.000 COP."
            else:
                tier = 3
                tier_name = 'Yo y mis 27'
                bonus_cop = 1920000
                eligible = True

    # Tier 2: Yo y mis 9 -> 480.000 COP
    if tier == 0 and base_ok and len(tier1_children) >= 3:
        if curr_rk_id in ('builder', 'builder_elite', 'diamond', 'diamond_elite'):
            tier = 2
            tier_name = 'Yo y mis 9'
            bonus_cop = 480000
            eligible = True
        else:
            ineligibility_reason = f"El bono Yo y mis 9 (480.000 COP) requiere rango Constructor, Constructor Élite, Diamante o Diamante Élite (actual: {curr_spec['name_es']})."

    # Tier 1: Yo y mis 3 -> 120.000 COP
    if tier == 0 and base_ok:
        if curr_rk_id in ('builder', 'builder_elite'):
            tier = 1
            tier_name = 'Yo y mis 3'
            bonus_cop = 120000
            eligible = True
        else:
            if not ineligibility_reason:
                ineligibility_reason = f"El bono Yo y mis 3 (120.000 COP) requiere rango Constructor o Constructor Élite (actual: {curr_spec['name_es']})."

    is_close = (not eligible) and (vp >= 100.0) and (((aff.get('frontlineEnrolled', 0) or aff.get('enrolled', 0)) >= 2) or (lp3 >= 450.0))

    return {
        'qualified': eligible,
        'tier': tier,
        'tierName': tier_name,
        'bonusCOP': bonus_cop,
        'bonusFormatted': f"${bonus_cop:,.0f} COP".replace(',', '.'),
        'eligible': eligible,
        'ineligibilityReason': ineligibility_reason,
        'close': is_close,
        'checks': {'vpOk': vp >= 100.0, 'enrolledOk': enrolled >= 3, 'lpOk': lp3 >= 600.0}
    }

def _split_ext_gz(path):
    """Retorna (ext_base, is_gz) soportando archivos .csv.gz, .xls.gz, .xlsb.gz, etc."""
    low = path.lower()
    if low.endswith('.gz'):
        return os.path.splitext(low[:-3])[1], True
    return os.path.splitext(low)[1], False


def _detect_text_encoding(path, is_gz=False):
    opener = gzip.open if is_gz else open
    with opener(path, 'rb') as f:
        raw = f.read(256 * 1024)
    try:
        raw.decode('utf-8')
        return 'utf-8'
    except UnicodeDecodeError:
        return 'cp1252'


def process_target_report(file_path):
    ext, is_gz = _split_ext_gz(file_path)
    rows = []

    if ext == '.csv':
        _enc = _detect_text_encoding(file_path, is_gz)
        opener = (lambda p: gzip.open(p, 'rt', encoding=_enc, errors='replace')) if is_gz else (lambda p: open(p, 'r', encoding=_enc, errors='replace'))
        with opener(file_path) as f:
            first_lines = [f.readline() for _ in range(25)]
            sample = "".join(first_lines)
            delimiter = ';' if sample.count(';') > sample.count(',') else ','

        with opener(file_path) as f:
            reader = csv.reader(f, delimiter=delimiter)
            rows = [r for r in reader if any(r)]
    elif ext in ('.xls', '.xlsx'):
        import xlrd
        if is_gz:
            with gzip.open(file_path, 'rb') as gz:
                wb = xlrd.open_workbook(file_contents=gz.read())
        else:
            wb = xlrd.open_workbook(file_path)
        sh = wb.sheet_by_index(0)
        for r in range(sh.nrows):
            rows.append(sh.row_values(r))
    else:
        raise ValueError(f"Formato no soportado para Target Report: {ext}{'.gz' if is_gz else ''}")

    if not rows:
        return None, []

    header_idx = -1
    for i, r in enumerate(rows[:15]):
        line_str = " ".join(str(c).lower() for c in r)
        if 'distid' in line_str:
            header_idx = i
            break
            
    if header_idx == -1:
        raise ValueError("No se encontró la columna 'DistId' en el Target Report.")

    headers = [str(c).strip() for c in rows[header_idx]]
    col = {h: idx for idx, h in enumerate(headers)}

    def get_val(r, name, default=''):
        idx = col.get(name)
        if idx is not None and idx < len(r):
            return r[idx]
        return default

    affiliates = []
    month_key = None
    t_rows = t_skip = 0

    for r in rows[header_idx + 1:]:
        t_rows += 1
        dist_id = clean_id(get_val(r, 'DistId'))
        if not dist_id or dist_id == '0':
            t_skip += 1
            continue

        name = str(get_val(r, 'EnglishName') or get_val(r, 'Name') or '').strip()
        if not name:
            t_skip += 1
            continue

        last_updated = get_val(r, 'LastUpdated')
        if not month_key and last_updated:
            month_key = clean_date_str(last_updated)

        legs_by_rank = {
            'builder_elite': clean_num(get_val(r, 'BuildEliteLegs')),
            'diamond': clean_num(get_val(r, 'DiamLegs')),
            'diamond_elite': clean_num(get_val(r, 'DiamEliteLegs')),
            'presidential': clean_num(get_val(r, 'PresLegs')),
            'bronze': clean_num(get_val(r, 'BronzeLegs')),
            'bronze_elite': clean_num(get_val(r, 'BronzeEliteLegs')),
            'silver': clean_num(get_val(r, 'SilverLegs')),
            'silver_elite': clean_num(get_val(r, 'SilverEliteLegs')),
            'gold': clean_num(get_val(r, 'GoldLegs')),
            'gold_elite': clean_num(get_val(r, 'GoldEliteLegs')),
            'platinum': clean_num(get_val(r, 'PlatLegs')),
            'platinum_elite': clean_num(get_val(r, 'PlatEliteLegs')),
        }

        qualified_legs = sum(v for k, v in legs_by_rank.items() if k != 'builder_elite')

        affiliates.append({
            'id': dist_id,
            'name': name,
            'department': str(get_val(r, 'BillState') or '').strip(),
            'country': str(get_val(r, 'BillCountry') or _country_name()).strip(),
            'phone': str(get_val(r, 'MobilePhone') or '').strip(),
            'rankId': clean_rank(get_val(r, 'RankDescription')),
            'lastPaidRank': clean_rank(get_val(r, 'LastPARDescription')),
            'highestRank': clean_rank(get_val(r, 'HighRankDescription')),
            'vp': clean_num(get_val(r, 'LP')),
            'lp3': clean_num(get_val(r, 'Lvl3GLP')),
            'ov': clean_num(get_val(r, 'OrgLP')),
            'enrolled': int(clean_num(get_val(r, 'TotalEnrolled'))),
            'frontlineEnrolled': int(clean_num(get_val(r, 'FrontLineEnrolled'))),
            'qualifiedLegs': int(qualified_legs),
            'legsByRank': legs_by_rank,
            'orgLevel': int(clean_num(get_val(r, 'Lvl'))),
            'active': True,
        })

    if not month_key:
        now = datetime.now()
        month_key = f"{now.year}-{str(now.month).zfill(2)}"

    PARSE_STATS['target'] = {'rows': t_rows, 'skipped': t_skip, 'loaded': len(affiliates)}
    return month_key, affiliates

PARSE_STATS = {'target': {}, 'dp': {}}   # filas leídas / descartadas por archivo (para el resumen de cobertura)

DP_DATE_RANKS = ['diamond', 'diamond_elite', 'presidential', 'presidential_elite', 'bronze', 'bronze_elite',
                 'silver', 'silver_elite', 'gold', 'gold_elite', 'platinum', 'platinum_elite']


def process_distributor_performance(file_path):
    ext, is_gz = _split_ext_gz(file_path)

    if ext in ('.csv', '.txt'):
        # Probar UTF-8 primero para respetar tildes, eñes y caracteres especiales en nombres
        encoding = 'utf-8'
        try:
            opener_u8 = (lambda p: gzip.open(p, 'rt', encoding='utf-8')) if is_gz else (lambda p: open(p, 'r', encoding='utf-8'))
            with opener_u8(file_path) as tf:
                sample = "".join(tf.readline() for _ in range(8))
                if 'Ã' in sample:
                    encoding = 'latin-1'
        except Exception:
            encoding = 'latin-1'

        opener_tx = (lambda p: gzip.open(p, 'rt', encoding=encoding, errors='replace')) if is_gz else (lambda p: open(p, 'r', encoding=encoding, errors='replace'))
        with opener_tx(file_path) as f:
            first_lines = [f.readline() for _ in range(25)]
            sample = "".join(first_lines)
            delimiter = ';' if sample.count(';') > sample.count(',') else ','

        f = opener_tx(file_path)
        reader = csv.reader(f, delimiter=delimiter)
        iterator = reader
    elif ext == '.xlsb':
        from pyxlsb import open_workbook
        if is_gz:
            with gzip.open(file_path, 'rb') as gz:
                wb = open_workbook(io.BytesIO(gz.read()))
        else:
            wb = open_workbook(file_path)
        sheet = wb.get_sheet(1)
        iterator = ([c.v for c in r] for r in sheet.rows())
    else:
        raise ValueError(f"Formato no soportado para Distributor Performance: {ext}{'.gz' if is_gz else ''}")

    header_row = None
    for row in iterator:
        row_str = " ".join(str(c).lower() for c in row if c is not None)
        if 'distid' in row_str:
            header_row = [str(c).strip() if c is not None else '' for c in row]
            break

    if not header_row:
        raise ValueError("No se encontró la fila con 'Distid' en Distributor Performance.")

    months = []
    for c in range(23, 35):
        val = header_row[c] if c < len(header_row) else ''
        mk = clean_date_str(val) or f"mes_{c-22}"
        months.append(mk)

    affiliates_history = {}
    d_rows = d_skip = d_dup = 0

    for row in iterator:
        if not row:
            continue
        d_rows += 1
        dist_id = clean_id(row[0] if len(row) > 0 else None)
        if not dist_id or dist_id == '0':
            d_skip += 1
            continue

        name = str(row[2] if len(row) > 2 and row[2] else (row[6] if len(row) > 6 else '')).strip()
        if not name:
            d_skip += 1
            continue
        if dist_id in affiliates_history:
            d_dup += 1

        department = str(row[7]).strip() if len(row) > 7 and row[7] else ''
        high_rank = clean_rank(row[10] if len(row) > 10 else None)
        enroller_id = clean_id(row[71] if len(row) > 71 else None)
        enroller_name = str(row[72] if len(row) > 72 and row[72] else '').strip()
        sponsor_id = clean_id(row[73] if len(row) > 73 else None)
        sponsor_name = str(row[74] if len(row) > 74 and row[74] else '').strip()

        # "When Rank Achieved": fecha (mes) en que alcanzó cada rango desde Diamante (columnas 11..22)
        rank_dates = {}
        for k, rid in enumerate(DP_DATE_RANKS):
            c = 11 + k
            mk = clean_date_str(row[c]) if c < len(row) and row[c] else None
            if mk:
                rank_dates[rid] = mk

        monthly_data = []
        has_recent_volume = False

        for m_idx in range(12):
            vp_col = 23 + m_idx
            lp3_col = 35 + m_idx
            ov_col = 47 + m_idx
            par_col = 59 + m_idx

            vp = clean_num(row[vp_col]) if vp_col < len(row) else 0.0
            lp3 = clean_num(row[lp3_col]) if lp3_col < len(row) else 0.0
            ov = clean_num(row[ov_col]) if ov_col < len(row) else 0.0
            par = clean_rank(row[par_col] if par_col < len(row) else None)

            # Considerar activo reciente si tiene volumen en los últimos 3 meses
            if m_idx < 3 and (vp > 0 or lp3 > 0 or ov > 0):
                has_recent_volume = True

            monthly_data.append({
                'month': months[m_idx],
                'vp': vp,
                'lp3': lp3,
                'ov': ov,
                'paidRank': par
            })

        affiliates_history[dist_id] = {
            'id': dist_id,
            'name': name,
            'department': department,
            'highestRank': high_rank,
            'enrollerId': enroller_id,
            'enrollerName': enroller_name,
            'sponsorId': sponsor_id,
            'sponsorName': sponsor_name,
            'leaderName': enroller_name, # Matriculador oficial verídico
            'hasRecentVolume': has_recent_volume,
            'rankDates': rank_dates,
            'history': monthly_data
        }

    if ext in ('.csv', '.txt'):
        f.close()  # el archivo del mes no debe quedar bloqueado en Windows
    PARSE_STATS['dp'] = {'rows': d_rows, 'skipped': d_skip, 'duplicates': d_dup, 'loaded': len(affiliates_history)}
    return months, affiliates_history


def compute_network_analytics(dp_history, months_list):
    """
    Series mensuales de TODA la red de Distributor Performance (no solo los afiliados en seguimiento),
    para que el dashboard no tenga sesgo de supervivencia.
    months_list viene del más reciente al más antiguo; las series salen cronológicas.
    Activo = VP >= 100. Avance = nuevo rango máximo de carrera (Constructor o superior): fechas oficiales para
    Diamante+, y primer pago de Constructor/Constructor Élite para quienes nunca habían superado ese rango.
    """
    n = len(months_list)
    if n == 0 or not dp_history:
        return None
    order_of = {k: v['order'] for k, v in RANK_BY_ID.items()}
    chrono_idx = list(range(n - 1, -1, -1))          # índice en history: del más antiguo al más reciente
    labels = [months_list[i] for i in chrono_idx]
    active = [0] * n
    vp_total = [0.0] * n
    advances = [0] * n
    new_active = [0] * n
    new_react = [0] * n         # de los nuevos activos: ya habían sido activos antes dentro de la ventana
    lost_active = [0] * n
    retained = [0] * n
    rank_latest = {}
    dept = {}
    for rec in dp_history.values():
        hist = rec.get('history') or []
        if len(hist) < n:
            continue
        prev_active = None
        ever_active = False
        peak = 0
        high_order = order_of.get(rec.get('highestRank'), 0)
        dates = rec.get('rankDates') or {}
        dated_high = high_order >= 4          # llegó a Diamante o más: sus avances salen de las fechas oficiales
        month_pos = {lab: p for p, lab in enumerate(labels)}
        if dates:
            adv_pos = set()
            for rid, mk in dates.items():
                p_ = month_pos.get(mk)
                if p_ is not None and order_of.get(rid, 0) >= 4:
                    adv_pos.add(p_)
            for p_ in adv_pos:
                advances[p_] += 1
        for pos, hi in enumerate(chrono_idx):
            h = hist[hi]
            vp = h.get('vp', 0.0) or 0.0
            is_act = vp >= 100.0
            if is_act:
                active[pos] += 1
            if vp > 0:
                vp_total[pos] += vp
            po = order_of.get(h.get('paidRank'), 0)
            # Avance REAL = nuevo rango máximo de carrera, no una recalificación:
            #  - Diamante en adelante: se usa la fecha oficial "When Rank Achieved" del Performance.
            #  - Constructor / Constructor Élite (sin fecha oficial): rango pagado que supera todo lo pagado antes
            #    en la ventana Y el HighRank del afiliado no es mayor al que acaba de pagar (si nunca ha
            #    superado ese rango, es primera vez). Los primeros 3 meses de la ventana solo sirven de base.
            if pos >= 3 and po >= 2 and po > peak and po <= high_order and po <= 3 and not dated_high:
                advances[pos] += 1
            if po > peak:
                peak = po
            if pos < 3:
                peak = max(peak, po)
            if prev_active is not None:
                if is_act and prev_active:
                    retained[pos] += 1
                elif is_act and not prev_active:
                    new_active[pos] += 1
                    if ever_active:
                        new_react[pos] += 1
                elif prev_active and not is_act:
                    lost_active[pos] += 1
            if is_act:
                ever_active = True
            prev_active = is_act
        last = hist[0]
        if (last.get('vp', 0.0) or 0.0) >= 100.0:
            rk = last.get('paidRank') or 'affiliate'
            rank_latest[rk] = rank_latest.get(rk, 0) + 1
            d = (rec.get('department') or 'N/D').strip() or 'N/D'
            e = dept.setdefault(d, {'active': 0, 'vp': 0.0})
            e['active'] += 1
            e['vp'] += last.get('vp', 0.0) or 0.0
    retention = []
    for pos in range(n):
        base = (active[pos - 1] if pos > 0 else 0)
        retention.append(round(100.0 * retained[pos] / base, 1) if base else None)
    top_dept = sorted(dept.items(), key=lambda kv: -kv[1]['active'])[:10]
    dept_all = {}
    unmapped = 0
    for rec in dp_history.values():
        last = (rec.get('history') or [{}])[0]
        code = dept_code(rec.get('department'))
        if code is None:
            if (last.get('vp', 0.0) or 0.0) >= 100.0:
                unmapped += 1
            continue
        e = dept_all.setdefault(code, {'registered': 0, 'active': 0, 'vp': 0.0})
        e['registered'] += 1
        if (last.get('vp', 0.0) or 0.0) >= 100.0:
            e['active'] += 1
            e['vp'] += last.get('vp', 0.0) or 0.0
    return {
        'months': labels,
        'active': active,
        'vpTotal': [round(v) for v in vp_total],
        'advances': advances,
        'newActive': new_active,
        'newActiveReactivated': new_react,
        'newActiveFresh': [a - b for a, b in zip(new_active, new_react)],
        'lostActive': lost_active,
        'retention': retention,
        'rankLatest': rank_latest,
        'departmentsAll': [{'code': c, 'name': dept_name(c), 'registered': v['registered'], 'active': v['active'],
                            'avgVP': round(v['vp'] / v['active']) if v['active'] else 0} for c, v in sorted(dept_all.items())],
        'departmentsUnmappedActive': unmapped,
        'departments': [{'name': k, 'active': v['active'], 'avgVP': round(v['vp'] / v['active']) if v['active'] else 0}
                        for k, v in top_dept],
        'totalNetwork': len(dp_history),
    }


import unicodedata as _ud

DEPT_DANE = {
    '05': 'Antioquia', '08': 'Atlántico', '11': 'Bogotá D.C.', '13': 'Bolívar', '15': 'Boyacá', '17': 'Caldas',
    '18': 'Caquetá', '19': 'Cauca', '20': 'Cesar', '23': 'Córdoba', '25': 'Cundinamarca', '27': 'Chocó',
    '41': 'Huila', '44': 'La Guajira', '47': 'Magdalena', '50': 'Meta', '52': 'Nariño', '54': 'Norte de Santander',
    '63': 'Quindío', '66': 'Risaralda', '68': 'Santander', '70': 'Sucre', '73': 'Tolima', '76': 'Valle del Cauca',
    '81': 'Arauca', '85': 'Casanare', '86': 'Putumayo', '88': 'San Andrés y Providencia', '91': 'Amazonas',
    '94': 'Guainía', '95': 'Guaviare', '97': 'Vaupés', '99': 'Vichada',
}
# Abreviaturas que usa el Target Report (BillState) para los departamentos
DEPT_ABBR = {
    'ANT': '05', 'ATL': '08', 'BOG': '11', 'BOL': '13', 'BOY': '15', 'CAL': '17', 'CAQ': '18', 'CAU': '19', 'CES': '20',
    'COR': '23', 'CUN': '25', 'CHO': '27', 'HUI': '41', 'LAG': '44', 'MAG': '47', 'MET': '50', 'NAR': '52', 'NSA': '54',
    'QUI': '63', 'RIS': '66', 'SAN': '68', 'SUC': '70', 'TOL': '73', 'VAC': '76', 'ARA': '81', 'CAS': '85', 'PUT': '86',
    'SAP': '88', 'AMA': '91', 'GUA': '94', 'GUV': '95', 'VAU': '97', 'VIC': '99',
}


def _dept_key(txt):
    t = _ud.normalize('NFKD', str(txt or '')).encode('ascii', 'ignore').decode('ascii').upper()
    return ''.join(ch for ch in t if ch.isalnum())


_DEPT_BY_NAME = {_dept_key(v): k for k, v in DEPT_DANE.items()}
_DEPT_BY_NAME.update({'BOGOTA': '11', 'BOGOTADC': '11', 'SANANDRES': '88', 'ARCHIPIELAGODESANANDRESPROVIDENCIAYSANTACATALINA': '88',
                      'SANANDRESPROVIDENCIAYSANTACATALINA': '88', 'GUAINIA': '94'})


def dept_name(code):
    if countries.current() == countries.LEGACY:
        return DEPT_DANE.get(code, code)
    return countries.dept_name(code)


def dept_code(name):
    """Código del departamento/estado a partir del nombre (o abreviatura) del Target. None si no se reconoce.
    Colombia usa códigos DANE; los demás países, los códigos de su mapa (data/geo)."""
    if countries.current() != countries.LEGACY:
        return countries.dept_code(name)
    k = _dept_key(name)
    if not k:
        return None
    if k in _DEPT_BY_NAME:
        return _DEPT_BY_NAME[k]
    return DEPT_ABBR.get(k)


def compute_current_month(target_affiliates, dp_history, months_list, month_key):
    """
    Mes en curso: sale SOLO del Target Report (el Performance únicamente trae meses cerrados).
    El Target no lista toda la red (solo "quién está cerca"), así que se compara contra los mismos
    afiliados en el último mes cerrado para que la comparación sea justa.
    """
    reg = [a for a in target_affiliates if a.get('rankId') != 'preferred_customer']
    in_dp = [a for a in reg if dp_history.get(a['id']) and dp_history[a['id']].get('history')]
    last_vp = lambda a: (dp_history[a['id']]['history'][0].get('vp') or 0.0)
    active_now = [a for a in reg if (a.get('vp') or 0) >= 100]
    active_prev_same = [a for a in in_dp if last_vp(a) >= 100]
    kept = [a for a in active_prev_same if (a.get('vp') or 0) >= 100]
    new_act = [a for a in in_dp if last_vp(a) < 100 and (a.get('vp') or 0) >= 100]
    adv = [a for a in in_dp if a.get('advancedThisMonth')]
    net_active_prev = 0
    for rec in dp_history.values():
        h = rec.get('history') or []
        if h and (h[0].get('vp') or 0) >= 100:
            net_active_prev += 1
    return {
        'month': month_key,
        'lastClosedMonth': months_list[0] if months_list else None,
        'source': 'target',
        'inReport': len(target_affiliates),
        'activeNow': len(active_now),
        'sameGroupActiveLastClosed': len(active_prev_same),
        'sameGroupKept': len(kept),
        'sameGroupNewlyActive': len(new_act),
        'avgVPNow': round(sum(a.get('vp') or 0 for a in active_now) / len(active_now)) if active_now else 0,
        'advancedThisMonth': [{'id': a['id'], 'name': a['name'], 'from': a.get('highestRank'),
                               'to': a.get('qualifyingRankId'), 'ranksJumped': a.get('ranksJumpedThisMonth', 1)}
                              for a in adv],
        'networkActiveLastClosed': net_active_prev,
        'coveragePct': round(100.0 * len(active_now) / net_active_prev, 1) if net_active_prev else None,
    }


def assign_current_rank(aff, dp_high):
    """
    REGLA: el rango actual de un afiliado es su HighRank del Distributor Performance (el más alto que ha obtenido).
    Se guarda en rankId/highestRank. El rango con el que califica hoy (Target Report en tiempo real, o el último
    pagado si no está en el Target) queda en qualifyingRankId y solo sirve para saber si debe recalificar.
    Si el Performance no trae HighRank (vacío/'affiliate'), se toma el mayor entre el HighRank del Target y su rango de hoy.
    """
    qual = aff.get('qualifyingRankId') or aff.get('rankId') or 'affiliate'
    aff['qualifyingRankId'] = qual
    if dp_high and dp_high != 'affiliate':
        high = dp_high
    else:
        cands = [aff.get('highestRank'), qual]
        high = max((r for r in cands if r), key=lambda r: RANK_BY_ID.get(r, RANK_SPECS[0])['order'], default=qual)
        if RANK_BY_ID.get(high, RANK_SPECS[0])['order'] == 0:
            high = qual if qual in ('preferred_customer', 'affiliate') else (high or qual)
    aff['highestRank'] = high
    aff['rankId'] = high
    return high


def paper_rank_order(aff):
    """Mayor rango cuyos requisitos de papel cumple el afiliado con los datos del Target Report."""
    vp = aff.get('vp', 0.0)
    tot, front = aff.get('enrolled', 0), aff.get('frontlineEnrolled', 0)
    best = 0
    for spec in RANK_SPECS:
        if spec['order'] == 0:
            continue
        if spec['order'] > 1 and vp < spec['req_lp']:
            continue
        if tot < spec['req_total_enrolled'] or front < spec['req_frontline_enrolled']:
            continue
        if aff.get('lp3', 0.0) < spec['req_lvl3_glp'] or aff.get('ov', 0.0) < spec['req_org_lp']:
            continue
        if spec['req_legs_count']:
            legs = min(count_legs_for_rank(aff.get('legsByRank', {}), spec['req_legs_rank']), front)
            if legs < spec['req_legs_count']:
                continue
        best = spec['order']
    return best


def rank_consistency(target_affiliates):
    """Validación del motor: ¿el rango que calculamos en papel coincide con el rango real del reporte?"""
    ev = match = ahead = behind = 0
    for a in target_affiliates:
        qid = a.get('qualifyingRankId') or a.get('rankId')
        if qid in ('preferred_customer', 'affiliate'):
            continue
        real = RANK_BY_ID.get(qid, RANK_SPECS[0])['order']
        calc = paper_rank_order(a)
        ev += 1
        if calc == real:
            match += 1
        elif calc > real:
            ahead += 1
        else:
            behind += 1
    return {'evaluated': ev, 'matches': match, 'paperAhead': ahead, 'paperBehind': behind,
            'matchRate': round(100.0 * match / ev, 1) if ev else None}


def attach_forecast(aff, eval_res, hist_chrono, structural_known, cfg, curve):
    """Calcula el pronóstico calibrado (incluyendo objetivos multi-rango) y deriva score/estado a partir de él."""
    aff['predictionScore'] = eval_res['progress']
    aff['isPotentialAdvancement'] = eval_res['isPotential']
    aff['targetRank'] = eval_res['targetRank']
    aff['targetRankId'] = eval_res['targetRankId']
    aff['ranksAhead'] = eval_res.get('ranksAhead', 1)
    aff['status'] = eval_res['status']
    aff['forecast'] = None
    aff['multiRankTargets'] = eval_res.get('multiRankTargets') or []

    target_id = eval_res.get('targetRankId')
    if not target_id:
        return
    high_order = RANK_BY_ID.get(aff.get('highestRank'), RANK_SPECS[0])['order']
    if aff.get('rankId') == 'preferred_customer' and high_order == 0 and not cfg.get('includePreferredCustomers'):
        aff['forecast'] = {'eligible': False, 'reason': 'Cliente Preferente: sin plan de carrera'}
        aff['isPotentialAdvancement'] = False
        aff['status'] = 'preferred_customer'
        aff['predictionScore'] = 0
        aff['multiRankTargets'] = []
        return

    target_spec = RANK_BY_ID[target_id]
    requal = None
    if eval_res['status'] == 'below_highrank':
        requal = RANK_BY_ID.get(aff.get('highestRank'))
    front_cap = aff.get('frontlineEnrolled', 0)
    real_order = RANK_BY_ID.get(aff.get('qualifyingRankId') or aff.get('rankId'), RANK_SPECS[0])['order']
    base_peak = max(real_order, high_order) if high_order == 0 else high_order
    aff['hiddenGap'] = bool(eval_res.get('hiddenGap')) or bool(
        aff.get('inTargetReport') and paper_rank_order(aff) > real_order)
    legs_fn = lambda lb, rk: min(count_legs_for_rank(lb, rk), front_cap)
    fc = predictor.forecast_affiliate(aff, target_spec, legs_fn, cfg, curve,
                                      structural_known, hist_chrono, requal, current_peak_order=base_peak)
    fc['eligible'] = True
    fc['requiresRequalify'] = requal is not None
    p3 = fc['probability']['3']
    # Payload liviano: detalle de requisitos solo si hay señal o datos completos
    if not structural_known and p3 < 5:
        fc['requirements'] = []
    aff['forecast'] = fc
    aff['predictionScore'] = round(p3)

    # Enriquecer la escalera multi-rango con probabilidades calibradas por cada rango alcanzable
    if structural_known and aff['multiRankTargets']:
        enriched = []
        prev_probs = None
        orig_hidden = aff.get('hiddenGap')
        for mt in sorted(aff['multiRankTargets'], key=lambda m: m['order']):
            m_spec = RANK_BY_ID[mt['rankId']]
            if mt['rankId'] == target_id:
                m_fc = fc
            else:
                # hiddenGap aplica solo si cumple en papel este rango específico pero no califica en tiempo real
                aff['hiddenGap'] = bool(mt.get('hiddenGap'))
                m_fc = predictor.forecast_affiliate(aff, m_spec, legs_fn, cfg, curve,
                                                  True, hist_chrono, requal, current_peak_order=base_peak)
            probs = dict(m_fc['probability'])
            if prev_probs is not None:
                for hk in ('0', '1', '2', '3', '6'):
                    probs[hk] = min(probs.get(hk, 0), prev_probs.get(hk, 0))
            prev_probs = probs
            if mt['rankId'] == target_id:
                fc['probability'] = dict(probs)
                p3 = probs.get('3', p3)
                aff['predictionScore'] = round(p3)
            enriched.append({
                **mt,
                'probability': probs,
                'etaMonths': m_fc['etaMonths'],
                'etaLabel': m_fc['etaLabel'],
                'complexity': m_fc['complexity'],
                'complexityLabel': m_fc['complexityLabel'],
                'bottleneck': m_fc['bottleneck'],
                'requirements': m_fc['requirements'],
            })
        aff['hiddenGap'] = orig_hidden
        aff['multiRankTargets'] = enriched
        eval_res['multiRankTargets'] = enriched

    # Camino de rangos: probabilidad/ETA/complejidad por cada uno de los próximos rangos (compacto)
    if structural_known and aff.get('inTargetReport') and (p3 >= 2 or eval_res.get('isReady') or len(aff['multiRankTargets']) >= 2):
        ladder = []
        prev = None
        orig_hidden = aff.get('hiddenGap')
        first_order = min(target_spec['order'], base_peak + 1)
        for spec in RANK_SPECS:
            if spec['order'] < first_order or spec['order'] > first_order + 2:
                continue
            if spec['order'] > base_peak or spec['id'] == target_id:
                if spec['id'] == target_id:
                    l_fc = fc
                else:
                    aff['hiddenGap'] = bool(aff.get('inTargetReport') and paper_rank_order(aff) >= spec['order']
                                            and real_order < spec['order'])
                    l_fc = predictor.forecast_affiliate(aff, spec, legs_fn, cfg, curve, True, hist_chrono,
                                                        requal, current_peak_order=base_peak)
                pr = dict(l_fc['probability'])
                if prev is not None:
                    for hk in pr:
                        pr[hk] = min(pr[hk], prev.get(hk, pr[hk]))
                prev = pr
                ladder.append({
                    'rankId': spec['id'],
                    'order': spec['order'],
                    'probability': {k: pr.get(k, 0) for k in ('1', '3', '6')},
                    'etaMonths': l_fc['etaMonths'],
                    'etaLabel': l_fc['etaLabel'],
                    'complexity': l_fc['complexity'],
                    'complexityLabel': l_fc['complexityLabel'],
                    'bottleneck': l_fc['bottleneck'],
                })
        aff['hiddenGap'] = orig_hidden
        if len(ladder) >= 2:
            fc['ladder'] = ladder

    if eval_res['status'] != 'below_highrank':
        if eval_res['isReady']:
            aff['status'] = 'promoted'
            aff['isPotentialAdvancement'] = True
        elif p3 >= 50:
            aff['status'] = 'onTrack'
            aff['isPotentialAdvancement'] = True
        elif p3 >= 20:
            aff['status'] = 'atRisk'
            aff['isPotentialAdvancement'] = True
        else:
            aff['status'] = 'maintaining'
            aff['isPotentialAdvancement'] = False
        eval_res['isPotential'] = aff['isPotentialAdvancement']
        eval_res['status'] = aff['status']
        eval_res['isClose'] = p3 >= 50 and not eval_res['isReady']


def _dp_cache_file():
    return countries.dp_cache_file(countries.current())


def _dp_cache_meta_file():
    return _dp_cache_file() + '.meta.json'


def _dp_signature(dist_perf_path):
    """Huella estable del Distributor Performance (nombre + tamaño + sha256 cabecera)."""
    st = os.stat(dist_perf_path)
    with open(dist_perf_path, 'rb') as f:
        head = f.read(65536)
    h = hashlib.sha256(head).hexdigest()[:16]
    name = os.path.basename(dist_perf_path)
    return {'name': name, 'size': st.st_size, 'headSha': h, 'key': f'{name}:{st.st_size}:{h}'}


def get_dp_cache_info(country=None):
    """Devuelve metadatos ligeros del caché DP disponible sin descomprimir varios MB."""
    cc = country or countries.current()
    gz_path = countries.dp_cache_file(cc)
    meta_path = gz_path + '.meta.json'
    try:
        if os.path.exists(meta_path) and os.path.exists(gz_path):
            with open(meta_path, 'r', encoding='utf-8') as f:
                m = json.load(f)
            if isinstance(m, dict) and m.get('dpKey'):
                return {**m, 'exists': True}
    except (OSError, ValueError):
        pass
    if os.path.exists(gz_path):
        try:
            with gzip.open(gz_path, 'rb') as gz:
                d = json.loads(gz.read().decode('utf-8'))
            m = {
                'exists': True,
                'dpKey': (d.get('signature') or {}).get('key'),
                'dpFile': (d.get('signature') or {}).get('name'),
                'months': len(d.get('monthsList') or []),
                'lastClosedMonth': (d.get('monthsList') or [None])[0],
                'affiliates': len(d.get('dpHistory') or {}),
                'generatedAt': d.get('generatedAt'),
            }
            with open(meta_path, 'w', encoding='utf-8') as f:
                json.dump(m, f, ensure_ascii=False, separators=(',', ':'))
            return m
        except Exception:
            pass
    return {'exists': False}


def _load_dp_cache():
    path = _dp_cache_file()
    if not os.path.exists(path):
        return None
    try:
        with gzip.open(path, 'rb') as gz:
            data = json.loads(gz.read().decode('utf-8'))
        if isinstance(data, dict) and 'dpHistory' in data and 'monthsList' in data and 'network' in data:
            return data
    except Exception:
        return None
    return None


def _save_dp_cache(sig, months_list, dp_history, base_network, dp_stats):
    path = _dp_cache_file()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    generated_at = datetime.now().isoformat(timespec='seconds')
    payload = {
        'version': 1,
        'generatedAt': generated_at,
        'signature': sig,
        'monthsList': months_list,
        'dpHistory': dp_history,
        'network': base_network,
        'dpStats': dp_stats or {},
    }
    raw = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    gz_bytes = gzip.compress(raw, compresslevel=1)
    with open(path, 'wb') as f:
        f.write(gz_bytes)
    meta = {
        'exists': True,
        'dpKey': sig.get('key'),
        'dpFile': sig.get('name'),
        'months': len(months_list),
        'lastClosedMonth': months_list[0] if months_list else None,
        'affiliates': len(dp_history),
        'generatedAt': generated_at,
    }
    try:
        with open(_dp_cache_meta_file(), 'w', encoding='utf-8') as f:
            json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
    except OSError:
        pass
    return meta, gz_bytes


MODEL_CACHE_PATH = os.path.join(BASE_DIR, 'config', 'trained_models.json')


def _load_trained_models(country_code):
    """Carga calibración pre-entrenada para inferencia ultrarrápida (Vercel / modo cache)."""
    try:
        with open(MODEL_CACHE_PATH, 'r', encoding='utf-8') as f:
            data = json.load(f)
    except (OSError, ValueError):
        return None
    by_country = data.get('countries') if isinstance(data, dict) else None
    if isinstance(by_country, dict):
        if country_code in by_country:
            return by_country[country_code]
        if os.environ.get('VERCEL') == '1':
            return by_country.get(countries.LEGACY) or next(iter(by_country.values()), None)
        return None
    return data if isinstance(data, dict) and 'calib_curve' in data else None


def _save_trained_models(country_code, calib_curve, rank_stats, churn_res, bt, dp_count=0, dp_key=None):
    """Guarda o actualiza los pesos entrenados por país en config/trained_models.json (solo datos reales)."""
    if dp_count < 500 or not (calib_curve or (churn_res and churn_res.get('model'))):
        return
    try:
        existing = {}
        if os.path.exists(MODEL_CACHE_PATH):
            with open(MODEL_CACHE_PATH, 'r', encoding='utf-8') as f:
                existing = json.load(f) or {}
        by_country = existing.get('countries') if isinstance(existing.get('countries'), dict) else {}
        by_country[country_code] = {
            'trainedAt': datetime.now().isoformat(timespec='seconds'),
            'dpKey': dp_key,
            'calib_curve': calib_curve,
            'rank_stats': rank_stats,
            'churn_res': churn_res,
            'bt_metrics': bt.get('metrics'),
        }
        os.makedirs(os.path.dirname(MODEL_CACHE_PATH), exist_ok=True)
        with open(MODEL_CACHE_PATH, 'w', encoding='utf-8') as f:
            json.dump({'version': 1, 'countries': by_country}, f, ensure_ascii=False, separators=(',', ':'))
    except OSError:
        pass


def run_integration(target_path, dist_perf_path=None, progress=None):
    """
    Combina Target Report + Distributor Performance aplicando las reglas oficiales de calificación:
    - Filtra los afiliados para mantener la base ágil y con foco en quienes realmente están cumpliendo.
    - Aplica la regla HighRank: el avance solo aplica si la meta es SUPERIOR al rango más alto alcanzado.
    - Reutiliza caché de Distributor Performance cuando el archivo no cambia o en sincronizaciones Target-only.
    """
    t0 = time.time()
    print(f"🚀 Iniciando integración 4Life Intelligence...")

    # 1. Target Report
    _p = (lambda stage, pct: progress(stage, pct)) if progress else (lambda stage, pct: None)
    _p("Leyendo Target Report", 5)
    print(f"  📥 Leyendo Target Report: {os.path.basename(target_path)}...")
    month_key, target_affiliates = process_target_report(target_path)
    print(f"     ✅ {len(target_affiliates)} afiliados en Target Report para {month_key}")

    # 2. Distributor Performance (o caché precalculado para sincronización rápida Target-only)
    reused_dp = False
    dp_meta = {}
    base_network = None
    dp_sig = _dp_signature(dist_perf_path) if dist_perf_path else None
    cached_dp = _load_dp_cache()
    if dist_perf_path is None:
        if not cached_dp:
            raise ValueError('No hay Distributor Performance cargado ni en caché para este país.')
        reused_dp = True
    elif cached_dp and dp_sig and (cached_dp.get('signature') or {}).get('key') == dp_sig['key']:
        reused_dp = True

    if reused_dp:
        _p("Reutilizando caché de Distributor Performance", 22)
        dp_sig = cached_dp.get('signature') or {}
        months_list = cached_dp['monthsList']
        dp_history = cached_dp['dpHistory']
        base_network = dict(cached_dp['network'])
        PARSE_STATS['dp'] = dict(cached_dp.get('dpStats') or {})
        dp_meta = {'dpFile': dp_sig.get('name'), 'dpKey': dp_sig.get('key'), 'months': len(months_list)}
        print(f"  ⚡ Caché DP reutilizado ({dp_meta.get('dpFile')}): {len(dp_history)} afiliados, {len(months_list)} meses")
    else:
        _p("Leyendo Distributor Performance (56 mil filas)", 14)
        print(f"  📥 Leyendo Distributor Performance: {os.path.basename(dist_perf_path)}...")
        months_list, dp_history = process_distributor_performance(dist_perf_path)
        print(f"     ✅ {len(dp_history)} afiliados con {len(months_list)} meses de historial")
        _p("Calculando analítica histórica de red", 26)
        base_network = compute_network_analytics(dp_history, months_list)
        dp_meta, _ = _save_dp_cache(dp_sig, months_list, dp_history, base_network, PARSE_STATS.get('dp'))

    # 2b. Calibración del modelo (usa caché congelada en Vercel o si el DP no cambió)
    _p("Calibrando probabilidades con el historial", 32)
    fc_cfg = predictor.load_config()
    country_code = countries.current()
    force_cached = (os.environ.get('VERCEL') == '1' or os.environ.get('FOURLIFE_USE_CACHED_MODELS') == '1')
    candidate_models = _load_trained_models(country_code)
    use_model_cache = bool(
        candidate_models and (
            force_cached
            or (reused_dp and candidate_models.get('dpKey') == dp_sig.get('key'))
        )
    )
    cached_models = candidate_models if use_model_cache else None

    if cached_models:
        print(f"  ⚡ Cargando modelos pre-entrenados ({country_code}) desde trained_models.json...")
        calib_curve = cached_models.get('calib_curve') or {}
        rank_stats = cached_models.get('rank_stats') or {}
        churn_res_cached = cached_models.get('churn_res')
        bt = {'metrics': cached_models.get('bt_metrics') or {'note': 'cached'}}
    else:
        print(f"  📐 Calibrando probabilidades con backtest de {len(months_list)} meses...")
        bt = predictor.run_backtest(dp_history, RANK_BY_ID, RANK_BY_ORDER)
        calib_curve = bt.get('models', {})
        rank_stats = predictor.empirical_rank_stats(dp_history, RANK_SPECS, RANK_BY_ID)
        churn_res_cached = None
        val = (bt.get('metrics', {}).get('horizons', {}).get('3') or {}).get('validation') or {}
        print(f"     ✅ Muestras: {bt.get('metrics', {}).get('samples')} | AUC validación h=3: {val.get('auc')} (baseline LP3 {val.get('aucBaselineLP3')}) | Brier: {val.get('brier')} (ingenuo {val.get('brierNaive')})")

    # 3. Merge y Evaluación de Calificación
    _p("Evaluando requisitos de cada afiliado", 52)
    print(f"  🧠 Evaluando requisitos de calificación oficial y filtrando red activa...")
    final_affiliates = []
    target_ids = set()

    for aff in target_affiliates:
        aid = aff['id']
        target_ids.add(aid)
        hist_rec = dp_history.get(aid)

        assign_current_rank(aff, hist_rec.get('highestRank') if hist_rec else None)
        aff['dataSource'] = 'target'
        aff['dataMonth'] = month_key
        _dp_high = RANK_BY_ID.get((hist_rec or {}).get('highestRank'), RANK_SPECS[0])['order']
        _live = RANK_BY_ID.get(aff.get('qualifyingRankId'), RANK_SPECS[0])['order']
        # Avance NUEVO del mes en curso: el rango en tiempo real (Target) supera el HighRank del Performance
        aff['advancedThisMonth'] = bool(hist_rec and _dp_high >= 1 and _live > _dp_high)
        aff['ranksJumpedThisMonth'] = (_live - _dp_high) if aff['advancedThisMonth'] else 0
        if hist_rec:
            aff['sponsorId'] = hist_rec.get('sponsorId')
            aff['enrollerId'] = hist_rec.get('enrollerId')
            aff['leaderId'] = hist_rec.get('enrollerId')  # Matriculador oficial verídico
            aff['enrollerName'] = hist_rec.get('enrollerName', '')
            aff['leaderName']   = hist_rec.get('enrollerName', '')  # Matriculador = Enroller
            if not aff.get('department') and hist_rec.get('department'):
                aff['department'] = hist_rec['department']
            aff['history'] = hist_rec.get('history', [])[:12]
            full_hist = hist_rec.get('history', [])
        else:
            aff['history'] = []
            full_hist = []

        aff['inTargetReport'] = True
        # ¿Los volúmenes del Target son idénticos a los del último mes cerrado? Entonces el backoffice aún no
        # empezó el conteo del mes nuevo y esos números NO son volumen del mes en curso.
        _h0 = full_hist[0] if full_hist else None
        aff['volumeMirrorsClosed'] = bool(
            _h0 and ((_h0.get('vp') or 0) > 0 or (_h0.get('lp3') or 0) > 0 or (_h0.get('ov') or 0) > 0)
            and aff.get('vp') == _h0.get('vp') and aff.get('lp3') == _h0.get('lp3') and aff.get('ov') == _h0.get('ov'))

        # Clientes Preferentes sin rango de carrera: incluirlos con fast-path para preservar el 100% de la red sin inflar cálculos
        _high_order = RANK_BY_ID.get(aff.get('highestRank'), RANK_SPECS[0])['order']
        if aff.get('rankId') == 'preferred_customer' and _high_order == 0 and not fc_cfg.get('includePreferredCustomers'):
            aff['advancementEval'] = {'eligible': False, 'reason': 'Cliente Preferente sin rango de carrera',
                                      'nextRankId': None, 'isReady': False, 'isClose': False, 'compliancePct': 0}
            aff['forecast'] = {'eligible': False, 'reason': 'Cliente Preferente'}
            aff['predictionScore'] = 0
            aff['isPotentialAdvancement'] = False
            aff['status'] = 'not_applicable'
            final_affiliates.append(aff)
            continue

        # Evaluar avance con regla HighRank + pronóstico calibrado
        eval_res = evaluate_affiliate_advancement(aff)
        aff['advancementEval'] = eval_res
        attach_forecast(aff, eval_res, list(reversed(full_hist)), True, fc_cfg, calib_curve)

        final_affiliates.append(aff)

    consistency = rank_consistency(target_affiliates)
    network = dict(base_network)
    network['current'] = compute_current_month(target_affiliates, dp_history, months_list, month_key)
    _cmp = [a for a in target_affiliates if a.get('volumeMirrorsClosed') is not None and a.get('history')
            and any((m.get('vp') or 0) > 0 or (m.get('lp3') or 0) > 0 or (m.get('ov') or 0) > 0 for m in a['history'][:1])]
    _mir = sum(1 for a in _cmp if a.get('volumeMirrorsClosed'))
    network['current']['volumeMirror'] = {
        'comparable': len(_cmp), 'identical': _mir,
        'pct': round(100.0 * _mir / len(_cmp), 1) if _cmp else 0.0,
        'likelyNotStarted': bool(_cmp) and _mir / len(_cmp) >= 0.9,
    }
    if network['current']['volumeMirror']['likelyNotStarted']:
        print(f"  ⚠️ El Target trae los MISMOS volúmenes que {months_list[0]} cerrado en {_mir}/{len(_cmp)} afiliados: "
              f"el mes en curso aún no tiene volumen propio en el reporte.")
    print(f"     ✅ Contraste con rango en tiempo real: {consistency['matches']}/{consistency['evaluated']} coinciden; "
          f"{consistency['paperAhead']} cumplen en papel sin que el reporte los suba")

    # 4. Incluir de Performance SOLO quienes están cumpliendo activamente:
    # - Cumplen el requisito básico de calificación mensual: VP >= 100
    # - O son Líderes de rango (Diamante+) con volumen activo
    # - O son patrocinadores directos de los activos (para preservar la red)
    needed_sponsors = set(a.get('sponsorId') for a in final_affiliates if a.get('sponsorId'))

    leadership_ranks = {
        'builder_elite', 'diamond', 'diamond_elite', 'presidential',
        'presidential_elite', 'bronze', 'bronze_elite', 'silver',
        'silver_elite', 'gold', 'gold_elite', 'platinum', 'platinum_elite'
    }

    added_from_hist = 0
    inc = {'active': 0, 'sponsor': 0, 'leader': 0}
    exc = {'withHistory': 0, 'noVolume': 0}

    for aid, hist_rec in dp_history.items():
        if aid in target_ids:
            continue
        
        hist_list = hist_rec.get('history', [])
        first_m = hist_list[0] if hist_list else {}
        latest_vp = first_m.get('vp', 0.0)
        high_rk = hist_rec.get('highestRank', 'affiliate')

        # Criterio estricto de cumplimiento:
        # 1. Cumple el requisito de VP >= 100 LP en el mes
        # 2. Es patrocinador necesario de un afiliado activo
        # 3. Es un líder de rango (Diamante+) con actividad reciente
        is_strictly_complying = (
            latest_vp >= 100.0 or
            aid in needed_sponsors or
            (high_rk in leadership_ranks and hist_rec.get('hasRecentVolume'))
        )

        if not is_strictly_complying:
            if any((m.get('vp') or 0) > 0 or (m.get('lp3') or 0) > 0 or (m.get('ov') or 0) > 0 for m in hist_list):
                exc['withHistory'] += 1
            else:
                exc['noVolume'] += 1
        else:
            if latest_vp >= 100.0:
                inc['active'] += 1
            elif aid in needed_sponsors:
                inc['sponsor'] += 1
            else:
                inc['leader'] += 1

        aff_obj = {
            'id': aid,
            'name': hist_rec['name'],
            'department': hist_rec['department'],
            'country': _country_name(),
            'phone': '',
            'rankId': hist_rec['highestRank'],
            'qualifyingRankId': first_m.get('paidRank') or hist_rec['highestRank'],
            'lastPaidRank': first_m.get('paidRank') or hist_rec['highestRank'],
            'highestRank': hist_rec['highestRank'],
            'vp': latest_vp,
            'lp3': first_m.get('lp3', 0.0),
            'ov': first_m.get('ov', 0.0),
            'enrolled': 0,
            'frontlineEnrolled': 0,
            'qualifiedLegs': 0,
            'legsByRank': {},
            'orgLevel': 0,
            'active': (latest_vp >= 100.0),
            'inTargetReport': False,
            'dataSource': 'performance',
            'dataMonth': months_list[0] if months_list else None,
            'sponsorId': hist_rec.get('sponsorId'),
            'enrollerId': hist_rec.get('enrollerId'),
            'leaderId': hist_rec.get('enrollerId'),  # Matriculador oficial verídico
            'enrollerName': hist_rec.get('enrollerName', ''),
            'leaderName': hist_rec.get('enrollerName', ''),  # Matriculador = Enroller
            'history': hist_list[:12]
        }
        assign_current_rank(aff_obj, hist_rec.get('highestRank'))
        if is_strictly_complying:
            full_hist_dp = hist_list
            eval_res = evaluate_affiliate_advancement(aff_obj)
            aff_obj['advancementEval'] = eval_res
            attach_forecast(aff_obj, eval_res, list(reversed(full_hist_dp[1:])), False, fc_cfg, calib_curve)
            # Sin Target no hay datos del mes en curso (inscritos, piernas, volumen actual): no se pronostica.
            if aff_obj.get('rankId') != 'preferred_customer':
                aff_obj['forecast'] = {'eligible': False, 'noCurrentData': True,
                                       'reason': 'Sin datos del mes en curso (no aparece en el Target Report)'}
                aff_obj['predictionScore'] = 0
                aff_obj['isPotentialAdvancement'] = False
                aff_obj['status'] = 'no_current_data'
        else:
            aff_obj['advancementEval'] = {'eligible': False, 'nextRankId': None, 'isReady': False, 'isClose': False, 'compliancePct': 0}
            aff_obj['forecast'] = {'eligible': False, 'noCurrentData': True,
                                   'reason': 'Sin datos del mes en curso (no aparece en el Target Report)'}
            aff_obj['predictionScore'] = 0
            aff_obj['isPotentialAdvancement'] = False
            aff_obj['status'] = 'inactive'

        final_affiliates.append(aff_obj)
        added_from_hist += 1

    # 5. Riesgo de caída (probabilidad de dejar de ser activo el mes siguiente)
    _p("Calculando riesgo de caída", 74)
    if churn_res_cached is not None:
        churn_res = churn_res_cached
        print("  ⚡ Aplicando modelo pre-entrenado de riesgo de caída...")
    else:
        print("  🛡️ Entrenando modelo de riesgo de caída...")
        churn_res = churn.run_churn_backtest(dp_history, RANK_BY_ID)
        _save_trained_models(country_code, calib_curve, rank_stats, churn_res, bt, len(dp_history), dp_key=(dp_sig or {}).get('key'))
    churn_model = churn_res.get('model')
    cm = churn_res.get('metrics') or {}
    print(f"     ✅ Riesgo de caída: AUC validación {cm.get('auc')} | Brier {cm.get('brier')} (ingenuo {cm.get('brierNaive')})")
    n_churn = 0
    for a in final_affiliates:
        if a.get('status') in ('inactive', 'not_applicable') or a.get('rankId') == 'preferred_customer':
            continue
        rec = dp_history.get(a['id'])
        if not rec:
            continue
        peak_order = RANK_BY_ID.get(a.get('highestRank'), RANK_SPECS[0])['order']
        c = churn.predict_churn(churn_model, rec, peak_order)
        if not c:
            continue
        if a.get('inTargetReport') and (a.get('vp') or 0) >= 100 and not a.get('volumeMirrorsClosed'):
            c['secured'] = True      # ya llegó a 100 VP este mes: riesgo resuelto
            c['level'] = 'asegurado'
        a['churn'] = c
        n_churn += 1
    print(f"     ✅ Riesgo calculado para {n_churn} afiliados activos")

    t1 = time.time()
    total_time = round(t1 - t0, 2)

    # --- Builder Bonus oficial en COP ---
    _p("Armando la red y guardando resultados", 86)
    print(f"  🎁 Calculando Builder Bonus (COP) para {len(final_affiliates)} afiliados...")
    from collections import defaultdict
    sponsor_map = defaultdict(list)
    for a in final_affiliates:
        sid = a.get('sponsorId') or a.get('enrollerId')
        if sid:
            sponsor_map[sid].append(a)
    for aff in final_affiliates:
        if aff.get('status') in ('inactive', 'not_applicable') or aff.get('rankId') == 'preferred_customer':
            aff['builderBonus'] = {'eligible': False, 'tier': 0, 'bonusCOP': 0}
        else:
            # El Builder Bonus (montos en COP) solo aplica a Colombia
            aff['builderBonus'] = (calculate_builder_bonus(aff, sponsor_map) if countries.current() == countries.LEGACY
                                   else {'eligible': False, 'tier': 0, 'bonusCOP': 0})

    tier1_count = sum(1 for a in final_affiliates if a.get('builderBonus', {}).get('tier') == 1)
    tier2_count = sum(1 for a in final_affiliates if a.get('builderBonus', {}).get('tier') == 2)
    tier3_count = sum(1 for a in final_affiliates if a.get('builderBonus', {}).get('tier') == 3)
    print(f"     ✅ Bono Yo y mis 3: {tier1_count} | Yo y mis 9: {tier2_count} | Yo y mis 27: {tier3_count}")

    # Conteo de potenciales reales
    potentials_count = sum(1 for a in final_affiliates if a.get('isPotentialAdvancement'))
    multi_jump_count = sum(1 for a in final_affiliates if (a.get('ranksAhead') or 1) >= 2 and (a.get('isPotentialAdvancement') or len(a.get('multiRankTargets') or []) >= 2))
    ready_count = sum(1 for a in final_affiliates if a.get('advancementEval', {}).get('isReady'))
    close_count = sum(1 for a in final_affiliates if a.get('advancementEval', {}).get('isClose') and not a.get('advancementEval', {}).get('isReady'))

    # Snapshot del pronóstico + precisión real contra snapshots anteriores
    live_acc = snapshots.evaluate_accuracy(month_key, final_affiliates, RANK_BY_ID)
    snapshots.save_snapshot(month_key, final_affiliates, RANK_BY_ID)
    if live_acc.get('available'):
        print(f"  🎯 Precisión REAL vs snapshots previos: n={live_acc['n']} AUC={live_acc['auc']} Brier={live_acc['brier']} (ingenuo {live_acc['brierNaive']})")
    else:
        print("  📸 Snapshot guardado (la precisión real aparecerá con el próximo mes)")

    payload = {
        'version': 6,
        'generatedAt': datetime.now().isoformat(),
        'executionTimeSeconds': total_time,
        'activeMonth': month_key,
        'monthsTracked': months_list,
        'forecastModel': {
            'version': 1,
            'backtest': bt.get('metrics'),
            'rankStats': rank_stats,
            'models': calib_curve,
            'liveAccuracy': live_acc,
            'consistency': consistency,
            'churn': churn_res.get('metrics'),
            'config': fc_cfg,
        },
        'network': network,
        'coverage': {
            'target': dict(PARSE_STATS.get('target') or {}, month=month_key,
                           preferredCustomers=sum(1 for a in target_affiliates if a.get('rankId') == 'preferred_customer')),
            'performance': dict(PARSE_STATS.get('dp') or {}, lastClosedMonth=months_list[0] if months_list else None,
                                months=len(months_list), cached=reused_dp),
            'inApp': {
                'total': len(final_affiliates),
                'fromTarget': sum(1 for a in final_affiliates if a.get('inTargetReport')),
                'activeLastClosed': inc['active'],
                'sponsors': inc['sponsor'],
                'leaders': inc['leader'],
            },
            'notListed': {
                'inactiveWithHistory': exc['withHistory'],
                'noVolume12m': exc['noVolume'],
            },
            'usedForAnalytics': len(dp_history),
        },
        'stats': {
            'targetAffiliates': len(target_affiliates),
            'distributorAffiliatesTotal': len(dp_history),
            'activeFilteredAffiliates': len(final_affiliates),
            'realAdvancementPotentials': potentials_count,
            'multiRankJumpPotentials': multi_jump_count,
            'readyToAdvance': ready_count,
            'closeToAdvance': close_count,
            'complyingVP100': sum(1 for a in final_affiliates if (a.get('vp') or 0) >= 100),
            'builderBonusTier1': tier1_count,
            'builderBonusTier2': tier2_count,
            'builderBonusTier3': tier3_count,
        },
        'affiliates': final_affiliates
    }

    payload['dpCacheInfo'] = {
        'dpFile': (dp_sig or {}).get('name'),
        'dpKey': (dp_sig or {}).get('key'),
        'cached': reused_dp,
        'months': len(months_list),
    }
    packed = pack_dataset(payload)
    out_file = _output_file()
    os.makedirs(os.path.dirname(out_file), exist_ok=True)
    raw_bytes = json.dumps(packed, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    gz_bytes = gzip.compress(raw_bytes, compresslevel=1)
    with open(out_file + '.gz', 'wb') as gz:
        gz.write(gz_bytes)
    if not (os.environ.get('VERCEL') and storage.enabled()):
        with open(out_file, 'wb') as f:
            f.write(raw_bytes)

    file_size_mb = len(raw_bytes) / (1024 * 1024)
    gz_size_mb = len(gz_bytes) / (1024 * 1024)
    payload['_jsonBytes'] = len(raw_bytes)
    print(f"✨ ¡COMPLETADO en {total_time} segundos!")
    print(f"   📊 Personas totales en red (Target ∪ Performance): {len(final_affiliates)}")
    print(f"   🎯 Potenciales reales de avance a rango superior: {potentials_count}")
    print(f"   🚀 Listos para avanzar: {ready_count} | Cerca: {close_count}")
    print(f"   📁 Archivo generado: {out_file}.gz ({file_size_mb:.2f} MB | gzip {gz_size_mb:.2f} MB)")
    return payload


def _compact_num(v):
    if not v:
        return 0
    f = float(v)
    i = int(f)
    return i if f == i else round(f, 2)


def pack_dataset(payload):
    """Empaqueta el payload completo en formato tabular compacto v7 (<4 MB .gz para ~57k personas)."""
    if not payload or 'affiliates' not in payload:
        return payload

    depts, dept_idx = [''], {'': 0}
    countries, country_idx = [''], {'': 0}
    ranks, rank_idx = [''], {'': 0}
    statuses, status_idx = [''], {'': 0}
    enrollers, enr_idx = [['', '']], {('', ''): 0}
    months = list(payload.get('monthsTracked') or [])
    month_idx = {m: i for i, m in enumerate(months)}

    def intern(tbl, idx_map, val):
        s = val or ''
        i = idx_map.get(s)
        if i is None:
            i = len(tbl)
            tbl.append(s)
            idx_map[s] = i
        return i

    def intern_enr(eid, ename):
        k = (eid or '', ename or '')
        i = enr_idx.get(k)
        if i is None:
            i = len(enrollers)
            enrollers.append([k[0], k[1]])
            enr_idx[k] = i
        return i

    rows = []
    for a in payload['affiliates']:
        hist_packed = []
        for h in (a.get('history') or []):
            vp = _compact_num(h.get('vp'))
            lp3 = _compact_num(h.get('lp3'))
            ov = _compact_num(h.get('ov'))
            pr = h.get('paidRank') or ''
            if vp == 0 and lp3 == 0 and ov == 0 and pr in ('', 'affiliate', 'preferred_customer'):
                continue
            m = h.get('month') or ''
            if m not in month_idx:
                month_idx[m] = len(months)
                months.append(m)
            hist_packed.append([month_idx[m], vp, lp3, ov, intern(ranks, rank_idx, pr)])

        flags = (
            (1 if a.get('active') else 0)
            | (2 if a.get('inTargetReport') else 0)
            | (4 if a.get('volumeMirrorsClosed') else 0)
            | (8 if a.get('isPotentialAdvancement') else 0)
            | (16 if a.get('advancedThisMonth') else 0)
        )

        legs = a.get('legsByRank') or None
        if legs is not None and not any(legs.values()):
            legs = None

        ev = a.get('advancementEval')
        ev_packed = ev if (ev and ev.get('eligible')) else None

        fc = a.get('forecast') or {}
        if fc.get('eligible'):
            fc_packed = fc
        elif fc.get('noCurrentData'):
            fc_packed = 1
        elif 'Cliente Preferente' in (fc.get('reason') or ''):
            fc_packed = 2
        else:
            fc_packed = 0

        bb = a.get('builderBonus') or {}
        bb_packed = bb if (bb.get('eligible') or bb.get('tier') or bb.get('teamVolume') or bb.get('qualifiedLegs')) else 0

        rows.append([
            a.get('id') or '',
            a.get('name') or '',
            a.get('phone') or '',
            intern(depts, dept_idx, a.get('department')),
            intern(countries, country_idx, a.get('country')),
            intern(ranks, rank_idx, a.get('rankId')),
            intern(ranks, rank_idx, a.get('qualifyingRankId')),
            intern(ranks, rank_idx, a.get('lastPaidRank')),
            intern(ranks, rank_idx, a.get('highestRank')),
            _compact_num(a.get('vp')),
            _compact_num(a.get('lp3')),
            _compact_num(a.get('ov')),
            int(a.get('enrolled') or 0),
            int(a.get('frontlineEnrolled') or 0),
            int(a.get('qualifiedLegs') or 0),
            legs,
            int(a.get('orgLevel') or 0),
            flags,
            a.get('sponsorId') or '',
            intern_enr(a.get('enrollerId'), a.get('enrollerName')),
            intern(statuses, status_idx, a.get('status')),
            _compact_num(a.get('predictionScore')),
            int(a.get('ranksAhead') or 0),
            int(a.get('ranksJumpedThisMonth') or 0),
            hist_packed,
            ev_packed,
            fc_packed,
            a.get('churn') or None,
            bb_packed,
        ])

    out = {k: v for k, v in payload.items() if k != 'affiliates'}
    out['version'] = 7
    out['monthsTracked'] = months
    out['tables'] = {
        'depts': depts,
        'countries': countries,
        'ranks': ranks,
        'statuses': statuses,
        'enrollers': enrollers,
    }
    out['rows'] = rows
    return out


def hydrate_dataset(data):
    """Expande un dataset compacto v7 en el formato estándar con payload['affiliates']."""
    if not data or data.get('version', 0) < 7 or 'affiliates' in data or 'rows' not in data:
        return data

    t = data.get('tables') or {}
    depts = t.get('depts') or ['']
    countries = t.get('countries') or ['']
    ranks = t.get('ranks') or ['']
    statuses = t.get('statuses') or ['']
    enrollers = t.get('enrollers') or [['', '']]
    months = data.get('monthsTracked') or []
    active_month = data.get('activeMonth')
    last_closed = months[0] if months else None

    affiliates = []
    for r in data['rows']:
        flags = r[17]
        in_target = bool(flags & 2)
        enr = enrollers[r[19]] if r[19] < len(enrollers) else ['', '']
        rk_id = ranks[r[5]] or 'affiliate'
        ev = r[25]
        if ev is None:
            if rk_id == 'preferred_customer':
                ev = {'eligible': False, 'reason': 'Cliente Preferente sin rango de carrera',
                      'nextRankId': None, 'isReady': False, 'isClose': False, 'compliancePct': 0}
            else:
                ev = {'eligible': False, 'nextRankId': None, 'isReady': False, 'isClose': False, 'compliancePct': 0}
        fc = r[26]
        if isinstance(fc, int):
            if fc == 1:
                fc = {'eligible': False, 'noCurrentData': True,
                      'reason': 'Sin datos del mes en curso (no aparece en el Target Report)'}
            elif fc == 2:
                fc = {'eligible': False, 'reason': 'Cliente Preferente'}
            else:
                fc = {'eligible': False}
        bb = r[28]
        if bb == 0:
            bb = {'eligible': False, 'tier': 0, 'bonusCOP': 0}

        aff = {
            'id': r[0],
            'name': r[1],
            'phone': r[2],
            'department': depts[r[3]],
            'country': countries[r[4]] or _country_name(),
            'rankId': rk_id,
            'qualifyingRankId': ranks[r[6]] or rk_id,
            'lastPaidRank': ranks[r[7]] or rk_id,
            'highestRank': ranks[r[8]] or rk_id,
            'vp': r[9],
            'lp3': r[10],
            'ov': r[11],
            'enrolled': r[12],
            'frontlineEnrolled': r[13],
            'qualifiedLegs': r[14],
            'legsByRank': r[15] or {},
            'orgLevel': r[16],
            'active': bool(flags & 1),
            'inTargetReport': in_target,
            'volumeMirrorsClosed': bool(flags & 4),
            'isPotentialAdvancement': bool(flags & 8),
            'advancedThisMonth': bool(flags & 16),
            'dataSource': 'target' if in_target else 'performance',
            'dataMonth': active_month if in_target else last_closed,
            'sponsorId': r[18] or None,
            'enrollerId': enr[0] or None,
            'leaderId': enr[0] or None,
            'enrollerName': enr[1],
            'leaderName': enr[1],
            'status': statuses[r[20]],
            'predictionScore': r[21],
            'ranksAhead': r[22],
            'ranksJumpedThisMonth': r[23],
            'history': [
                {
                    'month': months[h[0]] if h[0] < len(months) else '',
                    'vp': h[1], 'lp3': h[2], 'ov': h[3],
                    'paidRank': ranks[h[4]] or None,
                }
                for h in r[24]
            ],
            'advancementEval': ev,
            'forecast': fc,
            'builderBonus': bb,
        }
        if r[27] is not None:
            aff['churn'] = r[27]
        affiliates.append(aff)

    out = {k: v for k, v in data.items() if k not in ('rows', 'tables')}
    out['affiliates'] = affiliates
    return out


if __name__ == '__main__':
    import glob

    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    IMPORT_DIR = os.path.join(BASE_DIR, 'import')

    def _find_latest(patterns, search_dirs):
        candidates = []
        for d in search_dirs:
            if not os.path.isdir(d):
                continue
            for pat in patterns:
                for p in glob.glob(os.path.join(d, pat)):
                    bn = os.path.basename(p)
                    if not bn.startswith('~$'):
                        candidates.append(p)
        return max(candidates, key=os.path.getmtime) if candidates else None

    search_dirs = [
        IMPORT_DIR,
        os.path.expanduser(r'~\Downloads'),
        os.path.expanduser(r'~\Desktop'),
    ]

    target_candidate = _find_latest(
        ['*Target*.xls*', '*Target*.csv', '*Target*.csv.gz', '*Who*is*Close*.xls*', '*Who*is*Close*.csv', '*Who*is*Close*.csv.gz'],
        search_dirs
    ) or r'c:\Users\marlonc\Downloads\Target Report.xls'

    dp_candidate = _find_latest(
        ['*Distributor*Performance*.csv', '*Distributor*Performance*.csv.gz', '*Distributor*Performance*.txt', '*Distributor*Performance*.txt.gz', '*Distributor*Performance*.xls*'],
        search_dirs
    ) or r'c:\Users\marlonc\Desktop\Distributor Performance 1.csv'

    if len(sys.argv) > 2:
        target_candidate = sys.argv[1]
        dp_candidate = sys.argv[2]

    run_integration(target_candidate, dp_candidate)
