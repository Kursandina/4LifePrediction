// Rutas con URL: cada página tiene su dirección (#/metricas, #/predicciones, #/afiliado/123…)
// así el botón "atrás/adelante" del navegador, los favoritos y recargar (F5) funcionan.
(function () {
  const SLUG = {
    dashboard: 'panel', today: 'hoy', affiliates: 'afiliados', leaders: 'lideres',
    analysis: 'metricas', predictions: 'predicciones', import: 'importar',
    organization: 'organizacion', access: 'accesos', opportunities: 'oportunidades',
    'affiliate-detail': 'afiliado', 'leader-detail': 'lider'
  };
  const PAGE = {};
  Object.keys(SLUG).forEach(k => { PAGE[SLUG[k]] = k; });

  const baseNavigate = window.navigateTo;
  let fromUrl = false;      // true mientras se navega por un cambio de URL (atrás/adelante/carga)
  let started = false;      // la primera navegación de la app respeta la URL con la que se abrió

  function hashFor(page, data) {
    const slug = SLUG[page];
    if (!slug) return null;
    if ((page === 'affiliate-detail' || page === 'leader-detail') && data) {
      return '#/' + slug + '/' + encodeURIComponent(data);
    }
    return '#/' + slug;
  }

  function parseHash() {
    const m = (location.hash || '').match(/^#\/([a-z-]+)(?:\/(.+))?$/);
    if (!m || !PAGE[m[1]]) return null;
    const page = PAGE[m[1]];
    const data = m[2] ? decodeURIComponent(m[2]) : null;
    if ((page === 'affiliate-detail' || page === 'leader-detail') && !data) return null;
    return { page, data };
  }

  window.navigateTo = function (page, data) {
    if (!started) {
      started = true;
      const r = parseHash();
      if (r && page === 'dashboard') { page = r.page; data = r.data; }
    }
    const h = hashFor(page, data);
    if (h && !fromUrl && location.hash !== h) {
      try { history.pushState(null, '', h); } catch (e) { /* sin historial */ }
    } else if (h && fromUrl && location.hash !== h) {
      try { history.replaceState(null, '', h); } catch (e) { /* nada */ }
    }
    return baseNavigate.call(this, page, data === undefined ? null : data);
  };

  function onUrlChange() {
    const r = parseHash();
    if (!r) return;
    fromUrl = true;
    try { window.navigateTo(r.page, r.data); } finally { fromUrl = false; }
  }
  window.addEventListener('popstate', onUrlChange);
  window.addEventListener('hashchange', onUrlChange);   // si alguien edita la URL a mano
})();
