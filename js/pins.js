// Pines de rango pequeños.
// Si existe img/ranks/<rankId>.png (o .webp/.svg según PIN_EXT) se usa el pin original de 4Life;
// si no, se dibuja una insignia SVG con el color del rango. Los ids son los de RANKS (p. ej. diamond_elite).
const PIN_EXT = 'png';

function rankPinSvg(rankId) {
  const r = RANKS.find(x => x.id === rankId) || RANKS[0];
  const elite = /_elite$/.test(r.id);
  const c = r.color;
  const lvl = r.level || 0;
  const ring = elite ? `<circle cx="12" cy="12" r="11" fill="none" stroke="${c}" stroke-width="1.4" opacity=".55"/>` : '';
  const fs = lvl >= 10 ? 8.5 : 10.5;
  return `<svg class="rank-pin-svg" viewBox="0 0 24 24" width="18" height="18" role="img" aria-label="${r.name.es}">${ring}
    <path d="M12 2.2 20.2 6v6.6c0 4.2-3.3 7.9-8.2 9.2-4.9-1.3-8.2-5-8.2-9.2V6z" fill="${c}" stroke="rgba(0,0,0,.25)" stroke-width=".8"/>
    <path d="M12 2.2 20.2 6v3.2H3.8V6z" fill="#fff" opacity=".22"/>
    <text x="12" y="15.6" text-anchor="middle" font-size="${fs}" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">${lvl || '•'}</text></svg>`;
}

function rankPinFallback(img) {
  const holder = document.createElement('span');
  holder.innerHTML = rankPinSvg(img.getAttribute('data-rank'));
  if (img.parentNode) img.parentNode.replaceChild(holder.firstElementChild, img);
}

let PIN_IMAGES = false;   // se activa solo si existen los pines originales en img/ranks/

function rankPin(rankId) {
  const r = RANKS.find(x => x.id === rankId);
  if (!r || r.id === 'affiliate') return r ? r.icon : '';
  if (!PIN_IMAGES) return `<span class="rank-pin">${rankPinSvg(rankId)}</span>`;
  return `<span class="rank-pin"><img src="img/ranks/${rankId}.${PIN_EXT}" data-rank="${rankId}" alt="${r.name.es}" title="${r.name.es}" loading="lazy" onerror="rankPinFallback(this)"></span>`;
}

function applyRankPins() { RANKS.forEach(r => { if (r.id !== 'affiliate') r.icon = rankPin(r.id); }); }
applyRankPins();

// Una sola sonda: si el primer pin original existe se usan las imágenes; si no, no se piden (evita 404 en consola).
(function () {
  const probe = new Image();
  probe.onload = () => { PIN_IMAGES = true; applyRankPins(); };
  probe.src = `img/ranks/builder.${PIN_EXT}`;
})();
