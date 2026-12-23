"""
auth.py — Inicio de sesión con Google + lista de correos autorizados + sesión firmada.

Sin dependencias externas (solo biblioteca estándar):
  · Verifica el ID token de Google (JWT RS256) contra las llaves públicas de Google (JWKS).
  · Solo entran correos de la lista de autorizados (data/allowed_users.json) o de ADMIN_EMAILS.
  · La sesión es una cookie HttpOnly firmada con HMAC-SHA256 (el rol se vuelve a leer de la lista en cada
    petición: quitar a alguien de la lista le corta el acceso de inmediato).

Variables de entorno:
  GOOGLE_CLIENT_ID          ID de cliente OAuth (tipo "Aplicación web") creado en Google Cloud Console.
  ADMIN_EMAILS              Correos administradores separados por coma (siempre autorizados).
  FOURLIFE_SESSION_SECRET   Secreto para firmar sesiones. Si falta, se genera y se guarda en data/.session_secret.
  FOURLIFE_REQUIRE_AUTH=1   Exigir login aunque no haya GOOGLE_CLIENT_ID (queda bloqueado hasta configurarlo).
  FOURLIFE_AUTH=off         Desactiva el login (solo desarrollo local).
  FOURLIFE_SECURE_COOKIE=1  Marca la cookie como Secure (en producción con HTTPS).
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import threading
import time
import urllib.request

import clock
import storage

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = storage.data_dir()
USERS_FILE = os.path.join(DATA_DIR, 'allowed_users.json')
AUDIT_FILE = os.path.join(DATA_DIR, 'audit.log')
SECRET_FILE = os.path.join(DATA_DIR, '.session_secret')

COOKIE_NAME = 'fl_session'
SESSION_SECONDS = 8 * 3600
GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
GOOGLE_ISSUERS = ('https://accounts.google.com', 'accounts.google.com')
ROLES = ('admin', 'viewer')

_lock = threading.Lock()
_jwks_cache = {'keys': None, 'exp': 0}
JWKS_PROVIDER = None        # inyectable en pruebas: callable() -> {'keys': [...]}


# ───────────── Configuración ─────────────
def client_id():
    return (os.environ.get('GOOGLE_CLIENT_ID') or '').strip()


def auth_enabled():
    """Login obligatorio si hay GOOGLE_CLIENT_ID o FOURLIFE_REQUIRE_AUTH=1, salvo FOURLIFE_AUTH=off."""
    if (os.environ.get('FOURLIFE_AUTH') or '').lower() == 'off':
        return False
    return bool(client_id()) or os.environ.get('FOURLIFE_REQUIRE_AUTH') == '1'


def secure_cookie():
    return os.environ.get('FOURLIFE_SECURE_COOKIE') == '1' or bool(os.environ.get('VERCEL'))


def admin_emails():
    return {e.strip().lower() for e in (os.environ.get('ADMIN_EMAILS') or '').split(',') if e.strip()}


# ───────────── Utilidades base64url / HMAC ─────────────
def _b64u_decode(s):
    s = s + '=' * (-len(s) % 4)
    return base64.urlsafe_b64decode(s.encode('ascii'))


def _b64u_encode(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode('ascii')


def _secret():
    env = os.environ.get('FOURLIFE_SESSION_SECRET')
    if env:
        return env.encode('utf-8')
    if os.environ.get('VERCEL') or storage.enabled():
        # Sin disco permanente cada instancia generaría un secreto distinto y las sesiones se romperían
        raise RuntimeError('Define FOURLIFE_SESSION_SECRET (un texto largo y aleatorio) en las variables de entorno.')
    with _lock:
        if os.path.exists(SECRET_FILE):
            return open(SECRET_FILE, 'rb').read().strip()
        os.makedirs(DATA_DIR, exist_ok=True)
        val = secrets.token_hex(32).encode('ascii')
        with open(SECRET_FILE, 'wb') as f:
            f.write(val)
        return val


# ───────────── Verificación del ID token de Google (RS256) ─────────────
_SHA256_PREFIX = bytes.fromhex('3031300d060960864801650304020105000420')


def _load_jwks():
    if JWKS_PROVIDER:
        return JWKS_PROVIDER()
    now = time.time()
    if _jwks_cache['keys'] and _jwks_cache['exp'] > now:
        return _jwks_cache['keys']
    with urllib.request.urlopen(GOOGLE_JWKS_URL, timeout=8) as r:
        data = json.loads(r.read().decode('utf-8'))
        cc = r.headers.get('Cache-Control') or ''
    max_age = 3600
    for part in cc.split(','):
        part = part.strip()
        if part.startswith('max-age='):
            try:
                max_age = int(part[8:])
            except ValueError:
                pass
    _jwks_cache.update({'keys': data, 'exp': now + max(60, min(max_age, 86400))})
    return data


def _rsa_verify_pkcs1_sha256(n, e, signing_input, signature):
    k = (n.bit_length() + 7) // 8
    if len(signature) != k:
        return False
    m = pow(int.from_bytes(signature, 'big'), e, n)
    em = m.to_bytes(k, 'big')
    digest = hashlib.sha256(signing_input).digest()
    t = _SHA256_PREFIX + digest
    expected = b'\x00\x01' + b'\xff' * (k - len(t) - 3) + b'\x00' + t
    return hmac.compare_digest(em, expected)


class AuthError(Exception):
    pass


def verify_google_id_token(token, now=None):
    """Devuelve los claims del token si es válido; lanza AuthError en cualquier otro caso."""
    cid = client_id()
    if not cid:
        raise AuthError('Falta configurar GOOGLE_CLIENT_ID en el servidor.')
    try:
        head_b, body_b, sig_b = token.split('.')
        header = json.loads(_b64u_decode(head_b))
        claims = json.loads(_b64u_decode(body_b))
        signature = _b64u_decode(sig_b)
    except Exception:
        raise AuthError('Token con formato inválido.')
    if header.get('alg') != 'RS256':
        raise AuthError('Algoritmo de token no permitido.')
    key = None
    try:
        for k in (_load_jwks() or {}).get('keys', []):
            if k.get('kid') == header.get('kid') and k.get('kty') == 'RSA':
                key = k
                break
    except Exception:
        raise AuthError('No se pudieron obtener las llaves públicas de Google.')
    if not key:
        raise AuthError('Llave de firma desconocida.')
    n = int.from_bytes(_b64u_decode(key['n']), 'big')
    e = int.from_bytes(_b64u_decode(key['e']), 'big')
    if not _rsa_verify_pkcs1_sha256(n, e, (head_b + '.' + body_b).encode('ascii'), signature):
        raise AuthError('Firma del token inválida.')
    now = now or time.time()
    if claims.get('iss') not in GOOGLE_ISSUERS:
        raise AuthError('Emisor del token inválido.')
    aud = claims.get('aud')
    if aud != cid and not (isinstance(aud, list) and cid in aud):
        raise AuthError('El token no es para esta aplicación.')
    if float(claims.get('exp', 0)) < now - 60:
        raise AuthError('El token expiró. Intenta de nuevo.')
    if float(claims.get('iat', 0)) > now + 300:
        raise AuthError('Token emitido en el futuro.')
    email = str(claims.get('email') or '').lower()
    if not email or claims.get('email_verified') not in (True, 'true'):
        raise AuthError('Tu cuenta de Google no tiene el correo verificado.')
    return {'email': email, 'name': claims.get('name') or email, 'picture': claims.get('picture') or ''}


# ───────────── Lista de autorizados ─────────────
def _load_users_raw():
    if storage.enabled():
        return [u for u in storage.users_load() if isinstance(u, dict) and u.get('email')]
    try:
        with open(USERS_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
        users = data.get('users', [])
        return [u for u in users if isinstance(u, dict) and u.get('email')]
    except (OSError, ValueError):
        return []


def list_users():
    """Lista combinada: administradores de entorno (no editables) + lista guardada."""
    out = {}
    for e in admin_emails():
        out[e] = {'email': e, 'role': 'admin', 'fixed': True, 'countries': ['*'], 'editCountries': ['*']}
    for u in _load_users_raw():
        e = str(u['email']).lower()
        if e in out:
            continue
        out[e] = {'email': e, 'role': u.get('role') if u.get('role') in ROLES else 'viewer', 'fixed': False,
                  'countries': _norm_countries(u.get('countries')),
                  'editCountries': _norm_edit(u.get('editCountries')),
                  'addedBy': u.get('addedBy'), 'addedAt': u.get('addedAt')}
    return sorted(out.values(), key=lambda x: (x['role'] != 'admin', x['email']))


def _norm_countries(val):
    """Lista de códigos de país permitidos. ['*'] = todos. Usuarios antiguos (sin campo) ven todos los países."""
    if val is None:
        return ['*']
    if isinstance(val, str):
        val = [x for x in val.split(',')]
    out = sorted({str(x).strip().upper() for x in val if str(x).strip()})
    return ['*'] if '*' in out else out


def _norm_edit(val):
    """Países donde el usuario también puede EDITAR (cargar archivos y procesar). Sin campo = ninguno."""
    if not val:
        return []
    return _norm_countries(val)


def edit_countries_of(email):
    email = (email or '').lower()
    for u in list_users():
        if u['email'] == email:
            return ['*'] if u['role'] == 'admin' else (u.get('editCountries') or [])
    return []


def can_edit_country(user, code):
    """Administradores, o usuarios con permiso de edición sobre ese país (editar implica poder verlo)."""
    if not user:
        return False
    if user.get('role') == 'admin':
        return True
    allowed = user.get('editCountries') or []
    return '*' in allowed or (code or '').upper() in allowed


def countries_of(email):
    """Países que puede ver el usuario (['*'] = todos)."""
    email = (email or '').lower()
    for u in list_users():
        if u['email'] == email:
            return u['role'] == 'admin' and ['*'] or u.get('countries') or []
    return []


def can_access_country(user, code):
    if not user:
        return False
    if user.get('role') == 'admin':
        return True
    allowed = user.get('countries') or []
    if '*' in allowed or (code or '').upper() in allowed:
        return True
    return can_edit_country(user, code)     # editar implica ver


def role_of(email):
    email = (email or '').lower()
    for u in list_users():
        if u['email'] == email:
            return u['role']
    return None


def _save_users(users):
    if storage.enabled():
        storage.users_save(users)
        return
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = USERS_FILE + '.tmp'
    with _lock:
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump({'users': users}, f, ensure_ascii=False, indent=2)
        os.replace(tmp, USERS_FILE)


def _valid_email(e):
    return isinstance(e, str) and 3 <= len(e) <= 254 and e.count('@') == 1 and ' ' not in e and '.' in e.split('@')[1]


def set_user(email, role, by, countries=None, edit_countries=None):
    email = str(email or '').strip().lower()
    if not _valid_email(email):
        raise ValueError('Correo inválido.')
    if role not in ROLES:
        raise ValueError('Rol inválido.')
    if email in admin_emails():
        raise ValueError('Ese administrador se define en ADMIN_EMAILS y no se puede editar aquí.')
    users = [u for u in _load_users_raw() if str(u['email']).lower() != email]
    users.append({'email': email, 'role': role, 'countries': _norm_countries(countries),
                  'editCountries': _norm_edit(edit_countries),
                  'addedBy': by, 'addedAt': clock.stamp()})
    _save_users(users)


def remove_user(email, by):
    email = str(email or '').strip().lower()
    if email in admin_emails():
        raise ValueError('Ese administrador se define en ADMIN_EMAILS y no se puede quitar aquí.')
    if email == (by or '').lower():
        raise ValueError('No puedes quitarte a ti mismo.')
    users = _load_users_raw()
    left = [u for u in users if str(u['email']).lower() != email]
    if len(left) == len(users):
        raise ValueError('Ese correo no está en la lista.')
    if not any(u.get('role') == 'admin' for u in left) and not admin_emails():
        raise ValueError('Debe quedar al menos un administrador.')
    _save_users(left)


def forget_country(code):
    """Quita un país borrado de los permisos, para que no reaparezcan si se vuelve a crear."""
    users = _load_users_raw()
    changed = False
    for u in users:
        for key in ('countries', 'editCountries'):
            if code in (u.get(key) or []):
                u[key] = [c for c in u[key] if c != code]
                changed = True
    if changed:
        _save_users(users)


# ───────────── Sesión ─────────────
def make_session(email, name='', now=None):
    now = int(now or time.time())
    payload = _b64u_encode(json.dumps({'e': email.lower(), 'n': name, 'x': now + SESSION_SECONDS},
                                      separators=(',', ':')).encode('utf-8'))
    sig = _b64u_encode(hmac.new(_secret(), payload.encode('ascii'), hashlib.sha256).digest())
    return payload + '.' + sig


def read_session(value, now=None):
    """Devuelve {'email','name','role'} si la cookie es válida y el correo sigue autorizado; si no, None."""
    try:
        payload, sig = (value or '').split('.')
        good = _b64u_encode(hmac.new(_secret(), payload.encode('ascii'), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, good):
            return None
        data = json.loads(_b64u_decode(payload))
        if data['x'] < (now or time.time()):
            return None
        role = role_of(data['e'])
    except Exception:
        return None
    if not role:
        return None
    return {'email': data['e'], 'name': data.get('n') or data['e'], 'role': role,
            'countries': ['*'] if role == 'admin' else countries_of(data['e']),
            'editCountries': edit_countries_of(data['e'])}


def cookie_header(value, max_age=SESSION_SECONDS):
    parts = [f'{COOKIE_NAME}={value}', 'Path=/', 'HttpOnly', 'SameSite=Lax', f'Max-Age={max_age}']
    if secure_cookie():
        parts.append('Secure')
    return '; '.join(parts)


def session_from_cookie_header(cookie_header_value):
    for part in (cookie_header_value or '').split(';'):
        k, _, v = part.strip().partition('=')
        if k == COOKIE_NAME:
            return read_session(v)
    return None


# ───────────── Auditoría y límite de intentos ─────────────
def read_audit(n=100):
    """Últimos n eventos de auditoría, del más reciente al más antiguo."""
    if storage.enabled():
        return storage.audit_read(n)
    try:
        with open(AUDIT_FILE, 'r', encoding='utf-8') as f:
            lines = f.readlines()[-n:]
        return [json.loads(x) for x in reversed(lines) if x.strip()]
    except (OSError, ValueError):
        return []


def audit(event, **kw):
    try:
        rec = {'t': clock.stamp(), 'event': event, **kw}
        if storage.enabled():
            storage.audit_add(rec)
            return
        os.makedirs(DATA_DIR, exist_ok=True)
        with _lock:
            with open(AUDIT_FILE, 'a', encoding='utf-8') as f:
                f.write(json.dumps(rec, ensure_ascii=False) + '\n')
    except OSError:
        pass


class RateLimiter:
    def __init__(self, limit, window):
        self.limit, self.window, self.hits = limit, window, {}

    def allow(self, key, now=None):
        now = now or time.time()
        arr = [t for t in self.hits.get(key, []) if t > now - self.window]
        if len(arr) >= self.limit:
            self.hits[key] = arr
            return False
        arr.append(now)
        self.hits[key] = arr
        return True


LOGIN_LIMITER = RateLimiter(10, 60)
