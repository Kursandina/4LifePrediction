"""
churn.py — Riesgo de caída: probabilidad de que un afiliado ACTIVO (VP >= 100) deje de serlo el mes siguiente.

Se entrena con el historial de 12 meses de Distributor Performance (toda la red) y se valida en los
últimos meses que el modelo no vio. Usa solo numpy para entrenar (reutiliza la regresión logística de
predictor.py); la inferencia es Python puro.

Una muestra = (afiliado, mes t) con VP >= 100 en t-1; etiqueta = VP < 100 en t.
Las variables solo usan meses anteriores a t (sin fuga de información).
"""

import math

import predictor

MIN_HISTORY = 3
FEATURE_NAMES = [
    'racha_activa', 'activos_ult3', 'activos_ult6', 'log_vp_ult', 'log_vp_prom3',
    'ratio_vp_vs_prom6', 'volatilidad6', 'log_lp3', 'log_ov', 'rango_pico',
    'nivel_vp_cerca_umbral',
]


def _active(v):
    return 1.0 if (v or 0.0) >= 100.0 else 0.0


def features(vp, lp3, ov, peak_order):
    """vp/lp3/ov: listas cronológicas (antiguo -> reciente) ANTERIORES al mes a predecir."""
    n = len(vp)
    streak = 0
    for v in reversed(vp):
        if v >= 100.0:
            streak += 1
        else:
            break
    last3 = vp[-3:]
    last6 = vp[-6:]
    mean3 = sum(last3) / len(last3)
    mean6 = sum(last6) / len(last6)
    var6 = sum((x - mean6) ** 2 for x in last6) / len(last6)
    vol6 = math.sqrt(var6) / mean6 if mean6 > 1e-9 else 3.0
    return [
        float(min(streak, 12)),
        sum(_active(v) for v in last3),
        sum(_active(v) for v in last6) / len(last6) * 6.0,
        math.log1p(max(vp[-1], 0.0)),
        math.log1p(max(mean3, 0.0)),
        predictor._clip(vp[-1] / mean6 if mean6 > 1e-9 else 1.0, 0.0, 3.0),
        predictor._clip(vol6, 0.0, 3.0),
        math.log1p(max(lp3[-1], 0.0)),
        math.log1p(max(ov[-1], 0.0)),
        float(peak_order),
        # cercanía al umbral: 1 si el VP del último mes está entre 100 y 130 (compra mínima)
        1.0 if 100.0 <= vp[-1] < 130.0 else 0.0,
    ]


def _series(rec):
    hist = list(reversed(rec.get('history') or []))   # cronológico
    return ([h.get('vp', 0.0) or 0.0 for h in hist],
            [h.get('lp3', 0.0) or 0.0 for h in hist],
            [h.get('ov', 0.0) or 0.0 for h in hist],
            [h.get('paidRank') for h in hist])


def run_churn_backtest(dp_history, rank_by_id):
    order_of = {k: v['order'] for k, v in rank_by_id.items()}
    rows = []          # (t, x, y)
    n_months = 0
    for rec in dp_history.values():
        vp, lp3, ov, par = _series(rec)
        n = len(vp)
        n_months = max(n_months, n)
        if n < MIN_HISTORY + 1:
            continue
        peak = 0
        peaks = []
        for p in par:
            peak = max(peak, order_of.get(p, 0))
            peaks.append(peak)
        for t in range(MIN_HISTORY, n):
            if vp[t - 1] < 100.0:
                continue
            x = features(vp[:t], lp3[:t], ov[:t], peaks[t - 1])
            rows.append((t, x, 1.0 if vp[t] < 100.0 else 0.0))
    if len(rows) < 500:
        return {'metrics': None, 'model': None}

    split = n_months - 3          # validación = últimos 3 meses
    train = [r for r in rows if r[0] < split]
    valid = [r for r in rows if r[0] >= split]
    metrics = {'samples': len(rows), 'monthsUsed': n_months}
    if len(train) >= 300 and len(valid) >= 100:
        try:
            m = predictor.train_logistic([r[1] for r in train], [r[2] for r in train])
        except ImportError:
            return {'metrics': {'note': 'numpy no instalado'}, 'model': None}
        ps = [predictor.predict_logistic(m, r[1]) for r in valid]
        ys = [r[2] for r in valid]
        base = sum(ys) / len(ys)
        brier = sum((p - y) ** 2 for p, y in zip(ps, ys)) / len(ys)
        brier_naive = sum((base - y) ** 2 for y in ys) / len(ys)
        order = sorted(range(len(ps)), key=lambda i: -ps[i])
        top = order[: max(1, len(order) // 10)]
        caught = sum(ys[i] for i in top) / max(1.0, sum(ys))
        auc = predictor._auc(ps, ys)
        # confiabilidad por tramo de riesgo predicho
        bins = [(0, 20), (20, 40), (40, 60), (60, 80), (80, 101)]
        calib = []
        for lo, hi in bins:
            idx = [i for i, p in enumerate(ps) if lo <= p * 100 < hi]
            if idx:
                calib.append({'range': f'{lo}-{min(hi, 100)}%', 'n': len(idx),
                              'predicted': round(100 * sum(ps[i] for i in idx) / len(idx), 1),
                              'actual': round(100 * sum(ys[i] for i in idx) / len(idx), 1)})
        metrics.update({
            'validationN': len(valid), 'baseDropRate': round(base * 100, 1),
            'auc': None if auc is None else round(auc, 3),
            'brier': round(brier, 4), 'brierNaive': round(brier_naive, 4),
            'top10pctCapturesDrops': round(caught * 100, 1), 'calibration': calib,
        })
    try:
        final = predictor.train_logistic([r[1] for r in rows], [r[2] for r in rows])
    except ImportError:
        return {'metrics': {'note': 'numpy no instalado'}, 'model': None}
    return {'metrics': metrics, 'model': final}


def predict_churn(model, rec, peak_order):
    """Riesgo de caída del mes siguiente al último mes cerrado. None si no hay datos."""
    if not model:
        return None
    vp, lp3, ov, _ = _series(rec)
    if len(vp) < MIN_HISTORY or vp[-1] < 100.0:
        return None
    x = features(vp, lp3, ov, peak_order)
    p = predictor.predict_logistic(model, x)
    last3 = vp[-3:]
    streak = int(x[0])
    return {
        'risk': round(p * 100, 1),
        'level': 'alto' if p >= 0.5 else ('medio' if p >= 0.3 else 'bajo'),
        'avgVP3': round(sum(last3) / len(last3)),
        'streak': streak,
        'lastVP': round(vp[-1]),
    }
