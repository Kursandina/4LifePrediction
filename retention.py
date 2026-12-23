"""
Predicciones de permanencia, sobre el mismo historial de 12 meses (Distributor Performance):
  risk3  — activo el último mes cerrado: probabilidad de bajar de 100 VP en alguno de los 3 meses siguientes.
  react3 — inactivo que estuvo activo antes: probabilidad de volver a 100 VP en alguno de los 3 meses siguientes.
  stay3 / stay6 — recién iniciado (primer volumen hace 3 meses o menos): probabilidad de estar activo a los 3 / 6 meses.
Cada muestra usa solo meses anteriores al que se predice. La validación entrena con el pasado y mide después; si la
ventana de 12 meses no alcanza para eso (p. ej. stay6), se mide con personas apartadas, que es menos exigente.
"""
import churn
import predictor
from predictor import np

TARGETS = {'risk3': 3, 'react3': 3, 'stay3': 3, 'stay6': 6}      # objetivo -> meses hacia adelante
MIN_SAMPLES = 300


def _cohort(kind, V, t):
    """(filas que entran en la cohorte con datos hasta t-1, columnas extra)."""
    before = V[:, :t]
    if kind == 'risk3':
        return np.flatnonzero(before[:, -1] >= 100), []
    if kind == 'react3':
        i = np.flatnonzero((before[:, -1] < 100) & (before >= 100).any(1))
        a = before[i] >= 100
        since = a[:, ::-1].argmax(1)                             # meses desde la última vez activo
        return i, [since.astype(float), np.log1p(before[i].max(1))]
    started = before > 0
    first = started.argmax(1)
    age = t - 1 - first
    # "nuevo": al menos dos meses sin volumen antes de empezar dentro de la ventana
    i = np.flatnonzero(started.any(1) & (first >= 2) & (age <= 2))
    return i, [age[i].astype(float)]


def _features(V, L, O, peaks, i, t, extra):
    X = churn.features_np(V[i, :t], L[i, :t], O[i, :t], np.full(len(i), t), peaks[i, t - 1])
    return np.column_stack([X] + extra) if extra else X


def _label(kind, V, i, t, h):
    if kind == 'risk3':
        return (V[i, t:t + h] < 100).any(1)
    if kind == 'react3':
        return (V[i, t:t + h] >= 100).any(1)
    return V[i, t + h - 1] >= 100


def _score(X, y, tr, te):
    if tr.sum() < MIN_SAMPLES or te.sum() < 100 or not 0 < y[tr].sum() < tr.sum():
        return None
    ps, ys = predictor.predict_logistic_np(predictor.train_logistic(X[tr], y[tr]), X[te]), y[te]
    auc = predictor._auc(ps, ys)
    return {'validationN': int(te.sum()), 'baseRate': round(float(ys.mean()) * 100, 1),
            'auc': None if auc is None else round(auc, 3), 'brier': round(float(((ps - ys) ** 2).mean()), 4),
            'brierNaive': round(float(((float(y[tr].mean()) - ys) ** 2).mean()), 4)}


def _validate(X, y, ts, who, h):
    uniq = np.unique(ts)
    if len(uniq) >= 2:
        cut = uniq[int(len(uniq) * 0.65)]
        res = _score(X, y, ts + h - 1 < cut, ts >= cut)          # el entrenamiento no ve meses de la prueba
        if res:
            return dict(res, method='meses')
    held = who % 3 == 0                                          # una persona queda entera de un lado
    res = _score(X, y, ~held, held)
    return dict(res, method='personas') if res else None


def train(groups):
    """{'models': {objetivo: modelo}, 'metrics': {objetivo: {...}}} a partir de predictor.history_groups."""
    out = {'models': {}, 'metrics': {}}
    if np is None:
        return out
    for kind, h in TARGETS.items():
        parts = []
        for idx, V, L, O, orders, _hi in groups:
            peaks = np.maximum.accumulate(orders, axis=1)
            for t in range(3, V.shape[1] - h + 1):
                i, extra = _cohort(kind, V, t)
                if len(i):
                    parts.append((_features(V, L, O, peaks, i, t, extra), _label(kind, V, i, t, h).astype(float),
                                  np.full(len(i), t), idx[i]))
        if not parts:
            continue
        X, y, ts, who = (np.concatenate([p[c] for p in parts]) for c in range(4))
        if len(y) < MIN_SAMPLES or not 0 < y.sum() < len(y):
            continue
        out['models'][kind] = predictor.train_logistic(X, y)
        out['metrics'][kind] = {'samples': int(len(y)), **(_validate(X, y, ts, who, h) or {})}
    return out


def predict(models, dp_history, groups):
    """{id: {objetivo: probabilidad %}} para los meses que siguen al último cerrado."""
    out = {}
    if np is None or not models:
        return out
    ids = list(dp_history)
    for idx, V, L, O, orders, _hi in groups:
        peaks = np.maximum.accumulate(orders, axis=1)
        t = V.shape[1]
        for kind, model in models.items():
            i, extra = _cohort(kind, V, t)
            if not len(i):
                continue
            ps = predictor.predict_logistic_np(model, _features(V, L, O, peaks, i, t, extra))
            for row, p in zip(i.tolist(), ps.tolist()):
                out.setdefault(ids[idx[row]], {})[kind] = round(p * 100, 1)
    return out
