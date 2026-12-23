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

import boosting
import os

try:
    import numpy as np
except ImportError:          # sin numpy se usa la versión escalar (más lenta, mismo resultado)
    np = None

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
    """AUC por suma de rangos (con rangos promedio en los empates)."""
    if np is not None:
        sc, lb = np.asarray(scores, dtype=float), np.asarray(labels).astype(bool)
        n_pos = int(lb.sum())
        n_neg = len(lb) - n_pos
        if not n_pos or not n_neg:
            return None
        _, inv, cnt = np.unique(sc, return_inverse=True, return_counts=True)
        end = np.cumsum(cnt)
        avg = end - (cnt - 1) / 2.0                     # rango promedio (base 1) de cada valor distinto
        return float((avg[inv][lb].sum() - n_pos * (n_pos + 1) / 2.0) / (n_pos * n_neg))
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
# Señales adicionales que solo usan los modelos candidatos. Ventana fija de 7 meses (6 previos + el actual).
EXTRA_FEATURES = ['racha_vp', 'crec_lp3', 'crec_ov', 'max_lp3_rel', 'vp_prom3', 'lp3_sobre_ov', 'meses_creciendo']


def extra_features(vp_s, lp3_s, ov_s, req3):
    vp, lp3, ov = (([0.0] * 7 + [float(x or 0) for x in s])[-7:] for s in (vp_s, lp3_s, ov_s))
    streak = 0
    for v in reversed(vp):
        if v < 100:
            break
        streak += 1
    return [
        streak / 7.0,
        _clip(lp3[-1] / max(sum(lp3[-4:-1]) / 3.0, 50.0), 0, 3),
        _clip(ov[-1] / max(sum(ov[-4:-1]) / 3.0, 200.0), 0, 3),
        _clip(max(lp3) / (req3 if req3 > 0 else 1500.0), 0, 1.5),
        _clip(sum(vp[-3:]) / 300.0, 0, 3),
        _clip(lp3[-1] / max(ov[-1], 1.0), 0, 1),
        sum(1 for a, b in zip(lp3, lp3[1:]) if b > a) / 6.0,
    ]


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
    ] + extra_features(vp_s, lp3_s, ov_s, req3)


def train_logistic(X, y, l2=3.0, iters=30):
    if np is None:
        raise ImportError('numpy no instalado')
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
    if model.get('type') == 'gbm':
        return boosting.predict(model, x)
    z = model['w'][0]
    for wi, xi, mi, si in zip(model['w'][1:], x, model['mu'], model['sd']):
        z += wi * (xi - mi) / si
    return 1.0 / (1.0 + math.exp(-_clip(z, -30, 30)))


# ───────────────────────── Núcleo vectorizado (NumPy) ─────────────────────────
# Mismas fórmulas que las funciones escalares de arriba, sobre todos los afiliados a la vez.
# Las series van alineadas a la derecha (última columna = mes más reciente) con `m` = meses válidos.
_ERF = np.frompyfunc(math.erf, 1, 1) if np is not None else None


def _phi_np(z):
    return 0.5 * (1.0 + _ERF(z / _SQRT2).astype(float))


def _drift_np(tail, m):
    """Deriva y volatilidad por fila; `tail` (n, 7) alineada a la derecha."""
    w = tail.shape[1]
    diffs = np.diff(tail, axis=1)
    age = np.arange(w - 2, -1, -1)                       # 0 = diferencia más reciente
    n = np.clip(m - 1, 0, w - 1)
    valid = age[None, :] < n[:, None]
    d = np.where(valid, diffs, 0.0)
    wt = np.where(valid, 0.8 ** age, 0.0)
    nz = np.maximum(n, 1)
    v = (d * wt).sum(1) / np.where(n > 0, wt.sum(1), 1.0)
    mean = d.sum(1) / nz
    sig = np.sqrt((np.where(valid, d - mean[:, None], 0.0) ** 2).sum(1) / nz)
    sig = np.where(n == 1, np.abs(d[:, -1]) * 0.5, sig)
    return v, sig


def _active_np(tail, m):
    """(meses con VP >= 100, meses válidos) en los últimos 6."""
    t6 = tail[:, -6:]
    age = np.arange(t6.shape[1] - 1, -1, -1)
    n = np.minimum(m, 6)
    return ((t6 >= 100) & (age[None, :] < n[:, None])).sum(1), n


def _p_volume_np(cur, req, v, sig, k):
    """P(valor >= req en el cierre k) por fila; 1 donde no hay requisito."""
    if k <= 0:
        return np.where((req <= 0) | (cur >= req), 1.0, 0.0)
    out = np.ones(len(cur))
    i = np.flatnonzero(req > 0)
    if len(i):
        sd = np.maximum(sig[i], 0.04 * req[i]) * math.sqrt(k)
        out[i] = _phi_np((cur[i] + v[i] * k - req[i]) / sd)
    return out


def _p_vp_np(vp, cons, k):
    if k <= 0:
        return np.where(vp >= 100, 1.0, 0.0)
    return np.where(vp >= 100, 0.5 + 0.45 * cons, cons * 0.85)


class _Vol:
    """Volúmenes, derivas y consistencia de un grupo de filas."""

    def __init__(self, vp, lp3, ov, t_vp, t_lp3, t_ov, m):
        self.vp, self.lp3, self.ov = vp, lp3, ov
        self.t_vp, self.t_lp3, self.t_ov = t_vp, t_lp3, t_ov
        self.v3, self.s3 = _drift_np(t_lp3, m)
        self.vo, self.so = _drift_np(t_ov, m)
        self.ok, self.n6 = _active_np(t_vp, m)
        self.cons = (self.ok + 1.0) / (self.n6 + 2.0)

    def take(self, i):
        o = object.__new__(_Vol)
        for a, x in self.__dict__.items():
            setattr(o, a, x[i])
        return o

    def prob(self, rq_lp, rq3, rqo, k):
        p = np.where(rq_lp > 0, _p_vp_np(self.vp, self.cons, k), 1.0)
        p = p * _p_volume_np(self.lp3, rq3, self.v3, self.s3, k)
        return p * _p_volume_np(self.ov, rqo, self.vo, self.so, k)

    def extra(self, rq3):
        """Las EXTRA_FEATURES de todas las filas (mismas fórmulas que extra_features)."""
        vp, lp3, ov = (window(t, t.shape[1] - 1, 7) for t in (self.t_vp, self.t_lp3, self.t_ov))
        streak = np.cumprod(vp[:, ::-1] >= 100, axis=1).sum(1)
        return [
            streak / 7.0,
            np.clip(lp3[:, -1] / np.maximum(lp3[:, -4:-1].sum(1) / 3.0, 50.0), 0, 3),
            np.clip(ov[:, -1] / np.maximum(ov[:, -4:-1].sum(1) / 3.0, 200.0), 0, 3),
            np.clip(lp3.max(1) / np.where(rq3 > 0, rq3, 1500.0), 0, 1.5),
            np.clip(vp[:, -3:].sum(1) / 300.0, 0, 3),
            np.clip(lp3[:, -1] / np.maximum(ov[:, -1], 1.0), 0, 1),
            (np.diff(lp3, axis=1) > 0).sum(1) / 6.0,
        ]

    def features(self, rq_lp, rq3, rqo, peak, h):
        """Matriz (n, 23): FEATURE_NAMES (16, las del modelo base) seguidas de EXTRA_FEATURES."""
        prog3 = np.minimum(self.lp3 / np.where(rq3 > 0, rq3, 1500.0), 1.0)
        progo = np.minimum(self.ov / np.where(rqo > 0, rqo, 30000.0), 1.0)
        b3, bo = np.maximum(self.lp3, 50.0), np.maximum(self.ov, 200.0)
        f = lambda c: c.astype(float)
        return np.column_stack([
            prog3, progo, np.log1p(np.maximum(self.lp3, 0)) / 10.0, np.log1p(np.maximum(self.ov, 0)) / 14.0,
            f(self.vp >= 100), self.cons,
            np.clip(self.v3 / b3, -1, 1), np.clip(self.vo / bo, -1, 1), np.clip(self.s3 / b3, 0, 2),
            self.prob(rq_lp, rq3, rqo, h),
            np.minimum(self.vp, 300.0) / 300.0,
            f(peak == 0), f(peak == 1), f(peak == 2), f((peak >= 3) & (peak <= 5)),
            prog3 * f(peak >= 1),
        ] + self.extra(rq3))


def predict_logistic_np(model, X):
    """predict_logistic para una matriz completa (también evalúa el modelo de árboles)."""
    if model.get('type') == 'gbm':
        return boosting.predict_np(model, X)
    w, mu, sd = (np.asarray(model[k], dtype=float) for k in ('w', 'mu', 'sd'))
    c = min(len(w) - 1, len(mu), len(sd), X.shape[1])
    z = w[0] + ((X[:, :c] - mu[:c]) / sd[:c]) @ w[1:c + 1]
    return 1.0 / (1.0 + np.exp(-np.clip(z, -30, 30)))


def history_groups(dp_history, rank_by_id, min_len):
    """Agrupa el historial por número de meses en matrices cronológicas (n, meses).
    Devuelve [(índices en dp_history, vp, lp3, ov, orden de rango pagado, orden de HighRank)]."""
    order_of = {k: v['order'] for k, v in rank_by_id.items()}
    groups = {}
    for i, rec in enumerate(dp_history.values()):
        hist = rec.get('history') or []
        if len(hist) >= min_len:
            groups.setdefault(len(hist), []).append((i, rec, hist))
    out = []
    for n, items in groups.items():
        def mat(key):
            return np.array([[h.get(key) or 0.0 for h in hist] for _, _, hist in items], dtype=float)[:, ::-1]
        orders = np.array([[order_of.get(h.get('paidRank'), 0) for h in hist] for _, _, hist in items], dtype=int)[:, ::-1]
        out.append((np.array([i for i, _, _ in items]), mat('vp'), mat('lp3'), mat('ov'), orders,
                    np.array([order_of.get(rec.get('highestRank'), 0) for _, rec, _ in items], dtype=int)))
    return out


def window(M, t, w):
    """Últimas w columnas hasta el mes t incluido, rellenando con ceros a la izquierda."""
    a = M[:, max(0, t + 1 - w):t + 1]
    return a if a.shape[1] == w else np.hstack([np.zeros((len(a), w - a.shape[1])), a])


def _calibration_bins(ps, ys, edges, key, label):
    bins = []
    for lo, hi in edges:
        i = (ps >= lo) & (ps < hi)
        if i.any():
            bins.append({'range': label(lo, hi), 'n': int(i.sum()),
                         'predicted': round(float(ps[i].mean()) * 100, 1),
                         key: round(float(ys[i].mean()) * 100, 1)})
    return bins


def _eval_split(model, X, ys, peak, lp3, base_train):
    ps = predict_logistic_np(model, X)
    n = len(ys)
    r3 = lambda a: None if a is None else round(a, 3)
    out = {'n': n, 'baseRate': round(float(ys.sum()) / n * 100, 2)}
    out['auc'] = r3(_auc(ps, ys))
    out['brier'] = round(float(((ps - ys) ** 2).mean()), 4)
    out['brierNaive'] = round(float(((base_train - ys) ** 2).mean()), 4)
    out['aucBaselineLP3'] = r3(_auc(lp3, ys))
    sub = peak >= 1
    if sub.any():
        out['aucRankedOnly'] = r3(_auc(ps[sub], ys[sub]))
    # Lift del 10% superior
    top = np.argsort(-ps, kind='stable')[:max(1, n // 10)]
    tot_pos = float(ys.sum())
    out['top10pctCapturesAdvances'] = round(float(ys[top].sum()) / tot_pos * 100, 1) if tot_pos else None
    out['reliability'] = _calibration_bins(
        ps, ys, [(0, .03), (.03, .06), (.06, .1), (.1, .2), (.2, .35), (.35, 1.01)], 'observed',
        lambda lo, hi: f"{round(lo*100)}-{min(100, round(hi*100))}%")
    return out


# Candidatos para el modelo de ascenso. El primero es el de siempre y solo se reemplaza si otro lo supera.
CANDIDATES = (
    ('logistica', 'Logística (actual)', lambda X, y: train_logistic(X[:, :len(FEATURE_NAMES)], y)),
    ('logistica_ampliada', 'Logística con más señales', train_logistic),
    ('arboles', 'Árboles potenciados', lambda X, y: boosting.train(X, y)),
)


def select_model(X, y, ts):
    """Compara los candidatos en dos periodos posteriores distintos. Devuelve (clave, comparación).
    Un candidato entra solo si en AMBOS mejora el AUC (al menos 0.005) sin empeorar el Brier."""
    uniq = np.unique(ts)
    if len(uniq) < 3:
        return 'logistica', []
    a, b = uniq[max(1, int(len(uniq) * 0.4))], uniq[max(2, int(len(uniq) * 0.6))]
    folds = [(ts < a, (ts >= a) & (ts < b)), (ts < b, ts >= b)]
    if any(tr.sum() < 300 or te.sum() < 100 or not 0 < y[tr].sum() < tr.sum() for tr, te in folds):
        return 'logistica', []
    scores = {}
    for key, _name, fit in CANDIDATES:
        scores[key] = []
        for tr, te in folds:
            tr = boosting.sample(tr)                          # mismas filas para todos: comparación justa
            ps = predict_logistic_np(fit(X[tr], y[tr]), X[te])
            scores[key].append((_auc(ps, y[te]) or 0.5, float(((ps - y[te]) ** 2).mean())))
    ref = scores['logistica']
    passed = [k for k, v in scores.items() if k != 'logistica'
              and all(c[0] >= r[0] + 0.005 and c[1] <= r[1] for c, r in zip(v, ref))]
    best = max(passed, key=lambda k: scores[k][0][0]) if passed else 'logistica'   # se elige por el 1er periodo
    table = [{'key': k, 'name': n, 'auc': round(scores[k][1][0], 3), 'brier': round(scores[k][1][1], 4),
              'aucPrev': round(scores[k][0][0], 3), 'chosen': k == best} for k, n, _ in CANDIDATES]
    return best, table


def run_backtest(dp_history, rank_by_id, rank_by_order, groups=None):
    """
    Backtest cronologico con regresion logistica (requiere numpy).
    Para cada afiliado y mes t: features con datos <= t; y = nuevo pico de rango pagado en t+1..t+h.
    Validacion temporal: entrena con meses antiguos y mide en los mas recientes.
    """
    if np is None:
        return {'models': {}, 'metrics': {'note': 'numpy no instalado: se usa el modelo fisico sin calibrar'}}

    max_order = max(rank_by_order)
    req = np.zeros((max_order + 2, 3))
    for o, sp in rank_by_order.items():
        req[o] = (sp['req_lp'], sp['req_lvl3_glp'], sp['req_org_lp'])

    parts = {h: [] for h in BACKTEST_HORIZONS}
    for idx, VP, L3, OV, orders, hi_now in (groups or history_groups(dp_history, rank_by_id, 2)):
        n = VP.shape[1]
        if n < 8:
            continue
        peaks = np.maximum.accumulate(orders, axis=1)
        for t in range(3, n - 1):
            i = np.flatnonzero((hi_now <= peaks[:, -1]) & ~((VP[:, t] < 50) & (L3[:, t] <= 0))
                               & (peaks[:, t] < max_order))
            if not len(i):
                continue
            peak = peaks[i, t]
            rq = req[peak + 1]
            m = np.full(len(i), t + 1)
            vol = _Vol(VP[i, t], L3[i, t], OV[i, t], window(VP[i], t, 7), window(L3[i], t, 7), window(OV[i], t, 7), m)
            for h in BACKTEST_HORIZONS:
                if t + h > n - 1:
                    continue
                y = (orders[i, t + 1:t + 1 + h].max(1) > peak).astype(float)
                parts[h].append((idx[i], np.full(len(i), t), vol.features(rq[:, 0], rq[:, 1], rq[:, 2], peak, h), y, peak, vol.lp3))

    models, metrics = {}, {'horizons': {}}
    total = 0
    for h, ps in parts.items():
        if sum(len(p[3]) for p in ps) < 500:
            continue
        rec, ts, X, y, peak, lp3 = (np.concatenate([p[c] for p in ps]) for c in range(6))
        o = np.lexsort((ts, rec))                         # mismo orden que el recorrido por afiliado
        ts, X, y, peak, lp3 = ts[o], X[o], y[o], peak[o], lp3[o]
        total = max(total, len(y))
        uniq = np.unique(ts)
        cut = uniq[max(1, int(len(uniq) * 0.6))] if len(uniq) > 1 else uniq[0] + 1
        tr = ts < cut
        te = ~tr
        if tr.sum() < 300 or te.sum() < 100:
            tr, te = np.ones(len(y), bool), np.zeros(len(y), bool)
        best, comparison = select_model(X, y, ts)
        fit = next(f for k, _n, f in CANDIDATES if k == best)
        m_val = fit(X[tr], y[tr])
        metrics['horizons'][str(h)] = {
            'samples': len(y),
            'model': best,
            'comparison': comparison,
            'validation': _eval_split(m_val, X[te], y[te], peak[te], lp3[te], float(y[tr].mean())) if te.any() else None,
        }
        models[str(h)] = fit(X, y)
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


def empirical_rank_stats(dp_history, rank_specs, rank_by_id, groups=None):
    """Tasa mensual real de avance (nuevo pico) por rango objetivo y rareza de requisitos LP3/OV."""
    at_risk = {}
    ups = {}
    latest_lp3 = []
    latest_ov = []
    if np is not None:
        top = max(s['order'] for s in rank_specs) + 2
        ar_n, up_n = np.zeros(top, int), np.zeros(top, int)
        for _, VP, L3, OV, orders, _ in (groups or history_groups(dp_history, rank_by_id, 2)):
            prev = np.maximum.accumulate(orders, axis=1)[:, :-1]
            risk = (VP[:, :-1] >= 50) | (L3[:, :-1] > 0)
            ar_n += np.bincount(prev[risk] + 1, minlength=top)
            up_n += np.bincount(prev[risk & (orders[:, 1:] > prev)] + 1, minlength=top)
            act = VP[:, -1] >= 100
            latest_lp3 += L3[act, -1].tolist()
            latest_ov += OV[act, -1].tolist()
        at_risk, ups = dict(enumerate(ar_n.tolist())), dict(enumerate(up_n.tolist()))
        dp_history = {}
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

    return _finish_forecast(reqs, {str(h): round(final[h] * 100, 1) for h in HORIZONS}, median, p25, p75,
                            act, len(hist_chrono), structural_known)


def _finish_forecast(reqs, probability, median, p25, p75, act, n_hist, structural_known):
    """ETA, cuello de botella, complejidad y confianza a partir de los requisitos y la curva."""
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

    if structural_known and n_hist >= 6:
        conf = 'alta'
    elif n_hist >= 4:
        conf = 'media'
    else:
        conf = 'baja'
    if not structural_known:
        conf = 'baja' if conf == 'media' else ('media' if conf == 'alta' else conf)

    return {
        'probability': probability,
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


# ───────────────────────── Forecast por lotes (NumPy) ─────────────────────────
def forecast_batch(jobs, cfg, models):
    """
    Igual que forecast_affiliate, para muchos afiliados a la vez. Cada job es un dict:
      aff, spec (rango objetivo), legs (piernas válidas para ese objetivo), hidden, structural, hist (cronológico),
      requal (spec o None), peak (orden del pico actual), light (True = solo hace falta `probability`).
    """
    N = len(jobs)
    if not N:
        return []
    hold = cfg.get('holdProbability', 0.95)
    num = lambda key: np.array([float(j['aff'].get(key) or 0) for j in jobs])
    vp, lp3, ov = num('vp'), num('lp3'), num('ov')

    # Series: hasta 6 meses de historial + el valor actual, alineadas a la derecha
    seen, rows, idx = {}, [], np.empty(N, int)
    for n, j in enumerate(jobs):
        h = j['hist']
        r = seen.get(id(h))
        if r is None:
            r = seen[id(h)] = len(rows)
            tail = h[-6:]
            pad = [0.0] * (6 - len(tail))
            rows.append((pad + [x['vp'] or 0.0 for x in tail], pad + [x['lp3'] or 0.0 for x in tail],
                         pad + [x['ov'] or 0.0 for x in tail], len(tail)))
        idx[n] = r
    tails = [np.column_stack([np.array([r[c] for r in rows], dtype=float).reshape(len(rows), 6)[idx], cur])
             for c, cur in ((0, vp), (1, lp3), (2, ov))]
    m = np.array([r[3] for r in rows], int)[idx] + 1
    vol = _Vol(vp, lp3, ov, *tails, m)

    growth = np.where(lp3 > 0, vol.v3 / np.where(lp3 > 0, lp3, 1.0), 0.0)
    act = np.clip(0.6 + 0.8 * (vol.ok / vol.n6) + np.clip(growth, -0.2, 0.3), 0.5, 1.6)

    spec_col = lambda key: np.array([j['spec'][key] for j in jobs], dtype=float)
    rq_lp, rq3, rqo = spec_col('req_lp'), spec_col('req_lvl3_glp'), spec_col('req_org_lp')
    r_front, r_tot, r_legs = spec_col('req_frontline_enrolled'), spec_col('req_total_enrolled'), spec_col('req_legs_count')
    known = np.array([bool(j['structural']) for j in jobs])
    hidden = np.array([bool(j['hidden']) for j in jobs])

    # Requisitos de conteo: (clave, etiqueta, tiene, necesita, tasa, complejidad)
    cf, ct, cl = cfg.get('frontline_enrolled', {}), cfg.get('total_enrolled', {}), cfg.get('legs', {})
    legs = np.array([float(j['legs']) for j in jobs])
    legs = np.where(hidden & (r_legs > 0), np.minimum(legs, r_legs - 1), legs)
    leg_rate = np.array([_leg_rate(cfg, j['spec']['req_legs_rank']) if j['spec']['req_legs_count'] > 0 else 0.0 for j in jobs])
    counts = [
        ('front', num('frontlineEnrolled'), r_front, cf.get('ratePerMonth', 0.45) * act, cf.get('complexity', 3)),
        ('enrolled', num('enrolled'), r_tot, ct.get('ratePerMonth', 0.6) * act, ct.get('complexity', 3)),
        ('legs', legs, r_legs, leg_rate * act, cl.get('complexity', 5)),
        ('hidden', np.zeros(N), np.where(hidden & (r_legs <= 0), 1.0, 0.0), 0.25 * act, 4),
    ]

    def p_count_all(have, need, rate):
        """(N, MAX_K+1): P(conteo >= need en cada cierre)."""
        out = np.ones((N, MAX_K + 1))
        met = (need > 0) & (have >= need)
        out[met, 1:] = hold
        i = np.flatnonzero((need > 0) & (have < need))
        if len(i):
            u = np.ceil(need[i] - have[i]).astype(int)[:, None]
            lam = np.maximum(rate[i], 1e-6)[:, None] * np.arange(MAX_K + 1)
            term = np.exp(-lam)
            cdf = term.copy()
            for j in range(1, int(u.max())):
                term = term * lam / j
                cdf += np.where(j < u, term, 0.0)
            p = np.clip(1.0 - cdf, 0.0, 1.0)
            p[:, 0] = 0.0
            out[i] = p
        return out

    struct = np.ones((N, MAX_K + 1))
    for _, have, need, rate, _cx in counts:
        struct *= p_count_all(have, np.where(known, need, 0.0), rate)

    rq = None
    ri = np.array([n for n, j in enumerate(jobs) if j['requal'] is not None], int)
    if len(ri):
        sub = vol.take(ri)
        q = [np.array([jobs[n]['requal'][key] for n in ri], dtype=float) for key in ('req_lp', 'req_lvl3_glp', 'req_org_lp')]
        rq = np.ones((N, MAX_K + 1))
        rq[ri] = np.column_stack([sub.prob(*q, k) for k in range(MAX_K + 1)])

    calibrated = bool(models) and all(h in models for h in ('1', '3', '6'))
    ks = (0,) if calibrated else range(MAX_K + 1)
    groups = ((r_front > 1) | (r_tot > 1)).astype(int) + (r_legs > 0)
    joint = np.column_stack([
        vol.prob(rq_lp, rq3, rqo, k) * np.where(known, struct[:, k], 0.5 ** groups if k > 0 else 0.0) for k in ks])
    if rq is not None:
        joint *= rq[:, :joint.shape[1]]
    if calibrated:
        peak = np.array([j['peak'] if j['peak'] is not None else j['spec']['order'] - 1 for j in jobs])
        p1, p3, p6 = (predict_logistic_np(models[str(h)], vol.features(rq_lp, rq3, rqo, peak, h)) for h in (1, 3, 6))
        p3 = np.maximum(p3, p1)
        p6 = np.maximum(p6, p3)
        h1, h3, h6 = (-np.log(np.maximum(1e-9, 1.0 - np.minimum(p, 0.995))) for p in (p1, p3, p6))
        final = np.empty((N, MAX_K + 1))
        final[:, 0] = joint[:, 0]
        expo = cfg.get('structureExponent', 0.5)
        for k in range(1, MAX_K + 1):
            if k <= 3:
                c = h1 + (h3 - h1) * (k - 1) / 2.0
            elif k <= 6:
                c = h3 + (h6 - h3) * (k - 3) / 3.0
            else:
                c = h6 + (h6 - h3) / 3.0 * (k - 6)
            f = np.minimum(0.99, 1.0 - np.exp(-c)) * struct[:, k] ** expo
            if rq is not None:
                f = f * rq[:, k] ** expo
            final[:, k] = np.clip(f, 0.0, 0.99)
    else:
        final = np.minimum(0.99, joint)
    final = np.maximum.accumulate(final, axis=1)

    def first_k(thr):
        hit = final >= thr
        return np.where(hit.any(1), hit.argmax(1), -1).tolist()

    medians, p25s, p75s = first_k(0.5), first_k(0.25), first_k(0.75)
    probs = (final[:, list(HORIZONS)] * 100).tolist()
    act_l, v3_l, vo_l = act.tolist(), vol.v3.tolist(), vol.vo.tolist()
    vp_l, lp3_l, ov_l = vp.tolist(), lp3.tolist(), ov.tolist()
    counts_l = [(key, have.tolist(), rate.tolist(), cx) for key, have, _need, rate, cx in counts]
    hkeys = [str(h) for h in HORIZONS]
    none = lambda k: None if k < 0 else k

    out = []
    for n, j in enumerate(jobs):
        prob = {h: round(p, 1) for h, p in zip(hkeys, probs[n])}
        if j.get('light'):
            out.append({'probability': prob})
            continue
        spec, reqs = j['spec'], []

        def add(key, label, current, required, months, cx, unit):
            met = current >= required
            reqs.append({
                'key': key, 'label': label, 'current': round(current, 1), 'required': required,
                'gap': 0 if met else round(required - current, 1), 'met': met, 'unit': unit,
                'monthsNeeded': None if met or months is None else round(months, 1),
                'complexity': 1 if met else cx,
            })

        if spec['req_lp'] > 0:
            add('vp', 'VP personal', vp_l[n], spec['req_lp'], 0.5, 1, 'LP')
        for key, label, cur, req, v in (('lp3', 'LP 3 niveles', lp3_l[n], spec['req_lvl3_glp'], v3_l[n]),
                                        ('ov', 'OV organizacional', ov_l[n], spec['req_org_lp'], vo_l[n])):
            if req > 0:
                months = (req - cur) / v if cur < req and v > 0 else None
                add(key, label, cur, req, months, _complexity_from_months(months), 'LP')
        if j['structural']:
            hid = bool(j['hidden'])
            for key, have, rate, cx in counts_l:
                if key == 'front':
                    need, label = spec['req_frontline_enrolled'], cf.get('label', 'Inscritos frontales')
                elif key == 'enrolled':
                    need, label = spec['req_total_enrolled'], ct.get('label', 'Inscritos totales')
                elif key == 'legs':
                    need = spec['req_legs_count']
                    label = (f"Piernas independientes {RANK_ES.get(spec['req_legs_rank'], spec['req_legs_rank'])}"
                             + (' (no verificadas)' if hid else ''))
                else:
                    need = 1 if hid and spec['req_legs_count'] <= 0 else 0
                    label = 'Requisito no visible en el reporte (confirmar)'
                if need > 0:
                    add(key, label, have[n], need, (need - have[n]) / max(rate[n], 1e-6), cx, 'u')

        n_hist = len(j['hist'])
        out.append(_finish_forecast(reqs, prob, none(medians[n]), none(p25s[n]), none(p75s[n]),
                                    act_l[n], n_hist, bool(j['structural'])))
    return out
