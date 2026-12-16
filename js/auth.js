// auth.js — Login con Google, usuario en el encabezado y pantalla de accesos (solo administradores).
// El servidor decide todo (lista de correos autorizados, roles, sesión). Aquí solo se muestra.

const AUTH = { cfg: null, me: null };

function auL(es, en) { return (typeof AppState !== 'undefined' && AppState.currentLang === 'en') ? en : es; }
function auEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function auJson(path, opts) {
  const r = await fetch(path, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, opts || {}));
  let data = null;
  try { data = await r.json(); } catch (e) { /* sin cuerpo */ }
  return { ok: r.ok, status: r.status, data: data || {} };
}

// ───────────── Pantalla de login ─────────────
function auShowLogin(message) {
  let ov = document.getElementById('authOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'authOverlay';
    ov.style.cssText = 'position:fixed; inset:0; z-index:10000; display:flex; align-items:center; justify-content:center; padding:20px; background:linear-gradient(135deg,#1e1b4b 0%,#4c1d95 55%,#0f766e 100%);';
    document.body.appendChild(ov);
  }
  const hasClient = AUTH.cfg && AUTH.cfg.clientId;
  ov.innerHTML = `
    <div style="background:var(--bg-card,#fff); color:var(--text-primary,#111); width:100%; max-width:420px; border-radius:20px; padding:34px 30px; box-shadow:0 25px 60px rgba(0,0,0,.35); text-align:center;">
      <div style="width:56px; height:56px; margin:0 auto 14px; border-radius:16px; background:linear-gradient(135deg,#6C47FF,#06D6B8); color:#fff; font-weight:800; font-size:1.3rem; display:flex; align-items:center; justify-content:center;">4L</div>
      <h2 style="margin:0 0 4px; font-size:1.3rem;">4Life Predict</h2>
      <p style="margin:0 0 20px; color:var(--text-muted,#667); font-size:0.88rem;">${auL('Acceso solo para usuarios autorizados', 'Authorised users only')}</p>
      ${message ? `<div style="margin-bottom:16px; padding:10px 12px; border-radius:10px; background:rgba(239,68,68,.1); border:1px solid rgba(239,68,68,.35); color:#b91c1c; font-size:0.82rem; text-align:left;">${auEsc(message)}</div>` : ''}
      ${hasClient
        ? `<div id="authGoogleBtn" style="display:flex; justify-content:center; min-height:44px;"></div>
           <p style="margin:18px 0 0; font-size:0.74rem; color:var(--text-muted,#667); line-height:1.5;">${auL('Inicia sesión con tu cuenta de Google. Si no puedes entrar, pide a un administrador que agregue tu correo.', 'Sign in with Google. If you cannot get in, ask an administrator to add your email.')}</p>`
        : `<div style="text-align:left; font-size:0.82rem; line-height:1.55;">
             <strong>${auL('Falta configurar el login con Google.', 'Google login is not configured yet.')}</strong>
             <ol style="margin:8px 0 0 18px; padding:0;">
               <li>${auL('En Google Cloud Console crea un "ID de cliente OAuth" de tipo "Aplicación web".', 'In Google Cloud Console create an OAuth client ID (Web application).')}</li>
               <li>${auL('En "Orígenes autorizados de JavaScript" agrega', 'Under authorised JavaScript origins add')} <code>${auEsc(location.origin)}</code>.</li>
               <li>${auL('Inicia el servidor con las variables', 'Start the server with')} <code>GOOGLE_CLIENT_ID</code> ${auL('y', 'and')} <code>ADMIN_EMAILS</code>.</li>
             </ol>
           </div>`}
    </div>`;
  if (hasClient) auLoadGoogle();
}

function auLoadGoogle() {
  const init = () => {
    if (!window.google || !google.accounts || !google.accounts.id) return;
    google.accounts.id.initialize({ client_id: AUTH.cfg.clientId, callback: auOnCredential, auto_select: false });
    const box = document.getElementById('authGoogleBtn');
    if (box) google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', width: 300, locale: 'es' });
  };
  if (window.google && google.accounts) return init();
  if (document.getElementById('gsiScript')) return;
  const s = document.createElement('script');
  s.id = 'gsiScript'; s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true; s.onload = init;
  s.onerror = () => auShowLogin(auL('No se pudo cargar el inicio de sesión de Google. Revisa tu conexión.', 'Could not load Google sign-in.'));
  document.head.appendChild(s);
}

async function auOnCredential(resp) {
  const r = await auJson('/api/auth/google', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential: resp.credential }),
  });
  if (r.ok) { location.reload(); return; }
  auShowLogin(r.data.message || auL('No se pudo iniciar sesión.', 'Sign-in failed.'));
}

async function auLogout() {
  await auJson('/api/auth/logout', { method: 'POST' });
  try { if (window.google && google.accounts) google.accounts.id.disableAutoSelect(); } catch (e) { /* nada */ }
  location.reload();
}

// ───────────── Usuario en el encabezado y menú ─────────────
function auDecorate() {
  if (!AUTH.me || AUTH.me.open) return;
  const prof = document.querySelector('.header-profile');
  if (prof && !prof.dataset.auth) {
    prof.dataset.auth = '1';
    const initials = (AUTH.me.name || AUTH.me.email).split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const av = prof.querySelector('.header-profile-avatar'); if (av) av.textContent = initials;
    const sm = prof.querySelector('small'); if (sm) sm.textContent = AUTH.me.role === 'admin' ? auL('Administrador', 'Administrator') : auL('Lector', 'Viewer');
    const st = prof.querySelector('strong'); if (st) st.textContent = AUTH.me.name || AUTH.me.email;
    prof.style.cursor = 'pointer';
    prof.title = AUTH.me.email + ' — ' + auL('clic para cerrar sesión', 'click to sign out');
    prof.onclick = () => { if (confirm(auL('¿Cerrar sesión de ', 'Sign out ') + AUTH.me.email + '?')) auLogout(); };
  }
  if (AUTH.me.role === 'admin') {
    const navs = document.querySelectorAll('.sidebar-nav');
    const last = navs[navs.length - 1];
    if (last && !last.querySelector('[data-page="access"]')) {
      const li = document.createElement('li');
      li.innerHTML = `<a data-page="access" onclick="navigateTo('access')"><span class="nav-icon">🔐</span>${auL('Accesos', 'Access')}</a>`;
      last.appendChild(li);
      if (AppState.currentPage === 'access') li.firstChild.classList.add('active');
    }
  }
}

// ───────────── Página de accesos (administradores) ─────────────
async function auRenderAccess() {
  const area = document.getElementById('contentArea');
  if (!area) return;
  area.innerHTML = `<div class="page-header"><div><h1>🔐 ${auL('Accesos', 'Access')}</h1><p>${auL('Solo pueden entrar los correos de Google que estén en esta lista.', 'Only Google accounts on this list can sign in.')}</p></div></div><div id="auBody" style="color:var(--text-muted);">${auL('Cargando…', 'Loading…')}</div>`;
  const r = await auJson('/api/admin/users');
  const body = document.getElementById('auBody');
  if (!body) return;
  if (!r.ok) { body.textContent = r.data.message || auL('No tienes permiso para ver esta página.', 'No permission.'); return; }
  const users = r.data.users || [];
  const me = r.data.me;
  const au = await auJson('/api/admin/audit');
  const events = (au.data && au.data.events) || [];
  body.innerHTML = `
    <div class="card" style="margin-bottom:var(--space-lg);">
      <div class="card-header"><div class="card-title">${auL('Agregar o cambiar un usuario', 'Add or change a user')}</div></div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <input id="auEmail" type="email" class="form-control" style="max-width:320px;" placeholder="correo@gmail.com">
        <select id="auRole" class="form-control" style="max-width:200px;">
          <option value="viewer">${auL('Lector (solo ve)', 'Viewer (read only)')}</option>
          <option value="admin">${auL('Administrador (importa y gestiona)', 'Administrator')}</option>
        </select>
        <button class="btn btn-primary" onclick="auSaveUser()">${auL('Guardar', 'Save')}</button>
      </div>
      <div id="auMsg" style="margin-top:10px; font-size:0.82rem;"></div>
    </div>
    <div class="card">
      <div class="card-header"><div class="card-title">${auL('Usuarios autorizados', 'Authorised users')} (${users.length})</div></div>
      <table class="table" style="width:100%;">
        <thead><tr style="text-align:left;"><th>${auL("Correo", "Email")}</th><th>${auL("Rol", "Role")}</th><th>${auL("Agregado por", "Added by")}</th><th></th></tr></thead>
        <tbody>${users.map(u => `
          <tr>
            <td>${auEsc(u.email)}${u.email === me ? ` <span class="badge badge-primary">${auL('tú', 'you')}</span>` : ''}</td>
            <td><span class="badge ${u.role === 'admin' ? 'badge-warning' : 'badge-info'}">${u.role === 'admin' ? auL('Administrador', 'Administrator') : auL('Lector', 'Viewer')}</span></td>
            <td style="color:var(--text-muted); font-size:0.8rem;">${u.fixed ? auL('Variable ADMIN_EMAILS', 'ADMIN_EMAILS env') : auEsc((u.addedBy || '') + (u.addedAt ? ' · ' + u.addedAt : ''))}</td>
            <td style="text-align:right;">${u.fixed || u.email === me ? '' : `<button class="btn btn-ghost btn-sm" onclick="auRemoveUser('${auEsc(u.email)}')">🗑️ ${auL('Quitar', 'Remove')}</button>`}</td>
          </tr>`).join('')}
        </tbody>
      </table>
      <p style="font-size:0.74rem; color:var(--text-muted); margin-top:12px;">${auL('Quitar a alguien corta su acceso de inmediato. Cada inicio de sesión, importación y cambio queda en el registro de auditoría.', 'Removing someone cuts access immediately. Logins, imports and changes are audited.')}</p>
    </div>
    <div class="card" style="margin-top:var(--space-lg);">
      <div class="card-header"><div class="card-title">${auL('Registro de auditoría (últimos 30)', 'Audit log (last 30)')}</div></div>
      ${events.length ? `<table class="table" style="width:100%; font-size:0.8rem;">
        <thead><tr style="text-align:left;"><th>${auL('Fecha', 'Date')}</th><th>${auL('Evento', 'Event')}</th><th>${auL('Usuario', 'User')}</th><th>${auL('Detalle', 'Detail')}</th></tr></thead>
        <tbody>${events.slice(0, 30).map(e => `<tr><td style="white-space:nowrap;">${auEsc(e.t)}</td><td>${auEsc(e.event)}</td><td>${auEsc(e.email || e.by || '')}</td><td style="color:var(--text-muted);">${auEsc([e.role, e.name, e.reason, e.ip].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody>
      </table>` : `<div style="color:var(--text-muted); font-size:0.85rem;">${auL('Sin eventos todavía.', 'No events yet.')}</div>`}
    </div>`;
}

async function auSaveUser() {
  const email = document.getElementById('auEmail').value.trim();
  const role = document.getElementById('auRole').value;
  const msg = document.getElementById('auMsg');
  const r = await auJson('/api/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set', email, role }) });
  if (r.ok) auRenderAccess(); else { msg.style.color = 'var(--danger)'; msg.textContent = r.data.message || r.data.error; }
}

async function auRemoveUser(email) {
  if (!confirm(auL('¿Quitar el acceso de ', 'Remove access for ') + email + '?')) return;
  const r = await auJson('/api/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'remove', email }) });
  if (r.ok) auRenderAccess(); else alert(r.data.message || r.data.error);
}

// ───────────── Arranque ─────────────
(function () {
  // Si la sesión expira a mitad de uso, volver a la pantalla de login
  const baseFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const resp = await baseFetch(input, init);
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (resp.status === 401 && (url.startsWith('/api/') || url.startsWith('/data/')) && !url.startsWith('/api/auth/') && AUTH.cfg && AUTH.cfg.enabled) {
        auShowLogin(auL('Tu sesión expiró. Vuelve a iniciar sesión.', 'Your session expired. Please sign in again.'));
      }
    } catch (e) { /* nada */ }
    return resp;
  };

  const baseNavigate = window.navigateTo;
  window.navigateTo = function (page) {
    if (page === 'access') {
      AppState.currentPage = 'access';
      document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.toggle('active', a.dataset.page === 'access'));
      auRenderAccess();
      return;
    }
    const r = baseNavigate.apply(this, arguments);
    auDecorate();
    return r;
  };
  ['renderSidebar', 'renderHeader'].forEach(fn => {
    const base = window[fn];
    if (typeof base !== 'function') return;
    window[fn] = function () { const r = base.apply(this, arguments); auDecorate(); return r; };
  });

  let _resolveAuthReady;
  window.AUTH_READY = new Promise(r => { _resolveAuthReady = r; });

  (async function boot() {
    try {
      const c = await auJson('/api/auth/config');
      AUTH.cfg = c.data || {};
      if (!AUTH.cfg.enabled) {
        _resolveAuthReady(true);
        return;                    // login desactivado (desarrollo local)
      }
      if (Object.prototype.hasOwnProperty.call(AUTH.cfg, 'user')) {
        if (AUTH.cfg.user) {
          AUTH.me = AUTH.cfg.user;
          auDecorate();
          setTimeout(auDecorate, 600);
          _resolveAuthReady(true);
        } else {
          auShowLogin();
          _resolveAuthReady(false);
        }
        return;
      }
      const me = await auJson('/api/auth/me');
      if (me.ok) {
        AUTH.me = me.data;
        auDecorate();
        setTimeout(auDecorate, 600);
        _resolveAuthReady(true);
      } else {
        auShowLogin();
        _resolveAuthReady(false);
      }
    } catch (e) {
      _resolveAuthReady(true);
    }
  })();
})();
