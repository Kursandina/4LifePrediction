"""
churn.py — Riesgo de caída: probabilidad de que un afiliado ACTIVO (VP >= 100) deje de serlo el mes siguiente.

Se entrena con el historial de 12 meses de Distributor Performance (toda la red) y se valida en los
últimos meses que el modelo no vio. Entrenamiento e inferencia vectorizados con numpy (reutiliza la regresión
logística de predictor.py); sin numpy, la inferencia usa la versión escalar equivalente.

Una muestra = (afiliado, mes t) con VP >= 100 en t-1; etiqueta = VP < 100 en t.
Las variables solo usan meses anteriores a t (sin fuga de información).
"""

import math

import predictor
from predictor import np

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


def features_np(V, L, O, m, peak):
    """`features` para muchas filas: matrices alineadas a la derecha (última columna = mes más reciente),
    m = meses válidos por fila."""
    w = V.shape[1]
    age = np.arange(w - 1, -1, -1)[None, :]
    act = (V >= 100.0) & (age < m[:, None])
    streak = np.cumprod(act[:, ::-1], axis=1).sum(1)
    in3, in6 = age < np.minimum(m, 3)[:, None], age < np.minimum(m, 6)[:, None]
    n3, n6 = np.minimum(m, 3), np.minimum(m, 6)
    mean3 = np.where(in3, V, 0.0).sum(1) / n3
    mean6 = np.where(in6, V, 0.0).sum(1) / n6
    var6 = (np.where(in6, V - mean6[:, None], 0.0) ** 2).sum(1) / n6
    ok = mean6 > 1e-9
    div = np.where(ok, mean6, 1.0)
    last = V[:, -1]
    lg = lambda x: np.log1p(np.maximum(x, 0.0))
    return np.column_stack([
        np.minimum(streak, 12), (act & in3).sum(1), (act & in6).sum(1) / n6 * 6.0,
        lg(last), lg(mean3),
        np.clip(np.where(ok, last / div, 1.0), 0.0, 3.0), np.clip(np.where(ok, np.sqrt(var6) / div, 3.0), 0.0, 3.0),
        lg(L[:, -1]), lg(O[:, -1]), peak, (last >= 100.0) & (last < 130.0),
    ]).astype(float)


def run_churn_backtest(dp_history, rank_by_id, groups=None):
    if np is None:
        return {'metrics': {'note': 'numpy no instalado'}, 'model': None}
    parts = []
    n_months = 0
    for idx, V, L, O, orders, _hi in (groups or predictor.history_groups(dp_history, rank_by_id, 2)):
        n = V.shape[1]
        n_months = max(n_months, n)
        peaks = np.maximum.accumulate(orders, axis=1)
        for t in range(MIN_HISTORY, n):
            i = np.flatnonzero(V[:, t - 1] >= 100.0)
            if len(i):
                parts.append((idx[i], np.full(len(i), t),
                              features_np(V[i, :t], L[i, :t], O[i, :t], np.full(len(i), t), peaks[i, t - 1]),
                              (V[i, t] < 100.0).astype(float)))
    if sum(len(p[3]) for p in parts) < 500:
        return {'metrics': None, 'model': None}
    rec, ts, X, y = (np.concatenate([p[c] for p in parts]) for c in range(4))
    o = np.lexsort((ts, rec))
    ts, X, y = ts[o], X[o], y[o]

    va = ts >= n_months - 3          # validación = últimos 3 meses
    tr = ~va
    metrics = {'samples': len(y), 'monthsUsed': n_months}
    if tr.sum() >= 300 and va.sum() >= 100:
        ps = predictor.predict_logistic_np(predictor.train_logistic(X[tr], y[tr]), X[va])
        ys = y[va]
        base = float(ys.mean())
        top = np.argsort(-ps, kind='stable')[:max(1, len(ps) // 10)]
        auc = predictor._auc(ps, ys)
        metrics.update({
            'validationN': len(ys), 'baseDropRate': round(base * 100, 1),
            'auc': None if auc is None else round(auc, 3),
            'brier': round(float(((ps - ys) ** 2).mean()), 4), 'brierNaive': round(float(((base - ys) ** 2).mean()), 4),
            'top10pctCapturesDrops': round(float(ys[top].sum()) / max(1.0, float(ys.sum())) * 100, 1),
            # confiabilidad por tramo de riesgo predicho
            'calibration': predictor._calibration_bins(
                ps, ys, [(0, .2), (.2, .4), (.4, .6), (.6, .8), (.8, 1.01)], 'actual',
                lambda lo, hi: f'{round(lo * 100)}-{min(100, round(hi * 100))}%'),
        })
    return {'metrics': metrics, 'model': predictor.train_logistic(X, y)}


def predict_churn(model, rec, peak_order):
    """Riesgo de caída del mes siguiente al último mes cerrado. None si no hay datos."""
    if not model:
        return None
    vp, lp3, ov, _ = _series(rec)
    if len(vp) < MIN_HISTORY or vp[-1] < 100.0:
        return None
    x = features(vp, lp3, ov, peak_order)
    return _result(predictor.predict_logistic(model, x), vp[-3:], int(x[0]))


def _result(p, last3, streak):
    return {
        'risk': round(p * 100, 1),
        'level': 'alto' if p >= 0.5 else ('medio' if p >= 0.3 else 'bajo'),
        'avgVP3': round(sum(last3) / len(last3)),
        'streak': streak,
        'lastVP': round(last3[-1]),
    }


def predict_churn_batch(model, items):
    """predict_churn para [(rec, orden_pico)] de una sola vez."""
    if np is None or not model:
        return [predict_churn(model, rec, peak) for rec, peak in items]
    out = [None] * len(items)
    sel, V, L, O, m, pk = [], [], [], [], [], []
    for n, (rec, peak) in enumerate(items):
        hist = (rec.get('history') or [])[:12]             # más reciente primero; la racha se topa en 12
        if len(hist) < MIN_HISTORY or (hist[0].get('vp') or 0.0) < 100.0:
            continue
        pad = [0.0] * (12 - len(hist))
        sel.append(n)
        V.append([h.get('vp') or 0.0 for h in hist] + pad)
        L.append(hist[0].get('lp3') or 0.0)
        O.append(hist[0].get('ov') or 0.0)
        m.append(len(hist))
        pk.append(peak)
    if not sel:
        return out
    X = features_np(np.array(V, dtype=float)[:, ::-1], np.array(L, dtype=float)[:, None], np.array(O, dtype=float)[:, None],
                    np.array(m), np.array(pk))
    for n, v, p, streak in zip(sel, V, predictor.predict_logistic_np(model, X).tolist(), X[:, 0].tolist()):
        out[n] = _result(p, v[2::-1], int(streak))
    return out
