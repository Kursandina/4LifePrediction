// icons.js — Sistema minimalista de iconos vectoriales estilo Apple SF Symbols (stroke redondeado, hereda currentColor).
(function () {
  const S = {
    dashboard: '<rect x="3" y="3" width="8" height="8" rx="2.5"/><rect x="13" y="3" width="8" height="5.5" rx="2.2"/><rect x="13" y="10.5" width="8" height="10.5" rx="2.5"/><rect x="3" y="13" width="8" height="8" rx="2.5"/>',
    today: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.2 10.8 14.5 15.5 9.5"/>',
    affiliates: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 18.5c0-2.6 2.5-4.3 5.5-4.3s5.5 1.7 5.5 4.3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M16.5 14.2c2.2 0 4 1.3 4.2 3.6"/>',
    leaders: '<circle cx="12" cy="9.5" r="5.2"/><path d="M8.8 13.8 7.5 21l4.5-2.2 4.5 2.2-1.3-7.2"/>',
    metrics: '<path d="M4 19h16"/><path d="M5 15l4.5-4.5 3.5 3 6-6.5"/><path d="M15.5 7H19v3.5"/>',
    predictions: '<path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    import: '<path d="M12 3.5v11"/><path d="M8 10.5l4 4 4-4"/><path d="M4 15.5v2.3A2.2 2.2 0 0 0 6.2 20h11.6a2.2 2.2 0 0 0 2.2-2.2v-2.3"/>',
    upload: '<path d="M12 15.5v-11"/><path d="M8 8.5l4-4 4 4"/><path d="M4 15.5v2.3A2.2 2.2 0 0 0 6.2 20h11.6a2.2 2.2 0 0 0 2.2-2.2v-2.3"/>',
    access: '<path d="M12 2.8 19 5.6v5.7c0 4.4-3 8.1-7 9.9-4-1.8-7-5.5-7-9.9V5.6z"/><path d="M9.5 12.2l1.8 1.8 3.5-3.8"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="M16 16l4.5 4.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
    moon: '<path d="M20.2 14.8A8.5 8.5 0 0 1 9.2 3.8a8.5 8.5 0 1 0 11 11z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3.5 9.5h17M3.5 14.5h17"/>',
    sidebar: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9.5 4.5v15"/><path d="M5.8 9h1.4M5.8 12h1.4"/>',
    chevronLeft: '<path d="M14.5 6.5 9 12l5.5 5.5"/>',
    chevronRight: '<path d="M9.5 6.5 15 12l-5.5 5.5"/>',
    menu: '<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>',
    shield: '<path d="M12 3l7 3v5.5c0 4.2-2.9 7.8-7 9.5-4.1-1.7-7-5.3-7-9.5V6z"/><path d="M9.2 12l2 2 3.8-4"/>',
    trendUp: '<path d="M4 17l6-6 4 4 6-7"/><path d="M15 8h5v5"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    bolt: '<path d="M13 2.5 5.5 13h6l-1 8.5L18.5 11h-6z"/>',
    tree: '<circle cx="12" cy="5.5" r="2.3"/><circle cx="6" cy="18" r="2.3"/><circle cx="18" cy="18" r="2.3"/><path d="M12 7.8v3.7M6 15.7v-2.2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2.2"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M5.5 15.5H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8.5a2 2 0 0 1 2 2v.5"/>',
    user: '<circle cx="12" cy="8.2" r="3.6"/><path d="M5 19.5c.4-3.4 3.3-5.3 7-5.3s6.6 1.9 7 5.3"/>',
    message: '<path d="M20 11.5c0 4-3.6 7-8 7-1.2 0-2.4-.2-3.4-.7L4 19l1.2-3.4A6.6 6.6 0 0 1 4 11.5c0-4 3.6-7 8-7s8 3 8 7z"/>',
    alert: '<path d="M12 4.2 3.5 19h17z"/><path d="M12 10v4.2"/><circle cx="12" cy="16.6" r=".8" fill="currentColor" stroke="none"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.2v4.3h-4.3"/>',
    folder: '<path d="M3.5 7.2A2.2 2.2 0 0 1 5.7 5h3.8l2 2.2h6.8a2.2 2.2 0 0 1 2.2 2.2v7.4a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2z"/>',
    table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M9.5 9.5v10"/>',
    check: '<path d="M5 12.5 9.5 17 19 7"/>',
    undo: '<path d="M9 10H5V6"/><path d="M5 10a7 7 0 1 1 2 7.2"/>',
    sparkles: '<path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4.5"/><circle cx="12" cy="8" r=".8" fill="currentColor" stroke="none"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>'
  };

  const UI_ICONS = S;
  globalThis._UI_ICONS = UI_ICONS;
})();

function uiIcon(name, size) {
  const d = _UI_ICONS[name];
  if (!d) return '';
  const sz = size || 18;
  return `<svg class="sf-icon" width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}
if (typeof window !== 'undefined') window.uiIcon = uiIcon;
