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
      const lbl = auL('Accesos', 'Access');
      li.innerHTML = `<a data-page="access" title="${lbl}" onclick="navigateTo('access')"><span class="nav-icon">${typeof uiIcon === 'function' ? uiIcon('access', 18) : ''}</span><span class="nav-label">${lbl}</span></a>`;
      last.appendChild(li);
      if (AppState.currentPage === 'access') li.firstChild.classList.add('active');
    }
  }
}

// ───────────── Página de accesos (administradores) ─────────────
async function auRenderAccess() {
  const area = document.getElementById('contentArea');
  if (!area) return;
  area.innerHTML = `<div class="page-header"><div><h1 class="page-title-icon">${typeof uiIcon === 'function' ? uiIcon('access', 24) : ''} ${auL('Accesos', 'Access')}</h1><p>${auL('Solo pueden entrar los correos de Google que estén en esta lista.', 'Only Google accounts on this list can sign in.')}</p></div></div><div id="auBody" style="color:var(--text-muted);">${auL('Cargando…', 'Loading…')}</div>`;
  const r = await auJson('/api/admin/users');
  const body = document.getElementById('auBody');
  if (!body) return;
  if (!r.ok) { body.textContent = r.data.message || auL('No tienes permiso para ver esta página.', 'No permission.'); return; }
  const users = r.data.users || [];
  const me = r.data.me;
  const au = await auJson('/api/admin/audit');
  const events = (au.data && au.data.events) || [];
  const cr = await auJson('/api/countries');
  const cl = (cr.data && cr.data.countries) || [];
  const ctName1 = c => { const k = cl.find(x => x.code === c); return k ? (k.flag || '') + ' ' + k.name : c; };
  const ctLabel = u => {
    const view = u.countries || ['*'], edit = u.editCountries || [];
    if (view.includes('*') || edit.includes('*')) return (edit.includes('*') ? '✏️ ' + auL('Todos (ver y editar)', 'All (view & edit)') : '👁 ' + auL('Todos (solo ver)', 'All (view only)'));
    const all = [...new Set([...view, ...edit])];
    return all.map(c => (edit.includes(c) ? '✏️ ' : '👁 ') + ctName1(c)).join(' · ') || auL('Ninguno', 'None');
  };
  body.innerHTML = `
    <div class="card" style="margin-bottom:var(--space-lg);">
      <div class="card-header"><div class="card-title">${auL('Agregar o cambiar un usuario', 'Add or change a user')}</div></div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <input id="auEmail" type="email" class="form-control" style="max-width:320px;" placeholder="correo@gmail.com">
        <select id="auRole" class="form-control" style="max-width:200px;">
          <option value="viewer">${auL('Lector (ve; edita solo los países asignados)', 'Viewer (edits only assigned countries)')}</option>
          <option value="admin">${auL('Administrador (importa y gestiona)', 'Administrator')}</option>
        </select>
        <button class="btn btn-primary" onclick="auSaveUser()">${auL('Guardar', 'Save')}</button>
      </div>
      <div style="margin-top:12px; font-size:0.8rem;">
        <div style="font-weight:600; margin-bottom:6px;">${auL('Acceso por país', 'Access per country')} <span style="font-weight:400; color:var(--text-muted);">(${auL('los administradores ven y editan todos', 'admins view and edit all')})</span></div>
        <div style="margin-bottom:8px;"><select id="auAllC" class="form-control" style="max-width:300px;" onchange="auToggleAllCountries(this.value)">
          <option value="c">${auL('Elegir país por país', 'Choose per country')}</option>
          <option value="v" selected>${auL('Todos los países: solo ver', 'All countries: view only')}</option>
          <option value="e">${auL('Todos los países: ver y editar', 'All countries: view & edit')}</option></select></div>
        <div style="display:grid; grid-template-columns:repeat(auto-fill,minmax(230px,1fr)); gap:6px 16px;">
          ${cl.map(c => `<label style="display:flex; justify-content:space-between; gap:8px; align-items:center;"><span style="display:inline-flex; align-items:center; gap:7px;">${ctFlag(c, 13)}${auEsc(c.name)}</span>
            <select class="auC form-control" data-c="${auEsc(c.code)}" disabled style="max-width:120px; padding:2px 6px;">
              <option value="n">${auL('Sin acceso', 'No access')}</option><option value="v">${auL('Solo ver', 'View')}</option><option value="e">${auL('Editar', 'Edit')}</option></select></label>`).join('')}
        </div>
        <p style="color:var(--text-muted); margin:8px 0 0;">${auL('"Editar" permite cargar el Target y el Performance y procesar solo en ese país. Ver no permite cambios.', '"Edit" lets them upload and process reports for that country only. View is read-only.')}</p>
      </div>
      <div id="auMsg" style="margin-top:10px; font-size:0.82rem;"></div>
    </div>
    <div class="card">
      <div class="card-header"><div class="card-title">${auL('Usuarios autorizados', 'Authorised users')} (${users.length})</div></div>
      <table class="table" style="width:100%;">
        <thead><tr style="text-align:left;"><th>${auL("Correo", "Email")}</th><th>${auL("Rol", "Role")}</th><th>${auL("Países", "Countries")}</th><th>${auL("Agregado por", "Added by")}</th><th></th></tr></thead>
        <tbody>${users.map(u => `
          <tr>
            <td>${auEsc(u.email)}${u.email === me ? ` <span class="badge badge-primary">${auL('tú', 'you')}</span>` : ''}</td>
            <td><span class="badge ${u.role === 'admin' ? 'badge-warning' : 'badge-info'}">${u.role === 'admin' ? auL('Administrador', 'Administrator') : auL('Lector', 'Viewer')}</span></td>
            <td style="font-size:0.8rem;">${u.role === 'admin' ? auL('Todos', 'All') : auEsc(ctLabel(u))}</td>
            <td style="color:var(--text-muted); font-size:0.8rem;">${u.fixed ? auL('Variable ADMIN_EMAILS', 'ADMIN_EMAILS env') : auEsc((u.addedBy || '') + (u.addedAt ? ' · ' + u.addedAt : ''))}</td>
            <td style="text-align:right; white-space:nowrap;">${u.fixed ? '' : `<button class="btn btn-ghost btn-sm" onclick="auEditUser('${auEsc(u.email)}')">✏️ ${auL('Editar', 'Edit')}</button>`}${u.fixed || u.email === me ? '' : `<button class="btn btn-ghost btn-sm" onclick="auRemoveUser('${auEsc(u.email)}')">🗑️ ${auL('Quitar', 'Remove')}</button>`}</td>
          </tr>`).join('')}
        </tbody>
      </table>
      <p style="font-size:0.74rem; color:var(--text-muted); margin-top:12px;">${auL('Quitar a alguien corta su acceso de inmediato. Cada inicio de sesión, importación y cambio queda en el registro de auditoría.', 'Removing someone cuts access immediately. Logins, imports and changes are audited.')}</p>
    </div>
    <div class="card" style="margin-top:var(--space-lg);">
      <div class="card-header"><div class="card-title">🌎 ${auL('Países', 'Countries')} (${cl.length})</div></div>
      <table class="table" style="width:100%; font-size:0.85rem;">
        <thead><tr style="text-align:left;"><th>${auL('País', 'Country')}</th><th>${auL('Código', 'Code')}</th><th>${auL('Moneda', 'Currency')}</th><th>${auL('Mapa', 'Map')}</th><th></th></tr></thead>
        <tbody>${cl.map(c => `<tr><td><span style="display:inline-flex; align-items:center; gap:8px;">${ctFlag(c, 14)}${auEsc(c.name)}</span></td><td>${auEsc(c.code)}</td><td>${auEsc(c.currency || '')}</td><td>${c.geo ? '✅' : '—'}</td><td style="text-align:right;">${c.custom ? `<button class="btn btn-ghost btn-sm" onclick="auDeleteCountry('${auEsc(c.code)}')">🗑️ ${auL('Borrar', 'Delete')}</button>` : `<span style="font-size:0.72rem; color:var(--text-muted);">${auL('Incluido', 'Built in')}</span>`}</td></tr>`).join('')}</tbody>
      </table>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-top:14px;">
        <input id="auCCode" class="form-control" style="max-width:90px;" maxlength="2" placeholder="EC" title="ISO 3166-1 (2 letras)">
        <input id="auCName" class="form-control" style="max-width:240px;" placeholder="${auL('Nombre del país', 'Country name')}">
        <input id="auCCur" class="form-control" style="max-width:90px;" maxlength="4" value="USD">
        <button class="btn btn-primary" onclick="auCreateCountry()">${auL('Crear país', 'Create country')}</button>
      </div>
      <p style="font-size:0.74rem; color:var(--text-muted); margin-top:10px;">${auL('Cada país tiene sus propios reportes (Target y Performance), dataset y pronósticos. Los países sin mapa funcionan igual, solo que el mapa por departamento no se dibuja.', 'Each country has its own reports, dataset and forecasts. Countries without a map work the same, only the department map is not drawn.')}</p>
      <div id="auCMsg" style="margin-top:6px; font-size:0.82rem;"></div>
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
  const allMode = document.getElementById('auAllC').value;
  let countries, editCountries;
  if (allMode === 'v') { countries = ['*']; editCountries = []; }
  else if (allMode === 'e') { countries = ['*']; editCountries = ['*']; }
  else {
    const sel = [...document.querySelectorAll('.auC')].map(x => [x.dataset.c, x.value]);
    countries = sel.filter(s => s[1] !== 'n').map(s => s[0]);
    editCountries = sel.filter(s => s[1] === 'e').map(s => s[0]);
  }
  if (allMode === 'c' && !countries.length && role !== 'admin') { msg.style.color = 'var(--danger)'; msg.textContent = auL('Asigna al menos un país o elige "Todos los países".', 'Assign at least one country or choose "All countries".'); return; }
  const r = await auJson('/api/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set', email, role, countries, editCountries }) });
  if (r.ok) auRenderAccess(); else { msg.style.color = 'var(--danger)'; msg.textContent = r.data.message || r.data.error; }
}

function auToggleAllCountries(mode) {
  document.querySelectorAll('.auC').forEach(x => { x.disabled = mode !== 'c'; if (mode !== 'c') x.value = 'n'; });
}

async function auEditUser(email) {
  const r = await auJson('/api/admin/users');
  const u = ((r.data && r.data.users) || []).find(x => x.email === email);
  if (!u) return;
  document.getElementById('auEmail').value = u.email;
  document.getElementById('auRole').value = u.role;
  const list = u.countries || ['*'], ed = u.editCountries || [];
  const mode = ed.includes('*') ? 'e' : list.includes('*') ? 'v' : 'c';
  document.getElementById('auAllC').value = mode;
  auToggleAllCountries(mode);
  if (mode === 'c') document.querySelectorAll('.auC').forEach(x => { x.value = ed.includes(x.dataset.c) ? 'e' : (list.includes(x.dataset.c) ? 'v' : 'n'); });
  document.getElementById('auEmail').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function auCreateCountry() {
  const msg = document.getElementById('auCMsg');
  const body = { code: document.getElementById('auCCode').value, name: document.getElementById('auCName').value, currency: document.getElementById('auCCur').value };
  const r = await auJson('/api/admin/countries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.ok) auRenderAccess(); else { msg.style.color = 'var(--danger)'; msg.textContent = r.data.message || r.data.error; }
}

async function auDeleteCountry(code) {
  const typed = prompt(auL(`Se borrará el país ${code} con su dataset, historial, seguimientos y precisión guardada. No se puede deshacer.\n\nEscribe ${code} para confirmar:`,
    `Country ${code} and all its data will be deleted. This cannot be undone.\n\nType ${code} to confirm:`));
  if (typed === null) return;
  const r = await auJson('/api/admin/countries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete', code, confirm: typed }) });
  if (!r.ok) return alert(r.data.message || r.data.error);
  if (typeof store !== 'undefined') await store.clearServerCache(code);      // copia guardada en el navegador
  location.reload();                                                          // refresca el selector de país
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
  // AUTH_BASE_READY: la sesión ya se verificó. AUTH_READY además espera a conocer el país activo (js/countries.js),
  // porque los datos se piden por país.
  window.AUTH_BASE_READY = new Promise(r => { _resolveAuthReady = r; });
  window.AUTH_READY = window.AUTH_BASE_READY.then(async ok => {
    if (ok && window.COUNTRY_READY) { try { await window.COUNTRY_READY; } catch (e) { /* sin país: se usa el predeterminado */ } }
    return ok;
  });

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
