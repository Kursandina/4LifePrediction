"""
predictor.py — Motor predictivo calibrado de 4Life Predict.

Que hace (en vez del promedio simple de requisitos):
  1. Modela cada requisito del rango objetivo por separado:
       - Requisitos de VOLUMEN (LP 3 niveles, OV): paseo aleatorio con deriva estimada del
         historial real (velocidad reciente ponderada y volatilidad) -> P(cumplir en el cierre k).
       - Requisitos de CONTEO (inscritos, piernas): proceso de Poisson con tasa por mes segun
         la complejidad del requisito (config/complexity.json) ajustada por la actividad del afiliado.
       - VP 100: consistencia historica (suavizado de Laplace).
  2. Probabilidad conjunta por cierre mensual k=0..24 y probabilidad acumulada P(h) (h = 0,1,2,3,6).
  3. ETA mediana y rango (P25-P75) en meses, cuello de botella y complejidad 1-5.
  4. Calibracion con BACKTEST sobre 12 meses de Distributor Performance (regresion isotonica)
     y metricas honestas (Brier, AUC, tabla de confiabilidad) en un tramo de validacion posterior.
"""

import json
import math
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(BASE_DIR, 'config', 'complexity.json')

MAX_K = 24
HORIZONS = (0, 1, 2, 3, 6)
RANK_ES = {
    'builder_elite': 'Constructor Élite', 'diamond': 'Diamante', 'diamond_elite': 'Diamante Élite',
    'presidential': 'Presidencial', 'presidential_elite': 'Presidencial Élite', 'bronze': 'Bronce',
    'bronze_elite': 'Bronce Élite', 'silver': 'Plata', 'silver_elite': 'Plata Élite', 'gold': 'Oro',
    'gold_elite': 'Oro Élite', 'platinum': 'Platino', 'platinum_elite': 'Platino Élite',
}
COMPLEXITY_LABELS = {1: 'Muy fácil', 2: 'Fácil', 3: 'Moderada', 4: 'Exigente', 5: 'Muy difícil'}

# Orden de rangos para la clave de piernas (el reporte no trae PresEliteLegs)
LEG_ORDER = [
    'builder_elite', 'diamond', 'diamond_elite', 'presidential', 'presidential_elite',
    'bronze', 'bronze_elite', 'silver', 'silver_elite', 'gold', 'gold_elite',
    'platinum', 'platinum_elite',
]


def load_config():
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}


_SQRT2 = math.sqrt(2.0)
_SQRT_K = [math.sqrt(k) for k in range(MAX_K + 1)]
_DRIFT_W = {n: tuple(0.8 ** (n - 1 - i) for i in range(n)) for n in range(1, 8)}
_DRIFT_WSUM = {n: sum(w) for n, w in _DRIFT_W.items()}


def _phi(z):
    return 0.5 * (1.0 + math.erf(z / _SQRT2))


def drift_series(series):
    """series cronologica (antigua -> reciente). Devuelve (deriva mensual, volatilidad)."""
    tail = series[-7:]
    m = len(tail)
    if m < 2:
        return 0.0, 0.0
    s0 = float(tail[0] or 0)
    diffs = []
    for x in tail[1:]:
        s1 = float(x or 0)
        diffs.append(s1 - s0)
        s0 = s1
    n = len(diffs)
    w = _DRIFT_W.get(n) or [0.8 ** (n - 1 - i) for i in range(n)]
    wsum = _DRIFT_WSUM.get(n) or sum(w)
    v = sum(d * wi for d, wi in zip(diffs, w)) / wsum
    if n >= 2:
        mean_d = sum(diffs) / n
        sig = math.sqrt(sum((d - mean_d) * (d - mean_d) for d in diffs) / n)
    else:
        sig = abs(diffs[0]) * 0.5
    return v, sig


def p_volume(current, required, series, k, drift=None):
    """P(valor >= required en el cierre k) con paseo aleatorio con deriva."""
    if required <= 0:
        return 1.0
    if k <= 0:
        return 1.0 if current >= required else 0.0
    v, sig = drift if drift is not None else drift_series(series)
    sk = _SQRT_K[k] if k <= MAX_K else math.sqrt(k)
    sd = max(sig, 0.04 * required) * sk
    mu = current + v * k
    return _phi((mu - required) / sd)


def p_count(have, need, rate, k, hold):
    """P(conteo >= need en el cierre k) con llegada Poisson."""
    if need <= 0:
        return 1.0
    if have >= need:
        return hold if k > 0 else 1.0
    if k <= 0:
        return 0.0
    u = int(math.ceil(need - have))
    lam = max(rate, 1e-6) * k
    term = math.exp(-lam)
    cdf = term
    for j in range(1, u):
        term *= lam / j
        cdf += term
    return max(0.0, min(1.0, 1.0 - cdf))


def _vp_cons(vp_now, vp_series):
    tail = vp_series[-6:]
    if not tail:
        ok = 1 if (vp_now or 0) >= 100 else 0
        return (ok + 1.0) / 3.0
    ok = sum(1 for x in tail if (x or 0) >= 100)
    return (ok + 1.0) / (len(tail) + 2.0)


def _p_vp_val(vp_now, cons, k):
    if k <= 0:
        return 1.0 if vp_now >= 100 else 0.0
    if vp_now >= 100:
        return 0.5 + 0.45 * cons
    return cons * 0.85


def p_vp(vp_now, vp_series, k):
    """P(VP>=100 en el cierre): consistencia suavizada; si ya califica se favorece."""
    return _p_vp_val(vp_now, _vp_cons(vp_now, vp_series), k)


def activity_factor(vp_series, lp3_series, d_lp3=None):
    tail = vp_series[-6:]
    cons = (sum(1 for x in tail if (x or 0) >= 100) / len(tail)) if tail else 0.5
    v, _ = d_lp3 if d_lp3 is not None else drift_series(lp3_series)
    last = float(lp3_series[-1] or 0) if lp3_series else 0.0
    growth = (v / last) if last > 0 else 0.0
    f = 0.6 + 0.8 * cons + max(-0.2, min(0.3, growth))
    return max(0.5, min(1.6, f))


# ───────────────────────── Calibracion isotonica ─────────────────────────
def fit_isotonic(xs, ys):
    """PAV: devuelve lista de (x_max_bloque, y) no decreciente."""
    pairs = sorted(zip(xs, ys))
    blocks = []  # [sum_y, count, x_max]
    for x, y in pairs:
        blocks.append([y, 1, x])
        while len(blocks) > 1 and blocks[-2][0] / blocks[-2][1] > blocks[-1][0] / blocks[-1][1]:
            b = blocks.pop()
            blocks[-1][0] += b[0]
            blocks[-1][1] += b[1]
            blocks[-1][2] = b[2]
    return [(b[2], b[0] / b[1]) for b in blocks]


def apply_isotonic(curve, x):
    if not curve:
        return x
    for xmax, y in curve:
        if x <= xmax:
            return y
    return curve[-1][1]


def _auc(scores, labels):
    pos = [s for s, l in zip(scores, labels) if l]
    neg = [s for s, l in zip(scores, labels) if not l]
    if not pos or not neg:
        return None
    allv = sorted([(s, 1) for s in pos] + [(s, 0) for s in neg])
    rank_sum, i = 0.0, 0
    while i < len(allv):
        j = i
        while j + 1 < len(allv) and allv[j + 1][0] == allv[i][0]:
            j += 1
        avg_rank = (i + j) / 2.0 + 1
        rank_sum += avg_rank * sum(1 for t in allv[i:j + 1] if t[1] == 1)
        i = j + 1
    return (rank_sum - len(pos) * (len(pos) + 1) / 2.0) / (len(pos) * len(neg))


def volume_probability(spec, vp, lp3, ov, vp_s, lp3_s, ov_s, k, stats=None):
    if stats is not None:
        d_lp3, d_ov, vp_cons = stats
        p = _p_vp_val(vp, vp_cons, k) if spec['req_lp'] > 0 else 1.0
    else:
        d_lp3 = d_ov = None
        p = p_vp(vp, vp_s, k) if spec['req_lp'] > 0 else 1.0
    if spec['req_lvl3_glp'] > 0:
        p *= p_volume(lp3, spec['req_lvl3_glp'], lp3_s, k, drift=d_lp3)
    if spec['req_org_lp'] > 0:
        p *= p_volume(ov, spec['req_org_lp'], ov_s, k, drift=d_ov)
    return p


FEATURE_NAMES = [
    'progreso_lp3', 'progreso_ov', 'ln_lp3', 'ln_ov', 'vp_ok_hoy', 'consistencia_vp',
    'deriva_lp3_rel', 'deriva_ov_rel', 'volatilidad_lp3', 'p_fisico', 'vp_norm',
    'rango_0', 'rango_1', 'rango_2', 'rango_3a5', 'progreso_lp3_x_rango',
]
BACKTEST_HORIZONS = (1, 3, 6)


def _clip(x, lo, hi):
    return max(lo, min(hi, x))


def build_features(spec, peak, vp, lp3, ov, vp_s, lp3_s, ov_s, h, stats=None):
    req3, reqo = spec['req_lvl3_glp'], spec['req_org_lp']
    prog3 = min(lp3 / req3, 1.0) if req3 > 0 else min(lp3 / 1500.0, 1.0)
    progo = min(ov / reqo, 1.0) if reqo > 0 else min(ov / 30000.0, 1.0)
    if stats is not None:
        (v3, s3), (vo, _so), cons = stats
    else:
        v3, s3 = drift_series(lp3_s)
        vo, _so = drift_series(ov_s)
        cons = _vp_cons(vp, vp_s)
    return [
        prog3, progo, math.log1p(max(lp3, 0)) / 10.0, math.log1p(max(ov, 0)) / 14.0,
        1.0 if vp >= 100 else 0.0, cons,
        _clip(v3 / max(lp3, 50.0), -1, 1), _clip(vo / max(ov, 200.0), -1, 1),
        _clip(s3 / max(lp3, 50.0), 0, 2),
        volume_probability(spec, vp, lp3, ov, vp_s, lp3_s, ov_s, h, stats=stats),
        min(vp, 300.0) / 300.0,
        1.0 if peak == 0 else 0.0, 1.0 if peak == 1 else 0.0, 1.0 if peak == 2 else 0.0,
        1.0 if 3 <= peak <= 5 else 0.0,
        prog3 * (1.0 if peak >= 1 else 0.0),
    ]


def train_logistic(X, y, l2=3.0, iters=30):
    import numpy as np
    X = np.asarray(X, dtype=float)
    y = np.asarray(y, dtype=float)
    mu = X.mean(0)
    sd = X.std(0)
    sd[sd < 1e-9] = 1.0
    Z = np.hstack([np.ones((len(X), 1)), (X - mu) / sd])
    w = np.zeros(Z.shape[1])
    reg = np.diag(np.r_[0.0, np.ones(len(w) - 1)]) * l2
    for _ in range(iters):
        p = 1.0 / (1.0 + np.exp(-np.clip(Z @ w, -30, 30)))
        g = Z.T @ (p - y) + reg @ w
        H = (Z.T * (p * (1 - p))) @ Z + reg + 1e-6 * np.eye(len(w))
        step = np.linalg.solve(H, g)
        w -= step
        if np.abs(step).max() < 1e-7:
            break
    return {'w': [round(float(v), 6) for v in w],
            'mu': [round(float(v), 6) for v in mu],
            'sd': [round(float(v), 6) for v in sd]}


def predict_logistic(model, x):
    z = model['w'][0]
    for wi, xi, mi, si in zip(model['w'][1:], x, model['mu'], model['sd']):
        z += wi * (xi - mi) / si
    return 1.0 / (1.0 + math.exp(-_clip(z, -30, 30)))


def _eval_split(model, rows, base_train):
    ys = [r['y'] for r in rows]
    ps = [predict_logistic(model, r['x']) for r in rows]
    n = len(ys)
    out = {'n': n, 'baseRate': round(sum(ys) / n * 100, 2)}
    out['auc'] = None if _auc(ps, ys) is None else round(_auc(ps, ys), 3)
    out['brier'] = round(sum((p - y) ** 2 for p, y in zip(ps, ys)) / n, 4)
    out['brierNaive'] = round(sum((base_train - y) ** 2 for y in ys) / n, 4)
    out['aucBaselineLP3'] = None if _auc([r['lp3'] for r in rows], ys) is None else round(_auc([r['lp3'] for r in rows], ys), 3)
    sub = [(p, y) for p, y, r in zip(ps, ys, rows) if r['peak'] >= 1]
    if sub:
        a = _auc([s[0] for s in sub], [s[1] for s in sub])
        out['aucRankedOnly'] = None if a is None else round(a, 3)
    # Lift del 10% superior
    order = sorted(range(n), key=lambda i: -ps[i])
    top = order[:max(1, n // 10)]
    tot_pos = sum(ys)
    out['top10pctCapturesAdvances'] = round(sum(ys[i] for i in top) / tot_pos * 100, 1) if tot_pos else None
    bins = []
    for lo, hi in [(0, .03), (.03, .06), (.06, .1), (.1, .2), (.2, .35), (.35, 1.01)]:
        idx = [i for i, p in enumerate(ps) if lo <= p < hi]
        if idx:
            bins.append({'range': f"{round(lo*100)}-{min(100, round(hi*100))}%", 'n': len(idx),
                         'predicted': round(sum(ps[i] for i in idx) / len(idx) * 100, 1),
                         'observed': round(sum(ys[i] for i in idx) / len(idx) * 100, 1)})
    out['reliability'] = bins
    return out


def run_backtest(dp_history, rank_by_id, rank_by_order):
    """
    Backtest cronologico con regresion logistica (requiere numpy solo para ENTRENAR).
    Para cada afiliado y mes t: features con datos <= t; y = nuevo pico de rango pagado en t+1..t+h.
    Validacion temporal: entrena con meses antiguos y mide en los mas recientes.
    """
    try:
        import numpy  # noqa: F401
    except Exception:
        return {'models': {}, 'metrics': {'note': 'numpy no instalado: se usa el modelo fisico sin calibrar'}}

    by_h = {h: [] for h in BACKTEST_HORIZONS}
    for rec in dp_history.values():
        hist = list(reversed(rec.get('history', [])))
        n = len(hist)
        if n < 8:
            continue
        orders = [rank_by_id.get(h.get('paidRank'), {'order': 0})['order'] for h in hist]
        hi_now = rank_by_id.get(rec.get('highestRank'), {'order': 0})['order']
        if hi_now > max(orders):
            continue
        vps = [h['vp'] for h in hist]
        lp3s = [h['lp3'] for h in hist]
        ovs = [h['ov'] for h in hist]
        for t in range(3, n - 1):
            if vps[t] < 50 and lp3s[t] <= 0:
                continue
            peak = max(orders[:t + 1])
            target = rank_by_order.get(peak + 1)
            if not target:
                continue
            for h in BACKTEST_HORIZONS:
                if t + h > n - 1:
                    continue
                y = 1 if max(orders[t + 1:t + 1 + h]) > peak else 0
                x = build_features(target, peak, vps[t], lp3s[t], ovs[t],
                                   vps[:t + 1], lp3s[:t + 1], ovs[:t + 1], h)
                by_h[h].append({'t': t, 'x': x, 'y': y, 'peak': peak, 'lp3': lp3s[t]})

    models, metrics = {}, {'horizons': {}}
    total = 0
    for h, rows in by_h.items():
        if len(rows) < 500:
            continue
        total = max(total, len(rows))
        ts = sorted(set(r['t'] for r in rows))
        cut = ts[max(1, int(len(ts) * 0.6))] if len(ts) > 1 else ts[0] + 1
        train = [r for r in rows if r['t'] < cut]
        test = [r for r in rows if r['t'] >= cut]
        if len(train) < 300 or len(test) < 100:
            train, test = rows, []
        m_val = train_logistic([r['x'] for r in train], [r['y'] for r in train])
        base_train = sum(r['y'] for r in train) / len(train)
        metrics['horizons'][str(h)] = {
            'samples': len(rows),
            'validation': _eval_split(m_val, test, base_train) if test else None,
        }
        models[str(h)] = train_logistic([r['x'] for r in rows], [r['y'] for r in rows])
    metrics['samples'] = total
    metrics['features'] = FEATURE_NAMES
    metrics['note'] = ('Validación temporal: se entrena con los meses más antiguos y se mide en los más '
                       'recientes. El resultado es una probabilidad de nuevo pico de rango pagado.')
    return {'models': models, 'metrics': metrics}


def interp_curve(p1, p3, p6):
    """Interpola P(h) para h=1..24 a partir de P(1), P(3), P(6) con riesgo acumulado."""
    p3 = max(p3, p1)
    p6 = max(p6, p3)
    H = lambda p: -math.log(max(1e-9, 1.0 - min(p, 0.995)))
    h1, h3, h6 = H(p1), H(p3), H(p6)
    out = [0.0] * (MAX_K + 1)
    for k in range(1, MAX_K + 1):
        if k <= 1:
            c = h1
        elif k <= 3:
            c = h1 + (h3 - h1) * (k - 1) / 2.0
        elif k <= 6:
            c = h3 + (h6 - h3) * (k - 3) / 3.0
        else:
            c = h6 + (h6 - h3) / 3.0 * (k - 6)
        out[k] = min(0.99, 1.0 - math.exp(-c))
    return out


def empirical_rank_stats(dp_history, rank_specs, rank_by_id):
    """Tasa mensual real de avance (nuevo pico) por rango objetivo y rareza de requisitos LP3/OV."""
    at_risk = {}
    ups = {}
    latest_lp3 = []
    latest_ov = []
    for rec in dp_history.values():
        hist = list(reversed(rec.get('history', [])))
        if len(hist) < 2:
            continue
        orders = [rank_by_id.get(h.get('paidRank'), {'order': 0})['order'] for h in hist]
        peak = orders[0]
        for t in range(1, len(hist)):
            if hist[t - 1]['vp'] >= 50 or hist[t - 1]['lp3'] > 0:
                tgt = peak + 1
                at_risk[tgt] = at_risk.get(tgt, 0) + 1
                if orders[t] > peak:
                    ups[tgt] = ups.get(tgt, 0) + 1
            peak = max(peak, orders[t])
        last = hist[-1]
        if last['vp'] >= 100:
            latest_lp3.append(last['lp3'])
            latest_ov.append(last['ov'])
    n_act = max(1, len(latest_lp3))
    out = []
    for spec in rank_specs[1:]:
        o = spec['order']
        ar = at_risk.get(o, 0)
        up = ups.get(o, 0)
        rate = (up / ar) if ar else None
        rare_lp3 = (sum(1 for x in latest_lp3 if x >= spec['req_lvl3_glp']) / n_act) if spec['req_lvl3_glp'] else 1.0
        rare_ov = (sum(1 for x in latest_ov if x >= spec['req_org_lp']) / n_act) if spec['req_org_lp'] else 1.0
        out.append({
            'rank': spec['id'], 'name': spec['name_es'], 'order': o,
            'observedMonthlyAdvanceRate': None if rate is None else round(rate * 100, 3),
            'typicalMonths': None if not rate else round(math.log(2) / -math.log(1 - rate), 1) if rate < 1 else 1,
            'atRiskMonths': ar, 'advances': up,
            'shareActiveMeetingLP3': round(rare_lp3 * 100, 2),
            'shareActiveMeetingOV': round(rare_ov * 100, 2),
        })
    return out


# ───────────────────────── Forecast por afiliado ─────────────────────────
def _leg_rate(cfg, leg_rank):
    cyc = cfg.get('legs', {}).get('cycleMonthsByLegRank', {}).get(leg_rank, 12)
    return 1.0 / float(cyc)


def _complexity_from_months(m):
    if m is None:
        return 5
    if m <= 1.0:
        return 1
    if m <= 2.5:
        return 2
    if m <= 5:
        return 3
    if m <= 10:
        return 4
    return 5


def forecast_affiliate(aff, target_spec, count_legs_fn, cfg, models, structural_known, hist_chrono,
                       requalify_spec=None, current_peak_order=None):
    """
    aff: dict del afiliado (vp/lp3/ov actuales, enrolled, frontlineEnrolled, legsByRank)
    hist_chrono: historial cronologico previo al mes actual [{vp,lp3,ov}]
    Devuelve dict `forecast`.
    """
    hold = cfg.get('holdProbability', 0.95)
    vp, lp3, ov = float(aff.get('vp') or 0), float(aff.get('lp3') or 0), float(aff.get('ov') or 0)
    vp_s = [h['vp'] for h in hist_chrono] + [vp]
    lp3_s = [h['lp3'] for h in hist_chrono] + [lp3]
    ov_s = [h['ov'] for h in hist_chrono] + [ov]
    d_lp3 = drift_series(lp3_s)
    d_ov = drift_series(ov_s)
    vp_cons = _vp_cons(vp, vp_s)
    stats = (d_lp3, d_ov, vp_cons)
    act = activity_factor(vp_s, lp3_s, d_lp3=d_lp3)

    reqs = []   # detalle por requisito
    fns = []    # funciones p(k)
    struct_fns = []

    def add(key, label, current, required, fn, months, base_complexity, unit=''):
        met = current >= required
        reqs.append({
            'key': key, 'label': label, 'current': round(current, 1), 'required': required,
            'gap': 0 if met else round(required - current, 1), 'met': met, 'unit': unit,
            'monthsNeeded': None if met else (None if months is None else round(months, 1)),
            'complexity': 1 if met else base_complexity,
        })
        fns.append(fn)

    # VP
    if target_spec['req_lp'] > 0:
        add('vp', 'VP personal', vp, target_spec['req_lp'],
            (lambda k, c=vp_cons: _p_vp_val(vp, c, k)), 0.5 if vp < target_spec['req_lp'] else 0, 1, 'LP')

    # LP 3 niveles / OV
    for key, label, cur, req, series, dr in (
        ('lp3', 'LP 3 niveles', lp3, target_spec['req_lvl3_glp'], lp3_s, d_lp3),
        ('ov', 'OV organizacional', ov, target_spec['req_org_lp'], ov_s, d_ov),
    ):
        if req > 0:
            v, _ = dr
            months = None if cur >= req else ((req - cur) / v if v > 0 else None)
            add(key, label, cur, req, (lambda k, c=cur, r=req, s=series, d=dr: p_volume(c, r, s, k, drift=d)),
                months, _complexity_from_months(months), 'LP')

    # Estructurales
    if structural_known:
        front = float(aff.get('frontlineEnrolled') or 0)
        tot = float(aff.get('enrolled') or 0)
        legs_have = float(count_legs_fn(aff.get('legsByRank', {}), target_spec['req_legs_rank'])) if target_spec['req_legs_count'] > 0 else 0
        hidden = bool(aff.get('hiddenGap'))
        if hidden and target_spec['req_legs_count'] > 0:
            # El reporte en tiempo real no lo sube aunque las columnas cumplan: las piernas no son realmente independientes.
            legs_have = min(legs_have, target_spec['req_legs_count'] - 1)
        specs = []
        if target_spec['req_frontline_enrolled'] > 0:
            c = cfg.get('frontline_enrolled', {})
            specs.append(('front', c.get('label', 'Inscritos frontales'), front, target_spec['req_frontline_enrolled'],
                          c.get('ratePerMonth', 0.45) * act, c.get('complexity', 3)))
        if target_spec['req_total_enrolled'] > 0:
            c = cfg.get('total_enrolled', {})
            specs.append(('enrolled', c.get('label', 'Inscritos totales'), tot, target_spec['req_total_enrolled'],
                          c.get('ratePerMonth', 0.6) * act, c.get('complexity', 3)))
        if target_spec['req_legs_count'] > 0:
            rate = _leg_rate(cfg, target_spec['req_legs_rank']) * act
            specs.append(('legs', f"Piernas independientes {RANK_ES.get(target_spec['req_legs_rank'], target_spec['req_legs_rank'])}" + (' (no verificadas)' if hidden else ''), legs_have, target_spec['req_legs_count'],
                          rate, cfg.get('legs', {}).get('complexity', 5)))
        if hidden and target_spec['req_legs_count'] <= 0:
            specs.append(('hidden', 'Requisito no visible en el reporte (confirmar)', 0, 1,
                          0.25 * act, 4))
        for key, label, have, need, rate, cx in specs:
            months = None if have >= need else (need - have) / max(rate, 1e-6)
            add(key, label, have, need,
                (lambda k, h=have, n=need, r=rate: p_count(h, n, r, k, hold)),
                months, (1 if have >= need else cx), 'u')
            struct_fns.append(fns[-1])
    else:
        # Sin datos estructurales: prior conservador por grupo exigido
        groups = 0
        if target_spec['req_frontline_enrolled'] > 1 or target_spec['req_total_enrolled'] > 1:
            groups += 1
        if target_spec['req_legs_count'] > 0:
            groups += 1
        prior = 0.5 ** groups
        fns.append(lambda k, p=prior: p if k > 0 else 0.0)

    # Probabilidad conjunta por cierre
    joint = []
    for k in range(0, MAX_K + 1):
        p = 1.0
        for fn in fns:
            p *= fn(k)
        joint.append(p)

    # Requalificar (por debajo de su HighRank)
    if requalify_spec is not None:
        rq = [volume_probability(requalify_spec, vp, lp3, ov, vp_s, lp3_s, ov_s, k, stats=stats)
              for k in range(0, MAX_K + 1)]
        joint = [j * r for j, r in zip(joint, rq)]

    cum = []
    m = 0.0
    for p in joint:
        m = max(m, p)
        cum.append(m)

    # Probabilidad final: modelo logistico entrenado con backtest (h=1,3,6) + estructura (suave)
    struct_cum = []
    for k in range(0, MAX_K + 1):
        sp = 1.0
        for fn in struct_fns:
            sp *= fn(k)
        struct_cum.append(sp)

    calibrated = bool(models) and all(h in models for h in ('1', '3', '6'))
    if calibrated:
        peak = current_peak_order if current_peak_order is not None else (target_spec['order'] - 1)
        ps = {}
        for h in (1, 3, 6):
            x = build_features(target_spec, peak, vp, lp3, ov, vp_s, lp3_s, ov_s, h, stats=stats)
            ps[h] = predict_logistic(models[str(h)], x)
        ml = interp_curve(ps[1], ps[3], ps[6])
        expo = cfg.get('structureExponent', 0.5)
        final = [cum[0]]
        for k in range(1, MAX_K + 1):
            f = ml[k]
            if structural_known:
                f *= struct_cum[k] ** expo
            if requalify_spec is not None:
                f *= rq[k] ** expo
            final.append(max(0.0, min(0.99, f)))
    else:
        final = [min(0.99, c) for c in cum]
    mm = 0.0
    for i in range(len(final)):
        mm = max(mm, final[i])
        final[i] = mm

    def first_k(thr):
        for k, p in enumerate(final):
            if p >= thr:
                return k
        return None

    median = first_k(0.5)
    p25 = first_k(0.25)
    p75 = first_k(0.75)

    unmet = [r for r in reqs if not r['met']]
    efforts = [r['monthsNeeded'] for r in unmet]
    if not unmet:
        eta_months, eta_source = 0, 'prob'
    elif median is not None:
        eta_months, eta_source = median, 'prob'
    elif efforts and all(e is not None for e in efforts):
        eta_months, eta_source = min(MAX_K, int(math.ceil(max(efforts)))), 'effort'
    else:
        eta_months, eta_source = None, 'none'
    if unmet:
        # cuello de botella = mayor tiempo necesario (None = sin tendencia = peor)
        def bkey(r):
            return 999 if r['monthsNeeded'] is None else r['monthsNeeded']
        bottleneck = max(unmet, key=bkey)
        mx = max(r['complexity'] for r in unmet)
        avg = sum(r['complexity'] for r in unmet) / len(unmet)
        cx_overall = int(min(5, max(1, math.ceil(0.6 * mx + 0.4 * avg - 1e-9))))
    else:
        bottleneck = None
        cx_overall = 1

    n_hist = len(hist_chrono)
    if structural_known and n_hist >= 6:
        conf = 'alta'
    elif n_hist >= 4:
        conf = 'media'
    else:
        conf = 'baja'
    if not structural_known:
        conf = 'baja' if conf == 'media' else ('media' if conf == 'alta' else conf)

    return {
        'probability': {str(h): round(final[h] * 100, 1) for h in HORIZONS},
        'etaMonths': eta_months,
        'etaSource': eta_source,
        'etaRange': [p25, p75],
        'etaLabel': _eta_label(eta_months, eta_source),
        'bottleneck': None if not bottleneck else {
            'key': bottleneck['key'], 'label': bottleneck['label'],
            'gap': bottleneck['gap'], 'monthsNeeded': bottleneck['monthsNeeded'],
        },
        'complexity': cx_overall,
        'complexityLabel': COMPLEXITY_LABELS[cx_overall],
        'requirements': reqs,
        'structuralKnown': structural_known,
        'confidence': conf,
        'activityFactor': round(act, 2),
        'monthsOfHistory': n_hist,
    }


def _eta_label(eta, source):
    if eta is None:
        return 'Sin tendencia suficiente'
    if eta == 0:
        return 'Califica este cierre'
    suf = '' if source == 'prob' else ' (si mantiene su ritmo)'
    if eta == 1:
        return 'En ~1 mes' + suf
    if eta >= MAX_K:
        return 'Más de 24 meses'
    return f'En ~{eta} meses' + suf
