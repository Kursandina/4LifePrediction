// Multi-país: selector de país, ?country= en todas las llamadas a la API y datos del país activo (nombre, moneda, mapa).
// Cada país tiene sus propios reportes y dataset en el servidor; aquí solo se elige cuál se está viendo.
const CT = { code: null, list: [], default: 'CO', canCreate: false, loaded: false };

// ───────────── Hora oficial: Colombia (America/Bogota, UTC-5 fijo), sin importar la zona del equipo ─────────────
// Date cuyos getHours()/getDate()/getMonth()… dan la hora de Bogotá. Solo para leer el calendario, no como instante real.
function bogNow() { const d = new Date(); return new Date(d.getTime() + (d.getTimezoneOffset() - 300) * 60000); }
function bogToday() { return new Date(Date.now() - 300 * 60000).toISOString().slice(0, 10); }
// Muestra un instante en hora de Bogotá. Los datos anteriores no traían zona: en la nube eran UTC; en local, hora del equipo.
function bogFormat(iso, locale, opts, naiveIsUtc) {
  const zoned = /(Z|[+-]\d{2}:?\d{2})$/.test(iso);
  const d = new Date(zoned || !naiveIsUtc ? iso : iso + 'Z');
  return isNaN(d) ? '' : d.toLocaleString(locale, { ...opts, timeZone: 'America/Bogota' });
}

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
  badge.textContent = ((typeof AppState !== 'undefined' && AppState.currentLang === 'en') ? 'Importing for ' : 'Importando para ') + ctName() +
    (CT.list.length > 1 ? ' · ' + ((typeof AppState !== 'undefined' && AppState.currentLang === 'en') ? 'each country has its own reports; switch country at the top right' : 'cada país tiene sus propios reportes; cambia de país arriba a la derecha') : '');
  badge.insertAdjacentHTML('afterbegin', ctFlag(ctCurrent()));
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

// Bandera como imagen (img/flags): Windows no dibuja los emojis de banderas, solo muestra las letras.
// El país sale del emoji configurado y no del código: "CA" aquí es Centroamérica (🌎), no Canadá.
function ctFlag(c, h = 15) {
  const emoji = c.flag || '';
  const letters = [...emoji].map(ch => ch.codePointAt(0) - 0x1F1E6).filter(n => n >= 0 && n < 26);
  const iso = letters.length === 2 ? String.fromCharCode(...letters.map(n => 97 + n))
    : (!emoji || emoji.startsWith('🏳')) && /^[A-Z]{2}$/.test(c.code || '') ? c.code.toLowerCase() : '';
  const fallback = `<span style="font-size:${h + 1}px; line-height:1;">🌎</span>`;
  if (!iso) return `<span class="ct-flag" aria-hidden="true">${fallback}</span>`;
  return `<span class="ct-flag" aria-hidden="true"><img src="/img/flags/${iso}.svg" alt="" width="${Math.round(h * 1.5)}" height="${h}" onerror="this.outerHTML='🌎'"></span>`;
}

function ctEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function ctDecorate() {
  if (!CT.loaded || CT.list.length < 1) return;
  const right = document.querySelector('#mainHeader .header-right');
  if (!right || right.querySelector('#ctSelect')) return;
  const cur = ctCurrent(), many = CT.list.length > 1;
  const label = `${ctFlag(cur)}<span class="ct-name">${ctEsc(cur.name)}</span>`;
  const wrap = document.createElement('div');
  wrap.className = 'ct-picker';
  wrap.innerHTML = many
    ? `<button type="button" id="ctSelect" class="ct-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="País: ${ctEsc(cur.name)}" title="${ctEsc(cur.name)}">${label}
         <svg class="ct-caret" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5"/></svg></button>
       <div class="ct-menu" role="listbox" aria-label="País" hidden>${CT.list.map(c => `<button type="button" role="option" class="ct-option" data-code="${ctEsc(c.code)}" aria-selected="${c.code === cur.code}">
         ${ctFlag(c, 17)}<span>${ctEsc(c.name)}</span>${c.code === cur.code ? '<span class="ct-check" aria-hidden="true">✓</span>' : ''}</button>`).join('')}</div>`
    : `<span id="ctSelect" class="ct-btn" title="${ctEsc(cur.name)}" style="cursor:default;">${label}</span>`;
  right.insertBefore(wrap, right.firstChild);
  if (!many) return;
  const btn = wrap.querySelector('.ct-btn'), menu = wrap.querySelector('.ct-menu'), opts = [...menu.children];
  const toggle = open => {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) (opts.find(o => o.getAttribute('aria-selected') === 'true') || opts[0]).focus();
  };
  btn.onclick = () => toggle(menu.hidden);
  menu.onclick = e => { const o = e.target.closest('.ct-option'); if (o) { toggle(false); ctSet(o.dataset.code); } };
  wrap.onkeydown = e => {
    if (e.key === 'Escape' && !menu.hidden) { toggle(false); btn.focus(); return; }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    if (menu.hidden) return toggle(true);
    opts[(opts.indexOf(document.activeElement) + step + opts.length) % opts.length].focus();
  };
  wrap.addEventListener('focusout', e => { if (e.relatedTarget && !wrap.contains(e.relatedTarget)) toggle(false); });
}
document.addEventListener('click', e => {
  const w = document.querySelector('.ct-picker');
  const m = w && !w.contains(e.target) && w.querySelector('.ct-menu:not([hidden])');
  if (m) { m.hidden = true; w.querySelector('.ct-btn').setAttribute('aria-expanded', 'false'); }
});
