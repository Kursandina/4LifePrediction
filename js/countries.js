// Multi-país: selector de país, ?country= en todas las llamadas a la API y datos del país activo (nombre, moneda, mapa).
// Cada país tiene sus propios reportes y dataset en el servidor; aquí solo se elige cuál se está viendo.
const CT = { code: null, list: [], default: 'CO', canCreate: false, loaded: false };

(function () {
  const KEY = '4life_country';
  try { CT.code = (new URLSearchParams(location.search).get('country') || localStorage.getItem(KEY) || '').toUpperCase() || null; } catch (e) { /* sin almacenamiento */ }

  // Agrega ?country=XX a las llamadas que dependen del país (no a /api/auth, /api/admin ni /api/countries)
  function needsCountry(url) {
    if (typeof url !== 'string') return false;
    if (url.startsWith('/data/dataset.json')) return true;
    if (!url.startsWith('/api/')) return false;
    return !/^\/api\/(auth|admin|countries)(\/|\?|$)/.test(url);
  }
  const baseFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      if (CT.code && needsCountry(input) && !/[?&]country=/.test(input)) {
        input += (input.includes('?') ? '&' : '?') + 'country=' + encodeURIComponent(CT.code);
      }
    } catch (e) { /* nada */ }
    return baseFetch(input, init);
  };

  // Carga los países permitidos para este usuario y valida el país guardado
  window.COUNTRY_READY = (async function () {
    let ok = true;
    for (let i = 0; i < 100 && !window.AUTH_BASE_READY; i++) await new Promise(r => setTimeout(r, 20));
    if (window.AUTH_BASE_READY) ok = await window.AUTH_BASE_READY;
    if (!ok) return false;
    try {
      const r = await baseFetch('/api/countries', { credentials: 'same-origin', cache: 'no-store' });
      if (!r.ok) return false;
      const d = await r.json();
      CT.list = d.countries || [];
      CT.default = d.default || 'CO';
      CT.canCreate = !!d.canCreate;
      if (!CT.list.some(c => c.code === CT.code)) CT.code = CT.default;
      CT.loaded = true;
      try { localStorage.setItem(KEY, CT.code); } catch (e) { /* nada */ }
      ctDecorate();
      return true;
    } catch (e) { return false; }
  })();

  // app.js se carga después de este archivo: el encabezado se envuelve cuando el DOM está listo
  // (este listener se registra antes que el de app.js, así que corre primero)
  window.addEventListener('DOMContentLoaded', () => {
    const base = window.renderHeader;
    if (typeof base !== 'function') return;
    window.renderHeader = function () { const r = base.apply(this, arguments); ctDecorate(); return r; };
  });
})();

function ctCurrent() { return CT.list.find(c => c.code === CT.code) || { code: CT.code || 'CO', name: 'Colombia', flag: '🇨🇴', currency: 'COP', geo: 'colombia.json' }; }
function ctName() { return ctCurrent().name; }
function ctCurrency() { return ctCurrent().currency || 'USD'; }
function ctGeoUrl() { const c = ctCurrent(); return c.geo ? '/data/geo/' + c.geo : null; }

function ctSet(code) {
  if (!code || code === CT.code) return;
  CT.code = code;
  try {
    localStorage.setItem('4life_country', code);
    localStorage.removeItem('4life_data');          // el caché local es de otro país
  } catch (e) { /* nada */ }
  location.reload();
}

// ¿Puede el usuario actual cargar/procesar datos del país activo? (admin, o permiso de edición sobre ese país)
function ctCanEdit() {
  const me = (typeof AUTH !== 'undefined' && AUTH.me) || null;
  if (!me || me.open || me.role === 'admin') return true;
  const ed = me.editCountries || [];
  return ed.includes('*') || ed.includes(ctCurrent().code);
}

// En la página de importación, indica claramente para qué país se están cargando los reportes
function ctImportBadge() {
  const area = document.getElementById('contentArea');
  if (!area || !CT.loaded || area.querySelector('#ctImportBadge')) return;
  const h1 = area.querySelector('.page-header h1');
  if (!h1 || !/Importar y Procesar|Import and Process/.test(h1.textContent)) return;
  const badge = document.createElement('div');
  badge.id = 'ctImportBadge';
  badge.style.cssText = 'display:inline-flex; align-items:center; gap:8px; margin-top:6px; padding:5px 12px; border-radius:999px; background:rgba(99,102,241,.12); font-weight:700; font-size:0.85rem;';
  badge.textContent = (ctCurrent().flag || '') + ' ' + ((typeof AppState !== 'undefined' && AppState.currentLang === 'en') ? 'Importing for ' : 'Importando para ') + ctName() +
    (CT.list.length > 1 ? ' · ' + ((typeof AppState !== 'undefined' && AppState.currentLang === 'en') ? 'each country has its own reports; switch country at the top right' : 'cada país tiene sus propios reportes; cambia de país arriba a la derecha') : '');
  h1.parentElement.appendChild(badge);
  if (!ctCanEdit()) {
    const en = typeof AppState !== 'undefined' && AppState.currentLang === 'en';
    badge.textContent = '👁 ' + (en ? 'View only: ' : 'Solo lectura: ') + ctName();
    [...area.children].forEach(el => { if (!el.contains(h1)) el.remove(); });
    const note = document.createElement('div');
    note.className = 'card';
    note.style.cssText = 'margin-top:16px; padding:20px;';
    note.innerHTML = '🔒 ' + (en
      ? 'You can view ' + ctName() + ' but not import or process its reports. Ask an administrator for edit access to this country.'
      : 'Puedes ver ' + ctName() + ', pero no importar ni procesar sus reportes. Pide a un administrador el permiso de edición para este país.');
    area.appendChild(note);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const area = document.getElementById('contentArea');
  if (area) new MutationObserver(ctImportBadge).observe(area, { childList: true });
});

function ctDecorate() {
  if (!CT.loaded || CT.list.length < 1) return;
  const right = document.querySelector('#mainHeader .header-right');
  if (!right || right.querySelector('#ctSelect')) return;
  const wrap = document.createElement('label');
  wrap.title = 'País';
  wrap.style.cssText = 'display:flex; align-items:center; gap:6px; font-size:0.82rem; color:var(--text-secondary);';
  const many = CT.list.length > 1;
  wrap.innerHTML = many
    ? `<select id="ctSelect" onchange="ctSet(this.value)" aria-label="País" style="padding:7px 10px; border-radius:var(--radius-md, 10px); border:1px solid var(--border, #d9dce3); background:var(--bg-card, #fff); color:var(--text-primary, #111); font-weight:600; cursor:pointer;">
         ${CT.list.map(c => `<option value="${c.code}" ${c.code === CT.code ? 'selected' : ''}>${c.flag || ''} ${c.name}</option>`).join('')}
       </select>`
    : `<span id="ctSelect" style="font-weight:600;">${ctCurrent().flag || ''} ${ctName()}</span>`;
  right.insertBefore(wrap, right.firstChild);
}
