"""Árboles potenciados (pérdida logística) en NumPy: candidato a reemplazar la regresión logística del modelo de
ascenso. Sin dependencias nuevas; el modelo es un dict pequeño que viaja en el dataset."""
import math

try:
    import numpy as np
except ImportError:                                   # pragma: no cover
    np = None

DEPTH = 3
MAX_ROWS = 40000                                      # muestra al azar para que entrenar siga siendo rápido
NO_SPLIT = 1e300                                      # umbral que manda todo a la izquierda (JSON no admite inf)


def sample(mask_or_n, rows=MAX_ROWS):
    """Índices de como máximo `rows` filas, al azar y siempre los mismos (conserva la proporción de positivos)."""
    idx = np.flatnonzero(mask_or_n) if not isinstance(mask_or_n, int) else np.arange(mask_or_n)
    return idx if len(idx) <= rows else np.sort(np.random.RandomState(0).choice(idx, rows, replace=False))


def train(X, y, rounds=60, lr=0.08, l2=3.0, min_leaf=60, bins=32):
    X, y = np.asarray(X, float), np.asarray(y, float)
    keep = sample(len(y))
    X, y = X[keep], y[keep]
    n, d = X.shape
    edges = [np.unique(np.quantile(X[:, f], np.linspace(0, 1, bins + 1)[1:-1])) for f in range(d)]
    B = np.column_stack([np.searchsorted(edges[f], X[:, f], side='left') for f in range(d)])
    base = float(np.clip(y.mean(), 1e-6, 1 - 1e-6))
    base = math.log(base / (1 - base))
    F = np.full(n, base)
    inner, leaves = 2 ** DEPTH - 1, 2 ** DEPTH
    trees = []
    for _ in range(rounds):
        p = 1.0 / (1.0 + np.exp(-np.clip(F, -30, 30)))
        g, h = p - y, p * (1 - p)
        feat, thr = [0] * inner, [NO_SPLIT] * inner
        node = np.zeros(n, int)
        for level in range(DEPTH):
            for k in range(2 ** level - 1, 2 ** (level + 1) - 1):
                idx = np.flatnonzero(node == k)
                best, cut = 1e-9, None
                if len(idx) >= 2 * min_leaf:
                    G, H = g[idx].sum(), h[idx].sum()
                    for f in range(d):
                        size = len(edges[f]) + 1
                        if size < 2:
                            continue
                        b = B[idx, f]
                        cg = np.cumsum(np.bincount(b, g[idx], size))[:-1]
                        ch = np.cumsum(np.bincount(b, h[idx], size))[:-1]
                        cn = np.cumsum(np.bincount(b, minlength=size))[:-1]
                        gain = cg ** 2 / (ch + l2) + (G - cg) ** 2 / (H - ch + l2) - G ** 2 / (H + l2)
                        gain[(cn < min_leaf) | (len(idx) - cn < min_leaf)] = -1
                        j = int(gain.argmax())
                        if gain[j] > best:
                            best, cut = gain[j], (f, j)
                if cut:
                    feat[k], thr[k] = cut[0], float(edges[cut[0]][cut[1]])
            right = X[np.arange(n), np.array(feat)[node]] > np.array(thr)[node]
            node = 2 * node + 1 + right
        leaf = node - inner
        G, H = np.bincount(leaf, g, leaves), np.bincount(leaf, h, leaves)
        value = -lr * G / (H + l2)
        F += value[leaf]
        trees.append([feat, thr, [round(float(v), 6) for v in value]])
    return {'type': 'gbm', 'base': base, 'trees': trees}


def predict_np(model, X):
    X = np.asarray(X, float)
    n = len(X)
    z = np.full(n, model['base'])
    rows, inner = np.arange(n), 2 ** DEPTH - 1
    for feat, thr, value in model['trees']:
        feat, thr = np.array(feat), np.array(thr)
        node = np.zeros(n, int)
        for _ in range(DEPTH):
            node = 2 * node + 1 + (X[rows, feat[node]] > thr[node])
        z += np.array(value)[node - inner]
    return 1.0 / (1.0 + np.exp(-np.clip(z, -30, 30)))


def predict(model, x):
    """Un solo caso, sin NumPy."""
    z = model['base']
    for feat, thr, value in model['trees']:
        node = 0
        for _ in range(DEPTH):
            node = 2 * node + 1 + (x[feat[node]] > thr[node])
        z += value[node - (2 ** DEPTH - 1)]
    return 1.0 / (1.0 + math.exp(-max(-30, min(30, z))))
