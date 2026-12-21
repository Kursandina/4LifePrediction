"""
tools/build_geo.py — Convierte GeoJSON de divisiones (departamentos/estados/provincias) al formato de mapa de la app:
  {"viewBox":[W,H], "capital":"<codigo o ''>", "depts":[{"code","name","d","cx","cy","aliases":[...]}]}

Uso:  python tools/build_geo.py <carpeta con ventanaLow.json de @amcharts/amcharts4-geodata> [salida=data/geo]
Fuente de las fronteras: amCharts geodata (basado en Natural Earth), licencia "linkware": se debe conservar la
atribución (ver data/geo/LICENSE-amcharts.md). Para otro origen, adapta CONFIG.
"""
import json
import math
import os
import sys

WIDTH = 600
EPS = 0.6            # tolerancia de simplificación (px del viewBox)
MIN_RING_AREA = 3.0  # px² mínimos para dibujar un anillo
# país -> (archivo de entrada, prefijo de id válido, ids a excluir, id de la capital, alias {código: [nombres]})
CONFIG = {
    've': ('venezuelaLow.json', 'VE-', set(), 'VE-A', {'VE-A': ['Caracas', 'Capital', 'Distrito Capital'], 'VE-X': ['La Guaira'],
                                                       'VE-W': ['Dependencias Federales']}),
    'gt': ('guatemalaLow.json', 'GT-', set(), 'GT-GU', {'GT-GU': ['Ciudad de Guatemala']}),
    'hn': ('hondurasLow.json', 'HN-', set(), 'HN-FM', {'HN-FM': ['Tegucigalpa']}),
    'sv': ('elSalvadorLow.json', 'SV-', set(), 'SV-SS', {'SV-Ah': ['Ahuachapan']}),
    'ni': ('nicaraguaLow.json', 'NI-', {'NI-LKN', 'NI-LKM'}, 'NI-MN', {'NI-AN': ['RACCN', 'Atlantico Norte', 'Caribe Norte'],
                                                                      'NI-AS': ['RACCS', 'Atlantico Sur', 'Caribe Sur']}),
    'cr': ('costaRicaLow.json', 'CR-', {'CR-LA'}, 'CR-SJ', {}),
    'pa': ('panamaLow.json', 'PA-', set(), 'PA-8', {'PA-8': ['Ciudad de Panama', 'Panama'], 'PA-KY': ['Kuna Yala', 'San Blas'],
                                                    'PA-NB': ['Ngobe Bugle'], 'PA-EM': ['Embera']}),
    'bz': ('belizeLow.json', 'BZ-', set(), '', {}),
    'br': ('brazilLow.json', 'BR-', set(), 'BR-DF', {}),
}


def rdp(pts, eps):
    """Ramer–Douglas–Peucker (iterativo) para aligerar los trazos sin deformar la silueta."""
    if len(pts) < 4:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        norm = math.hypot(dx, dy) or 1e-9
        idx, dmax = -1, 0.0
        for i in range(a + 1, b):
            d = abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / norm
            if d > dmax:
                idx, dmax = i, d
        if dmax > eps:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]


def simplify_ring(pts, eps):
    """Un anillo cerrado tiene inicio = fin (RDP no funciona): se parte en el punto más lejano del inicio."""
    if len(pts) < 5:
        return pts
    m = max(range(1, len(pts) - 1), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
    return rdp(pts[:m + 1], eps)[:-1] + rdp(pts[m:], eps)


def rings_of(geom):
    if geom['type'] == 'Polygon':
        return [geom['coordinates']]
    return geom['coordinates']          # MultiPolygon: lista de polígonos (cada uno, lista de anillos)


# Regiones que juntan varios países en un solo mapa (misma proyección): región -> países miembros
GROUPS = {
    'ca': ['gt', 'hn', 'sv', 'ni', 'cr', 'pa', 'bz'],     # Centroamérica
}


def build(code, src_dir, out_dir):
    members = GROUPS.get(code, [code])
    feats, aliases, capital = [], {}, ''
    for m in members:
        fname, prefix, skip, cap, al = CONFIG[m]
        gj = json.load(open(os.path.join(src_dir, fname), encoding='utf-8'))
        feats += [f for f in gj['features'] if str(f['properties']['id']).startswith(prefix) and f['properties']['id'] not in skip]
        aliases.update(al)
        capital = capital or (cap if code not in GROUPS else '')   # una región no resalta una sola capital
    pts = [pt for f in feats for poly in rings_of(f['geometry']) for ring in poly for pt in ring]
    lon0, lon1 = min(p[0] for p in pts), max(p[0] for p in pts)
    lat0, lat1 = min(p[1] for p in pts), max(p[1] for p in pts)
    k = math.cos(math.radians((lat0 + lat1) / 2))
    scale = WIDTH / ((lon1 - lon0) * k)
    height = round((lat1 - lat0) * scale)

    def proj(p):
        return ((p[0] - lon0) * k * scale, (lat1 - p[1]) * scale)

    depts = []
    for f in feats:
        d_parts, best, best_area = [], None, -1
        for poly in rings_of(f['geometry']):
            for ri, ring in enumerate(poly):
                xy = [proj(p) for p in ring]
                a = abs(sum(xy[i][0] * xy[i + 1][1] - xy[i + 1][0] * xy[i][1] for i in range(len(xy) - 1))) / 2
                if ri == 0 and a > best_area:
                    best_area, best = a, xy
                if a < MIN_RING_AREA:           # islotes minúsculos: no se ven y pesan
                    continue
                xy = simplify_ring(xy, EPS)
                if len(xy) < 4:
                    continue
                d_parts.append('M' + 'L'.join(f'{x:.0f},{y:.0f}' if EPS >= 1 else f'{x:.1f},{y:.1f}' for x, y in xy) + 'Z')
        # centroide del anillo exterior más grande
        A = cx = cy = 0.0
        for i in range(len(best) - 1):
            cr = best[i][0] * best[i + 1][1] - best[i + 1][0] * best[i][1]
            A += cr
            cx += (best[i][0] + best[i + 1][0]) * cr
            cy += (best[i][1] + best[i + 1][1]) * cr
        if abs(A) < 1e-9:
            cx = sum(p[0] for p in best) / len(best)
            cy = sum(p[1] for p in best) / len(best)
        else:
            cx, cy = cx / (3 * A), cy / (3 * A)
        cid = f['properties']['id']
        depts.append({'code': cid, 'name': f['properties']['name'], 'd': ''.join(d_parts),
                      'cx': round(cx, 1), 'cy': round(cy, 1), 'aliases': aliases.get(cid, [])})
    out = {'viewBox': [WIDTH, height], 'capital': capital, 'source': 'amCharts geodata / Natural Earth', 'depts': depts}
    path = os.path.join(out_dir, f'{code}.json')
    with open(path, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    return path, len(depts), os.path.getsize(path)


if __name__ == '__main__':
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'geo')
    os.makedirs(out, exist_ok=True)
    members = {m for g in GROUPS.values() for m in g}
    for c in [c for c in CONFIG if c not in members] + list(GROUPS):
        print(c, *build(c, src, out))
