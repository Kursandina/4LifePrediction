"""
mailer.py — Automatización de correos de 4Life Predict.

Seguridad por diseño:
  * Por defecto NUNCA envía: `liveSendEnabled` es false y todo se queda en simulación (dry-run).
  * La contraseña SMTP no se guarda en ningún archivo: se lee de la variable de entorno
    indicada en `smtp.passwordEnv` (por defecto FOURLIFE_SMTP_PASSWORD).
  * Límites por ejecución y por día, pausa entre envíos y "cooldown" por afiliado/campaña.
  * Lista de bajas (opt-out) y cabecera List-Unsubscribe.
  * Todo valor proveniente de los reportes se escapa antes de entrar al HTML.

Campañas (`kind`):
  avance             Afiliados con probabilidad real de subir de rango (checklist + tiempo + complejidad)
  cierre_mes         Recordatorio de cierre: les falta VP o están a 1 cierre de calificar
  retencion          Caída de VP respecto al mes anterior (llamada/mail preventivo)
  digest_matriculador Resumen al matriculador con su equipo cercano a avanzar
"""

import csv
import html
import json
import os
import re
import smtplib
import ssl
import time
from datetime import timedelta

import clock
from email.message import EmailMessage
from email.utils import formataddr, make_msgid

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
import storage
DATA_DIR = storage.data_dir()
CONFIG_DIR = os.path.join(BASE_DIR, 'config')
DATASET_FILE = os.path.join(DATA_DIR, 'dataset.json')   # Colombia; ver _dataset_path() para el país actual


def _dataset_path():
    import countries
    return DATASET_FILE if countries.current() == countries.LEGACY else countries.dataset_file()
CONTACTS_FILE = os.path.join(DATA_DIR, 'contacts.csv')
LOG_FILE = os.path.join(DATA_DIR, 'email_log.jsonl')
CONFIG_FILE = os.path.join(CONFIG_DIR, 'email_config.json')

EMAIL_RE = re.compile(r'^[^@\s,;<>"]+@[^@\s,;<>"]+\.[A-Za-z]{2,}$')

KINDS = {
    'avance': 'Avance de rango',
    'cierre_mes': 'Recordatorio de cierre de mes',
    'retencion': 'Alerta de retención',
    'digest_matriculador': 'Resumen para el matriculador',
}

DEFAULT_CONFIG = {
    'smtp': {'host': 'smtp.gmail.com', 'port': 587, 'security': 'starttls',
             'username': '', 'passwordEnv': 'FOURLIFE_SMTP_PASSWORD'},
    'from': {'name': 'Equipo 4Life Predict', 'email': ''},
    'replyTo': '',
    'unsubscribeEmail': '',
    'liveSendEnabled': False,
    'showProbabilityToAffiliate': False,
    'limits': {'maxPerRun': 50, 'maxPerDay': 200, 'secondsBetween': 2.0, 'cooldownDays': 7},
    'segments': {
        'avance': {'minProbability3m': 40, 'includeBelowHighRank': False},
        'cierre_mes': {'maxDaysLeft': 7, 'minProbability3m': 20},
        'retencion': {'minPreviousVP': 100, 'dropBelowVP': 80},
        'digest_matriculador': {'minProbability3m': 25, 'minTeamSize': 1},
    },
    'schedule': {'enabled': False, 'time': '09:00', 'daysOfMonth': [20, 25, 28],
                 'kinds': ['avance', 'cierre_mes'], 'processImportFirst': True},
}


# ───────────────────────── Config / contactos / log ─────────────────────────
def _deep_merge(base, over):
    out = dict(base)
    for k, v in (over or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _deep_merge(out[k], v)
        else:
            out[k] = v
    return out


def load_config():
    cfg = DEFAULT_CONFIG
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            cfg = _deep_merge(DEFAULT_CONFIG, json.load(f))
    except FileNotFoundError:
        pass
    except Exception as e:  # JSON dañado: no enviar nada hasta corregirlo
        cfg = _deep_merge(DEFAULT_CONFIG, {})
        cfg['_error'] = f'email_config.json inválido: {e}'
    return cfg


def save_config(partial):
    """Guarda solo claves permitidas (nunca contraseñas)."""
    allowed_top = {'smtp', 'from', 'replyTo', 'unsubscribeEmail', 'liveSendEnabled',
                   'showProbabilityToAffiliate', 'limits', 'segments', 'schedule'}
    cur = load_config()
    cur.pop('_error', None)
    clean = {k: v for k, v in (partial or {}).items() if k in allowed_top}
    if isinstance(clean.get('smtp'), dict):
        clean['smtp'] = {k: v for k, v in clean['smtp'].items()
                         if k in ('host', 'port', 'security', 'username', 'passwordEnv')}
        if 'port' in clean['smtp']:
            clean['smtp']['port'] = int(clean['smtp']['port'])
        if clean['smtp'].get('security') not in (None, 'starttls', 'ssl', 'none'):
            raise ValueError('smtp.security debe ser starttls, ssl o none')
    merged = _deep_merge(cur, clean)
    os.makedirs(CONFIG_DIR, exist_ok=True)
    with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)
    return merged


def _norm_id(v):
    s = str(v or '').strip()
    if re.fullmatch(r'\d+(\.0+)?', s):
        s = str(int(float(s)))
    return s


def load_contacts():
    contacts = {}
    if not os.path.exists(CONTACTS_FILE):
        return contacts
    with open(CONTACTS_FILE, 'r', encoding='utf-8-sig', newline='') as f:
        for row in csv.DictReader(f):
            r = {(k or '').strip().lower(): (v or '').strip() for k, v in row.items()}
            cid = _norm_id(r.get('id') or r.get('distid') or r.get('distributor id'))
            if not cid:
                continue
            contacts[cid] = {
                'email': (r.get('email') or r.get('correo') or '').lower(),
                'optout': r.get('optout', '').lower() in ('1', 'true', 'si', 'sí', 'yes', 'x'),
            }
    return contacts


def save_contacts(contacts):
    os.makedirs(DATA_DIR, exist_ok=True)
    with open(CONTACTS_FILE, 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f)
        w.writerow(['id', 'email', 'optout'])
        for cid, c in sorted(contacts.items()):
            w.writerow([cid, c.get('email', ''), '1' if c.get('optout') else ''])


def import_contacts_csv(text):
    """Fusiona un CSV pegado/subido (id,email[,optout]). Devuelve resumen."""
    text = text.lstrip('﻿')
    if len(text) > 5_000_000:
        raise ValueError('Archivo de contactos demasiado grande (>5 MB)')
    sample = text[:2000]
    delim = ';' if sample.count(';') > sample.count(',') else ','
    reader = csv.DictReader(text.splitlines(), delimiter=delim)
    cur = load_contacts()
    added = updated = invalid = 0
    for row in reader:
        r = {(k or '').strip().lower(): (v or '').strip() for k, v in row.items()}
        cid = _norm_id(r.get('id') or r.get('distid') or r.get('distributor id'))
        email = (r.get('email') or r.get('correo') or '').lower()
        if not cid:
            continue
        if email and not EMAIL_RE.match(email):
            invalid += 1
            continue
        opt = r.get('optout', '').lower() in ('1', 'true', 'si', 'sí', 'yes', 'x')
        if cid in cur:
            updated += 1
        else:
            added += 1
        prev = cur.get(cid, {})
        cur[cid] = {'email': email or prev.get('email', ''), 'optout': opt or prev.get('optout', False)}
    save_contacts(cur)
    return {'added': added, 'updated': updated, 'invalid': invalid, 'total': len(cur)}


def set_optout(aff_id, value=True):
    cur = load_contacts()
    cid = _norm_id(aff_id)
    c = cur.get(cid, {'email': '', 'optout': False})
    c['optout'] = bool(value)
    cur[cid] = c
    save_contacts(cur)


def read_log(limit=200):
    rows = []
    if not os.path.exists(LOG_FILE):
        return rows
    with open(LOG_FILE, 'r', encoding='utf-8') as f:
        for line in f:
            try:
                rows.append(json.loads(line))
            except Exception:
                pass
    return rows[-limit:] if limit else rows


def _append_log(entry):
    os.makedirs(DATA_DIR, exist_ok=True)
    with open(LOG_FILE, 'a', encoding='utf-8') as f:
        f.write(json.dumps(entry, ensure_ascii=False) + '\n')


_dataset_cache = {'mtime': 0, 'data': None}


def load_dataset():
    path = _dataset_path()
    if not os.path.exists(path):
        raise FileNotFoundError('Aún no hay dataset: procesa los reportes primero.')
    mt = (path, os.path.getmtime(path))
    if _dataset_cache['data'] is None or _dataset_cache['mtime'] != mt:
        import processor
        with open(path, 'r', encoding='utf-8') as f:
            _dataset_cache['data'] = processor.hydrate_dataset(json.load(f))
        _dataset_cache['mtime'] = mt
    return _dataset_cache['data']


# ───────────────────────── Segmentación ─────────────────────────
def _p3(a):
    fc = a.get('forecast') or {}
    return (fc.get('probability') or {}).get('3', 0) if fc.get('eligible') else 0


def _p1(a):
    fc = a.get('forecast') or {}
    return (fc.get('probability') or {}).get('1', 0) if fc.get('eligible') else 0


def _days_left(today=None):
    today = today or clock.now()
    nxt = (today.replace(day=28) + timedelta(days=4)).replace(day=1)
    return (nxt - timedelta(days=1)).day - today.day


def vp_pair(a):
    """(VP mes anterior, VP actual). Quien no está en el Target Report usa history[0] como 'actual'."""
    h = a.get('history') or []
    if a.get('inTargetReport'):
        return ((h[0].get('vp') or 0) if h else 0, a.get('vp') or 0)
    return ((h[1].get('vp') or 0) if len(h) > 1 else 0, (h[0].get('vp') or 0) if h else (a.get('vp') or 0))


def select_segment(kind, affiliates, cfg, today=None):
    seg = cfg.get('segments', {}).get(kind, {})
    out = []
    if kind == 'avance':
        thr = seg.get('minProbability3m', 40)
        for a in affiliates:
            if not (a.get('forecast') or {}).get('eligible'):
                continue
            ev = a.get('advancementEval') or {}
            if ev.get('status') == 'below_highrank' and not seg.get('includeBelowHighRank'):
                continue
            if _p3(a) >= thr:
                out.append(a)
        out.sort(key=lambda a: -_p3(a))
    elif kind == 'cierre_mes':
        if _days_left(today) > seg.get('maxDaysLeft', 7):
            return []
        thr = seg.get('minProbability3m', 20)
        for a in affiliates:
            fc = a.get('forecast') or {}
            if not fc.get('eligible') or (a.get('advancementEval') or {}).get('status') == 'below_highrank':
                continue
            if _p3(a) >= thr and (a.get('vp') or 0) < 100:
                out.append(a)
            elif _p3(a) >= thr and _p1(a) >= 25:
                out.append(a)
        out.sort(key=lambda a: -_p3(a))
    elif kind == 'retencion':
        prev_min, drop = seg.get('minPreviousVP', 100), seg.get('dropBelowVP', 80)
        for a in affiliates:
            if a.get('rankId') == 'preferred_customer':
                continue
            prev, cur = vp_pair(a)
            if prev >= prev_min and cur < drop:
                out.append(a)
        out.sort(key=lambda a: vp_pair(a)[1])
    return out


# ───────────────────────── Plantillas ─────────────────────────
E = lambda v: html.escape(str(v if v is not None else ''), quote=True)
MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
             'septiembre', 'octubre', 'noviembre', 'diciembre']
RANK_ES = {}  # se llena desde dataset (targetRank ya viene en español)


def _first_name(name):
    parts = (name or 'afiliado').split()
    return (parts[0] if parts else 'afiliado').title()


def _fmt(n):
    try:
        return f"{float(n):,.0f}".replace(',', '.')
    except Exception:
        return str(n)


def _dots(n):
    n = int(max(1, min(5, n or 1)))
    return '●' * n + '○' * (5 - n)


def _wrap(title, preheader, body_html, footer_extra=''):
    return f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{E(title)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{E(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
<tr><td style="background:#1e3a8a;padding:26px 28px;text-align:center;">
<div style="color:#93c5fd;font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;">4Life Predict · Tu Proyecto de Vida</div>
<h1 style="color:#ffffff;font-size:22px;margin:8px 0 0;">{E(title)}</h1></td></tr>
<tr><td style="padding:26px 28px 8px;">{body_html}</td></tr>
<tr><td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;text-align:center;font-size:11px;color:#94a3b8;">
Mensaje automático de seguimiento de tu red 4Life.{footer_extra}<br>Si no deseas recibir más mensajes, responde con la palabra BAJA.</td></tr>
</table></body></html>"""


def _req_table(fc, ev):
    reqs = (fc or {}).get('requirements') or []
    rows = ''
    if reqs:
        for r in reqs:
            if r.get('met'):
                status = '<span style="color:#16a34a;font-weight:700;">✓ Cumplido</span>'
                eta = ''
            else:
                m = r.get('monthsNeeded')
                eta = 'sin tendencia clara' if m is None else ('este mes' if m <= 1 else f'~{m} meses a tu ritmo')
                status = f'Faltan <strong>{_fmt(r.get("gap"))}</strong>'
            rows += (f'<tr><td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;">{E(r["label"])}</td>'
                     f'<td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;">{status}</td>'
                     f'<td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#64748b;">{E(eta)}</td>'
                     f'<td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#f59e0b;white-space:nowrap;">{"" if r.get("met") else _dots(r.get("complexity"))}</td></tr>')
    else:
        for m in (ev or {}).get('missingRequirements', []):
            rows += f'<tr><td colspan="4" style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;">• {E(m)}</td></tr>'
    if not rows:
        return ''
    return ('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 18px;">'
            '<tr><th align="left" style="font-size:11px;color:#64748b;text-transform:uppercase;padding:4px 6px;">Requisito</th>'
            '<th align="left" style="font-size:11px;color:#64748b;text-transform:uppercase;padding:4px 6px;">Estado</th>'
            '<th align="left" style="font-size:11px;color:#64748b;text-transform:uppercase;padding:4px 6px;">Tiempo</th>'
            '<th align="left" style="font-size:11px;color:#64748b;text-transform:uppercase;padding:4px 6px;">Dificultad</th></tr>'
            f'{rows}</table>')


def build_message(kind, a, cfg, ctx=None):
    """Devuelve (asunto, html, texto) para el afiliado `a` (o el digest si kind=digest_matriculador)."""
    ctx = ctx or {}
    name = _first_name(a.get('name'))
    ev = a.get('advancementEval') or {}
    fc = a.get('forecast') or {}
    target = a.get('targetRank') or ev.get('targetRank') or 'el siguiente rango'
    current = ev.get('currentRank') or a.get('rankId') or ''
    req_prog = int(round(ev.get('progress') or 0))
    now = clock.now()
    last_day = ((now.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)).day
    deadline = f"{last_day} de {MONTHS_ES[now.month - 1]}"
    enroller = a.get('enrollerName') or a.get('leaderName') or ''
    enroller_html = (f'<p style="font-size:13px;color:#475569;">Tu matriculador de apoyo: <strong>{E(enroller)}</strong>. '
                     f'Coordina con él/ella tu estrategia de cierre.</p>') if enroller else ''

    if kind == 'avance':
        eta = fc.get('etaLabel', '')
        prob_line = ''
        if cfg.get('showProbabilityToAffiliate'):
            prob_line = f' Probabilidad estimada en 3 meses: <strong>{fc.get("probability", {}).get("3", 0)}%</strong>.'
        subject = f"{name}, tu camino a {target}: esto es lo que te falta"
        if (fc.get('probability') or {}).get('1', 0) >= 50:
            subject = f"{name}, estás a un paso de {target}"
        body = (f'<p style="font-size:16px;font-weight:700;margin:0 0 12px;">Hola, {E(name)} 👋</p>'
                f'<p style="font-size:14px;line-height:1.6;color:#475569;">Tu equipo viene avanzando. Hoy estás en <strong>{E(current)}</strong> '
                f'y tu meta es <strong>{E(target)}</strong>. Cumples el <strong>{req_prog}%</strong> de los requisitos. '
                f'Tiempo estimado: <strong>{E(eta)}</strong>.{prob_line}</p>'
                f'{_req_table(fc, ev)}'
                f'<p style="font-size:13px;color:#475569;">⏰ El cierre de este mes es el <strong>{E(deadline)}</strong>.</p>{enroller_html}')
        title, pre = '¡Tu próximo avance de rango!', f'Estás al {req_prog}% de {target}'
    elif kind == 'cierre_mes':
        vp = a.get('vp') or 0
        need_vp = max(0, 100 - vp)
        subject = f"{name}, quedan {_days_left()} días para el cierre: revisa tu calificación"
        vp_line = (f'<p style="font-size:14px;color:#b45309;font-weight:700;">Te faltan <strong>{_fmt(need_vp)} LP</strong> personales para '
                   f'activar tu calificación (VP 100).</p>') if need_vp > 0 else ''
        body = (f'<p style="font-size:16px;font-weight:700;margin:0 0 12px;">Hola, {E(name)} 👋</p>'
                f'<p style="font-size:14px;line-height:1.6;color:#475569;">Estamos cerca del cierre ({E(deadline)}). Tu meta es <strong>{E(target)}</strong>.</p>'
                f'{vp_line}{_req_table(fc, ev)}{enroller_html}')
        title, pre = 'Cierre de mes 4Life', f'Revisa tus requisitos antes del {deadline}'
    elif kind == 'retencion':
        prev, cur_vp = vp_pair(a)
        subject = f"{name}, notamos un cambio en tu actividad de este mes"
        body = (f'<p style="font-size:16px;font-weight:700;margin:0 0 12px;">Hola, {E(name)} 👋</p>'
                f'<p style="font-size:14px;line-height:1.6;color:#475569;">El mes pasado cerraste con <strong>{_fmt(prev)} VP</strong> y este mes llevas '
                f'<strong>{_fmt(cur_vp)} VP</strong>. Para mantener tu calificación necesitas <strong>100 VP</strong> antes del <strong>{E(deadline)}</strong>. '
                f'¿Podemos ayudarte con tu pedido?</p>{enroller_html}')
        title, pre = 'Mantén tu calificación activa', 'Revisa tu VP de este mes'
    elif kind == 'digest_matriculador':
        team = ctx.get('team', [])
        subject = f"Resumen de tu equipo: {len(team)} afiliado(s) cerca de avanzar"
        rows = ''
        for m in team:
            mfc = m.get('forecast') or {}
            bn = (mfc.get('bottleneck') or {}).get('label', '—')
            rows += (f'<tr><td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;"><strong>{E(m.get("name"))}</strong><br>'
                     f'<span style="font-size:11px;color:#94a3b8;">ID {E(m.get("id"))}</span></td>'
                     f'<td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;">{E(m.get("targetRank"))}</td>'
                     f'<td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:13px;">{mfc.get("probability", {}).get("3", 0)}%</td>'
                     f'<td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#64748b;">{E(mfc.get("etaLabel", ""))}<br>{E(bn)}</td></tr>')
        body = (f'<p style="font-size:16px;font-weight:700;margin:0 0 12px;">Hola, {E(_first_name(ctx.get("enrollerName")))} 👋</p>'
                f'<p style="font-size:14px;color:#475569;">Estos afiliados de tu equipo tienen opciones reales de avanzar. Prioriza tu llamada según el cuello de botella:</p>'
                f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0 18px;">'
                f'<tr><th align="left" style="font-size:11px;color:#64748b;">AFILIADO</th><th align="left" style="font-size:11px;color:#64748b;">META</th>'
                f'<th align="left" style="font-size:11px;color:#64748b;">PROB. 3M</th><th align="left" style="font-size:11px;color:#64748b;">TIEMPO / CUELLO</th></tr>{rows}</table>'
                f'<p style="font-size:13px;color:#475569;">Cierre: {E(deadline)}.</p>')
        title, pre = 'Tu equipo cerca de avanzar', f'{len(team)} afiliados con opciones reales'
    else:
        raise ValueError(f'Campaña desconocida: {kind}')

    html_body = _wrap(title, pre, body)
    text = _html_to_text(body)
    return subject, html_body, text


def _html_to_text(h):
    t = re.sub(r'</(p|tr|li|h1|ul|table)>', '\n', h)
    t = re.sub(r'</t[dh]>', ' | ', t)
    t = re.sub(r'<[^>]+>', '', t)
    t = html.unescape(t)
    return re.sub(r'\n\s*\n+', '\n\n', t).strip()


# ───────────────────────── Plan y envío ─────────────────────────
def _sent_recently(log, aff_id, kind, days):
    cutoff = (clock.now() - timedelta(days=days)).strftime('%Y-%m-%dT%H:%M:%S')
    for r in reversed(log):
        if r.get('id') == aff_id and r.get('kind') == kind and r.get('status') == 'sent' and r.get('ts', '') >= cutoff:
            return True
    return False


def _sent_today(log):
    today = clock.now().strftime('%Y-%m-%d')
    return sum(1 for r in log if r.get('status') == 'sent' and r.get('ts', '').startswith(today))


def build_plan(kind, today=None, dataset=None, cfg=None):
    if kind not in KINDS:
        raise ValueError(f'Campaña desconocida: {kind}')
    cfg = cfg or load_config()
    ds = dataset or load_dataset()
    affs = ds['affiliates']
    contacts = load_contacts()
    log = read_log(0)
    cooldown = cfg['limits']['cooldownDays']
    items = []

    if kind == 'digest_matriculador':
        seg = cfg['segments']['digest_matriculador']
        thr, min_team = seg.get('minProbability3m', 25), seg.get('minTeamSize', 1)
        groups = {}
        for a in affs:
            if (a.get('forecast') or {}).get('eligible') and _p3(a) >= thr:
                eid = a.get('enrollerId')
                if eid:
                    groups.setdefault(eid, {'name': a.get('enrollerName', ''), 'team': []})['team'].append(a)
        for eid, g in groups.items():
            if len(g['team']) >= min_team:
                g['team'].sort(key=lambda m: -_p3(m))
                items.append({'id': eid, 'name': g['name'], 'aff': None, 'ctx': {'team': g['team'], 'enrollerName': g['name']}})
    else:
        for a in select_segment(kind, affs, cfg, today):
            items.append({'id': a['id'], 'name': a.get('name'), 'aff': a, 'ctx': None})

    plan = []
    for it in items:
        c = contacts.get(_norm_id(it['id']), {})
        email = c.get('email', '')
        skip = None
        if not email:
            skip = 'sin_email'
        elif not EMAIL_RE.match(email):
            skip = 'email_invalido'
        elif c.get('optout'):
            skip = 'baja'
        elif _sent_recently(log, it['id'], kind, cooldown):
            skip = 'cooldown'
        plan.append({'id': it['id'], 'name': it['name'], 'email': email, 'skip': skip, 'kind': kind,
                     'probability3m': _p3(it['aff']) if it['aff'] else None,
                     '_item': it})
    return plan


def plan_summary(plan):
    summary = {'total': len(plan), 'sendable': 0, 'skipped': {}}
    for p in plan:
        if p['skip']:
            summary['skipped'][p['skip']] = summary['skipped'].get(p['skip'], 0) + 1
        else:
            summary['sendable'] += 1
    return summary


def public_plan(plan, limit=300):
    out = []
    for p in plan[:limit]:
        e = p['email']
        masked = (e[0] + '***' + e[e.find('@'):]) if e and '@' in e else ''
        out.append({k: p[k] for k in ('id', 'name', 'skip', 'kind', 'probability3m')} | {'email': masked})
    return out


def render_preview(kind, aff_id, cfg=None, dataset=None):
    cfg = cfg or load_config()
    ds = dataset or load_dataset()
    if kind == 'digest_matriculador':
        plan = [p for p in build_plan(kind, dataset=ds, cfg=cfg) if str(p['id']) == str(aff_id)]
        if not plan:
            raise ValueError('Matriculador sin equipo en el segmento')
        it = plan[0]['_item']
        return build_message(kind, {}, cfg, it['ctx'])
    a = next((x for x in ds['affiliates'] if str(x['id']) == str(aff_id)), None)
    if not a:
        raise ValueError('Afiliado no encontrado')
    return build_message(kind, a, cfg)


def smtp_connect(cfg):
    s = cfg['smtp']
    pwd = os.environ.get(s.get('passwordEnv') or 'FOURLIFE_SMTP_PASSWORD', '')
    if not s.get('host') or not s.get('username') or not pwd:
        raise RuntimeError(f"Falta configurar SMTP: host, usuario y la variable de entorno {s.get('passwordEnv')}")
    ctx = ssl.create_default_context()
    if s.get('security') == 'ssl':
        srv = smtplib.SMTP_SSL(s['host'], int(s['port']), timeout=30, context=ctx)
    else:
        srv = smtplib.SMTP(s['host'], int(s['port']), timeout=30)
        srv.ehlo()
        if s.get('security') == 'starttls':
            srv.starttls(context=ctx)
            srv.ehlo()
    srv.login(s['username'], pwd)
    return srv


def test_smtp(cfg=None):
    cfg = cfg or load_config()
    srv = smtp_connect(cfg)
    srv.quit()
    return True


def _compose(cfg, to_email, subject, html_body, text_body):
    sender = cfg['from'].get('email') or cfg['smtp'].get('username')
    msg = EmailMessage()
    msg['Subject'] = subject
    msg['From'] = formataddr((cfg['from'].get('name', ''), sender))
    msg['To'] = to_email
    msg['Message-ID'] = make_msgid(domain=(sender.split('@')[-1] if '@' in sender else None))
    if cfg.get('replyTo'):
        msg['Reply-To'] = cfg['replyTo']
    unsub = cfg.get('unsubscribeEmail') or sender
    msg['List-Unsubscribe'] = f'<mailto:{unsub}?subject=BAJA>'
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype='html')
    return msg


def send_campaign(kind, live=False, only_ids=None, limit=None, cfg=None, dataset=None, smtp_factory=None, sleep=time.sleep):
    """
    Ejecuta una campaña. `live=False` (por defecto) solo simula y registra 'dry_run' (sin cooldown).
    El envío real exige liveSendEnabled=true en la configuración Y live=True en la llamada.
    """
    cfg = cfg or load_config()
    if cfg.get('_error'):
        raise RuntimeError(cfg['_error'])
    ds = dataset or load_dataset()
    plan = build_plan(kind, dataset=ds, cfg=cfg)
    lim = cfg['limits']
    really_live = bool(live and cfg.get('liveSendEnabled'))
    if live and not cfg.get('liveSendEnabled'):
        raise PermissionError('Envío real bloqueado: activa "liveSendEnabled" en la configuración de correo.')

    only = {str(i) for i in only_ids} if only_ids else None
    sendable = [p for p in plan if not p['skip'] and (not only or str(p['id']) in only)]
    log = read_log(0)
    remaining_day = max(0, lim['maxPerDay'] - _sent_today(log))
    cap = min(limit or lim['maxPerRun'], lim['maxPerRun'], remaining_day if really_live else lim['maxPerRun'])
    batch = sendable[:cap]

    result = {'kind': kind, 'live': really_live, 'planned': len(plan), 'sendable': len(sendable),
              'attempted': 0, 'sent': 0, 'failed': 0, 'dryRun': 0, 'deferred': len(sendable) - len(batch), 'errors': []}
    srv = None
    try:
        if really_live and batch:
            srv = (smtp_factory or smtp_connect)(cfg)
        for p in batch:
            it = p['_item']
            subject, html_body, text_body = build_message(kind, it['aff'] or {}, cfg, it['ctx'])
            entry = {'ts': clock.now().strftime('%Y-%m-%dT%H:%M:%S'), 'id': p['id'], 'kind': kind,
                     'name': p['name'], 'email': p['email'], 'subject': subject}
            result['attempted'] += 1
            if not really_live:
                entry['status'] = 'dry_run'
                result['dryRun'] += 1
                _append_log(entry)
                continue
            try:
                srv.send_message(_compose(cfg, p['email'], subject, html_body, text_body))
                entry['status'] = 'sent'
                result['sent'] += 1
            except Exception as e:
                entry['status'] = 'failed'
                entry['error'] = str(e)[:200]
                result['failed'] += 1
                result['errors'].append(f"{p['id']}: {str(e)[:120]}")
            _append_log(entry)
            sleep(lim.get('secondsBetween', 2))
    finally:
        if srv is not None:
            try:
                srv.quit()
            except Exception:
                pass
    return result


if __name__ == '__main__':
    import argparse
    import sys
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description='Campañas de correo 4Life Predict')
    ap.add_argument('action', choices=['plan', 'send', 'test-smtp'])
    ap.add_argument('--kind', default='avance', choices=list(KINDS))
    ap.add_argument('--live', action='store_true', help='Envío real (requiere liveSendEnabled=true)')
    ap.add_argument('--limit', type=int)
    a = ap.parse_args()
    if a.action == 'test-smtp':
        test_smtp()
        print('Conexión SMTP OK')
    elif a.action == 'plan':
        p = build_plan(a.kind)
        print(json.dumps(plan_summary(p), ensure_ascii=False))
    else:
        print(json.dumps(send_campaign(a.kind, live=a.live, limit=a.limit), ensure_ascii=False, indent=2))
