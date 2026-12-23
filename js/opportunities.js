// Oportunidades: recuperar rango, primeros 90 días, reactivación, riesgo a 3 meses, logros y vista de países.
const OPP = { tab: 'recover', countries: null, countriesError: false };
const OPP_LIMIT = 100;

function oppEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function oppNum(n) { return Math.round(Number(n) || 0).toLocaleString('es-CO'); }
function oppRank(id) { return RANKS.find(r => r.id === id) || RANKS[0]; }

// ───────────── 8 · Recuperar rango ─────────────
// Hoy califica por debajo de su rango más alto. Solo Target Report: es donde hay inscritos y piernas verificables.
function oppRecover() {
  const out = [];
  let outside = 0;
  for (const a of store.affiliates) {
    if (a.rankId === 'preferred_customer') continue;
    const high = oppRank(a.highestRank), qual = oppRank(a.qualifyingRankId || a.rankId);
    if (high.level < 2 || qual.level >= high.level) continue;
    if (!a.inTargetReport) { outside++; continue; }
    const ev = store._evalFactorsForRank(a, high, high.level, qual.level);
    const missing = ev.factors.filter(f => !f.met);
    // Se penaliza el requisito más débil: el promedio solo haría ver cerca a quien no tiene ninguna pierna
    const weakest = Math.min(1, ...ev.factors.map(f => f.progress));
    const score = Math.round(ev.overallProgress * (0.5 + 0.5 * weakest) * 100);
    // Cumplir en papel sin que el reporte lo suba no es 100%: falta algo que no se puede verificar
    out.push({ a, high, qual, missing, progress: Math.min(99, score) });
  }
  out.sort((x, y) => y.progress - x.progress || x.missing.length - y.missing.length || y.high.level - x.high.level);
  return { rows: out, outside };
}

function oppGapText(f) {
  const gap = oppNum(Math.max(0, f.required - f.current));
  const label = { vp: 'VP', front: 'inscritos frontales', enrolled: 'inscritos totales', lp3: 'LP en 3 niveles', ov: 'OV',
    legs: `piernas${f.legRank ? ' ' + getRankName(f.legRank) : ''}` }[f.key] || f.key;
  return `${gap} ${label}`;
}

// ───────────── 10 · Primeros 90 días ─────────────
// No hay fecha de inscripción en los reportes: "nuevo" = su primer volumen de los últimos 12 meses está en
// el mes en curso o en los dos cerrados anteriores. Puede incluir a alguien que regresa tras más de un año.
function oppNewcomers() {
  const months = (store.datasetMeta && store.datasetMeta.monthsTracked) || store.getMonthKeys().slice().reverse();
  const closed = [...months].sort().reverse().slice(0, 12);
  const recent = new Set(closed.slice(0, 2));
  const out = [];
  for (const a of store.affiliates) {
    if (a.rankId === 'preferred_customer' || oppRank(a.highestRank).level >= 4) continue;
    const vps = {};
    let older = false;
    for (const h of a.history || []) {
      if (!((h.vp || 0) > 0 || (h.lp3 || 0) > 0 || (h.ov || 0) > 0)) continue;
      if (h.month === store.activeMonth) continue;
      if (recent.has(h.month)) vps[h.month] = h.vp || 0;
      else if (closed.includes(h.month)) { older = true; break; }
    }
    if (older) continue;
    const cur = a.inTargetReport ? (a.vp || 0) : null;
    const first = Object.keys(vps).sort()[0] || (cur > 0 ? store.activeMonth : null);
    if (!first) continue;
    const last = closed[0] ? (vps[closed[0]] || 0) : 0;
    // 0 = ayudar ya (venía activo y va por debajo), 1 = aún no llega, 2 = ya activo, 3 = sin dato del mes
    const state = cur == null ? 3 : cur >= 100 ? 2 : last >= 100 ? 0 : 1;
    out.push({ a, first, last, cur, state });
  }
  out.sort((x, y) => x.state - y.state || y.last - x.last || (y.cur || 0) - (x.cur || 0));
  return out;
}

const OPP_STATE = [
  ['Venía activo y va por debajo', 'var(--danger)'], ['Aún no llega a 100 VP', 'var(--amber)'],
  ['Activo este mes', 'var(--success)'], ['Sin dato del mes en curso', 'var(--text-muted)'],
];

// ───────────── Permanencia (retention.py) ─────────────
// Personas que tienen la predicción `key`, de mayor a menor. Quien ya tiene 100 VP este mes no necesita reactivarse.
function oppOutlook(key) {
  const out = [];
  for (const a of store.affiliates) {
    const p = a.outlook ? a.outlook[key] : null;
    if (p == null) continue;
    const cur = a.inTargetReport ? (a.vp || 0) : null;
    if (key === 'react3' && cur >= 100) continue;
    const h = (a.history || []).filter(m => m.month !== store.activeMonth);
    const lastActive = h.filter(m => (m.vp || 0) >= 100).map(m => m.month).sort().pop();
    out.push({ a, p, cur, lastActive });
  }
  // A igual probabilidad, primero quien más rango ha tenido
  out.sort((x, y) => y.p - x.p || oppRank(y.a.highestRank).level - oppRank(x.a.highestRank).level);
  return out;
}

// Qué tan confiable es esa predicción, según su validación con meses que el modelo no vio
function oppQuality(key) {
  const fm = store.forecastModel && store.forecastModel.retention;
  const m = fm && fm.metrics && fm.metrics[key];
  if (!m) return '⚠️ No hay historial suficiente para calcular esta predicción en este país.';
  if (m.auc == null) return `⚠️ Entrenado con ${oppNum(m.samples)} casos, pero sin datos suficientes para comprobar su acierto: tómalo como orientación.`;
  const how = m.method === 'personas' ? 'con personas que el modelo no vio (prueba menos exigente que con meses posteriores)' : 'en meses que el modelo no vio';
  return `Acierto comprobado ${how}: AUC ${m.auc} (0,5 es azar, 1 es perfecto) sobre ${oppNum(m.validationN)} casos; pasó en el ${m.baseRate}%.`;
}

function oppPct(p) { return p == null ? '—' : `<strong>${Math.round(p)}%</strong>`; }

// ───────────── 11 · Logros y aniversarios ─────────────
function oppAchievements() {
  const active = store.activeMonth || bogToday().slice(0, 7);
  const [y, m] = active.split('-').map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  const nextMm = String(m === 12 ? 1 : m + 1).padStart(2, '0');
  const out = [];
  let dated = 0;
  for (const a of store.affiliates) {
    if (a.advancedThisMonth) out.push({ a, kind: 0, rank: oppRank(a.qualifyingRankId), when: active });
    const dates = Object.entries(a.rankDates || {});
    if (!dates.length) continue;
    dated++;
    // Un solo aviso por persona y tipo: el del rango más alto
    dates.sort((p, q) => oppRank(q[0]).level - oppRank(p[0]).level);
    const seen = new Set();
    for (const [rankId, when] of dates) {
      const years = y - Number(when.slice(0, 4)), mm = when.slice(5, 7);
      let kind = null;
      if (when === active || when === prev) kind = a.advancedThisMonth ? null : 1;
      else if (mm === active.slice(5, 7) && years >= 1) kind = 2;
      else if (mm === nextMm && Number(when.slice(0, 4)) < (m === 12 ? y + 1 : y)) kind = 3;
      if (kind == null || seen.has(kind)) continue;
      seen.add(kind);
      out.push({ a, kind, rank: oppRank(rankId), when, years: kind === 3 ? years + (m === 12 ? 1 : 0) : years });
    }
  }
  out.sort((p, q) => p.kind - q.kind || q.rank.level - p.rank.level);
  return { rows: out, hasDates: dated > 0 };
}

const OPP_KIND = ['Subió este mes', 'Rango alcanzado hace poco', 'Aniversario este mes', 'Aniversario el próximo mes'];

function oppDetail(x) {
  if (x.kind >= 2) return `${x.years} año${x.years === 1 ? '' : 's'} desde ${formatMonthLong(x.when)}`;
  return formatMonthLong(x.when);
}

// ───────────── Mensajes ─────────────
function oppMessage(kind, id) {
  const a = store.affiliates.find(x => String(x.id) === String(id));
  if (!a) return '';
  const name = actFirstName(a.name);
  if (kind === 'recover') {
    const x = oppRecover().rows.find(r => r.a === a);
    if (!x) return '';
    const miss = x.missing.map(oppGapText).join(' y ');
    return `Hola ${name} 👋 Ya lograste ser ${getRankName(x.high.id)} y sé que puedes recuperarlo. ${miss ? `Según el último reporte te faltan ${miss}. ` : ''}¿Armamos juntos el plan?`;
  }
  if (kind === 'react') return `Hola ${name} 👋 Hace un tiempo que no veo tu pedido y quería saber cómo estás. Con 100 VP vuelves a estar activo. ¿Te ayudo a armarlo?`;
  if (kind === 'risk') return `Hola ${name} 👋 ¿Cómo vas? Quiero acompañarte para que sigas activo estos próximos meses. ¿Programamos tu pedido?`;
  if (kind === 'new') {
    const x = oppNewcomers().find(r => r.a === a);
    if (x && x.cur != null && x.cur >= 100) return `Hola ${name} 👋 ¡Qué buen arranque! Ya estás activo este mes. ¿Hablamos de tu siguiente meta?`;
    return `Hola ${name} 👋 Quiero acompañarte en tus primeros meses. ${x && x.cur != null ? `Este mes llevas ${oppNum(x.cur)} VP y la meta para estar activo es 100. ` : ''}¿Te ayudo con tu pedido o con alguna duda?`;
  }
  const x = oppAchievements().rows.find(r => r.a === a && `ach${r.kind}` === kind);
  if (!x) return '';
  if (x.kind >= 2) return `¡Feliz aniversario, ${name}! 🎉 ${x.kind === 3 ? 'El próximo mes' : 'Este mes'} se cumple${x.years === 1 ? '' : 'n'} ${x.years} año${x.years === 1 ? '' : 's'} desde que alcanzaste ${getRankName(x.rank.id)}. ¡Orgullo del equipo!`;
  return `¡Felicitaciones, ${name}! 🎉 Alcanzaste ${getRankName(x.rank.id)}. Un logro muy merecido, ¡vamos por más!`;
}

function oppCopy(el) { actCopy(oppMessage(el.dataset.kind, el.dataset.id), 'Mensaje copiado'); }

function oppContact(a, kind) {
  const phone = normalizePhoneCO(a.phone);
  const attrs = `data-kind="${kind}" data-id="${oppEsc(a.id)}"`;
  const wa = phone ? `<a class="btn btn-xs btn-primary" href="https://wa.me/${phone}?text=${encodeURIComponent(oppMessage(kind, a.id))}" target="_blank" rel="noopener noreferrer">${uiIcon('message', 13)} WhatsApp</a>` : '';
  return `<td style="white-space:nowrap;">${wa}
    <button class="btn btn-xs btn-ghost" ${attrs} onclick="oppCopy(this)" title="Copiar mensaje">${uiIcon('copy', 14)}</button>
    <button class="btn btn-xs btn-ghost" data-id="${oppEsc(a.id)}" onclick="navigateTo('affiliate-detail', this.dataset.id)" title="Ver perfil">${uiIcon('user', 14)}</button></td>`;
}

function oppPerson(a) {
  return `<td style="min-width:190px;"><div class="user-name">${oppEsc(a.name)}</div>
    <div class="user-id">ID ${oppEsc(a.id)}${a.enrollerName ? ' · Matric.: ' + oppEsc(a.enrollerName) : ''}</div></td>`;
}

function oppTable(head, rows, total, empty) {
  return `<div class="card" style="padding:0;"><div class="table-scroll"><table class="data-table">
    <thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows || `<tr><td colspan="${head.length}" style="text-align:center; padding:32px; color:var(--text-muted);">${empty}</td></tr>`}</tbody>
  </table></div>${total > OPP_LIMIT ? `<div style="padding:10px 18px; font-size:0.76rem; color:var(--text-muted);">Se muestran ${OPP_LIMIT} de ${oppNum(total)}. Excel los trae todos.</div>` : ''}</div>`;
}

function oppNote(text) { return `<p style="font-size:0.8rem; color:var(--text-muted); margin:0 0 12px;">${text}</p>`; }

// ───────────── 15 · Países ─────────────
async function oppLoadCountries() {
  OPP.countries = 'loading';
  OPP.countriesError = false;
  try {
    const r = await fetch('/api/countries/summary', { cache: 'no-store', credentials: 'same-origin' });
    if (!r.ok) throw new Error(r.status);
    OPP.countries = (await r.json()).countries || [];
  } catch (e) { OPP.countries = null; OPP.countriesError = true; }
  if (AppState.currentPage === 'opportunities' && OPP.tab === 'countries') navigateTo('opportunities');
}

function oppCountriesHtml() {
  if (OPP.countriesError) return `<div class="card" style="padding:20px;">No se pudo cargar el resumen (se necesita el servidor).
    <button class="btn btn-sm btn-secondary" onclick="oppLoadCountries()">Reintentar</button></div>`;
  if (!Array.isArray(OPP.countries)) {
    if (OPP.countries !== 'loading') oppLoadCountries();
    return `<div class="card" style="padding:20px;">Calculando el resumen de todos los países…</div>`;
  }
  const withData = OPP.countries.filter(c => c.data);
  const sum = k => withData.reduce((s, c) => s + (c.data[k] || 0), 0);
  const latest = withData.map(c => c.data.activeMonth).sort().pop();
  const cells = d => [d.inTarget, d.activeNow, d.activeLastClosed, d.advancedThisMonth, d.ready].map(v => `<td>${v == null ? '—' : oppNum(v)}</td>`).join('')
    + `<td>${d.expected1}</td><td>${d.expected3}</td><td>${oppNum(d.atRisk)}</td>`;
  const rows = OPP.countries.map(c => {
    const name = `<td style="white-space:nowrap;">${ctFlag(c)} <strong>${oppEsc(c.name)}</strong></td>`;
    if (!c.data) return `<tr>${name}<td colspan="9" style="color:var(--text-muted);">${c.error ? 'No se pudo leer su dataset' : 'Sin datos cargados'}</td></tr>`;
    const old = c.data.activeMonth !== latest ? ' <span title="Más antiguo que los demás">⚠️</span>' : '';
    return `<tr>${name}<td style="white-space:nowrap;">${formatMonthShort(c.data.activeMonth)}${old}</td>${cells(c.data)}</tr>`;
  });
  const total = withData.length > 1 ? `<tr style="font-weight:800;"><td>Total</td><td></td>${cells({
    inTarget: sum('inTarget'), activeNow: sum('activeNow'), activeLastClosed: sum('activeLastClosed'), advancedThisMonth: sum('advancedThisMonth'),
    ready: sum('ready'), expected1: Math.round(sum('expected1') * 10) / 10, expected3: Math.round(sum('expected3') * 10) / 10, atRisk: sum('atRisk') })}</tr>` : '';
  return oppNote('«Ascensos esperados» es la suma de las probabilidades del modelo de cada país. ⚠️ marca datos de un mes más antiguo, que no conviene comparar.')
    + oppTable(['País', 'Mes', 'En Target', 'Activos hoy (Target)', 'Activos último cierre', 'Subieron', 'Listos', 'Esperados 1m', 'Esperados 3m', 'En riesgo'],
      rows.join('') + total, 0, 'No hay países');
}

// ───────────── Página ─────────────
function oppSetTab(tab) {
  OPP.tab = tab;
  if (tab === 'countries') OPP.countries = null;          // siempre fresco al entrar
  navigateTo('opportunities');
}

function oppExport() {
  const base = a => ({ 'ID': a.id, 'Nombre': a.name, 'Teléfono': a.phone || '', 'Departamento': a.department || '', 'Matriculador': a.enrollerName || '' });
  if (OPP.tab === 'recover') return downloadRows(oppRecover().rows.map(x => ({ ...base(x.a), 'Rango más alto': getRankName(x.high.id),
    'Califica hoy': getRankName(x.qual.id), 'Avance %': x.progress, 'Le falta': x.missing.map(oppGapText).join(' | ') })), 'Recuperar rango', 'recuperar_rango');
  if (OPP.tab === 'new') return downloadRows(oppNewcomers().map(x => ({ ...base(x.a), 'Primer mes': x.first, 'VP último cierre': x.last,
    'VP mes actual': x.cur == null ? '' : x.cur, 'Estado': OPP_STATE[x.state][0],
    'Activo a 3 meses %': (x.a.outlook || {}).stay3 ?? '', 'Activo a 6 meses %': (x.a.outlook || {}).stay6 ?? '' })), 'Primeros 90 dias', 'primeros_90_dias');
  if (OPP.tab === 'react' || OPP.tab === 'risk') {
    const react = OPP.tab === 'react';
    return downloadRows(oppOutlook(react ? 'react3' : 'risk3').map(x => ({ ...base(x.a), 'Rango más alto': getRankName(x.a.highestRank),
      'Último mes activo': x.lastActive || '', [react ? 'Prob. de volver (3 meses) %' : 'Riesgo de caer (3 meses) %']: x.p })),
      react ? 'Reactivacion' : 'Riesgo 3 meses', react ? 'reactivacion' : 'riesgo_3_meses');
  }
  return downloadRows(oppAchievements().rows.map(x => ({ ...base(x.a), 'Tipo': OPP_KIND[x.kind], 'Rango': getRankName(x.rank.id), 'Fecha': x.when })), 'Logros', 'logros');
}

function renderOpportunitiesPage() {
  const title = `<h1 class="page-title-icon">${uiIcon('trendUp', 24)} Oportunidades</h1>`;
  const tabs = [['recover', 'Recuperar rango'], ['new', 'Primeros 90 días'], ['react', 'Reactivar'], ['risk', 'Riesgo 3 meses'], ['achievements', 'Logros y aniversarios'], ['countries', 'Países']];
  const chips = `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">${tabs.map(([k, l]) =>
    `<button class="btn btn-sm ${OPP.tab === k ? 'btn-primary' : 'btn-secondary'}" onclick="oppSetTab('${k}')">${l}</button>`).join('')}</div>`;
  const header = btn => `<div class="page-header"><div>${title}<p>A quién acompañar, recuperar, reactivar y felicitar.</p></div>${btn}</div>${chips}`;

  if (OPP.tab === 'countries') return header('') + oppCountriesHtml();
  if (!store.affiliates.length) return header('') + `<div class="empty-state"><h3>${t('noData')}</h3><p>${t('noDataDesc')}</p></div>`;

  const excel = `<button class="btn btn-secondary btn-sm" onclick="oppExport()">📊 Excel</button>`;
  if (OPP.tab === 'recover') {
    const { rows, outside } = oppRecover();
    const html = rows.slice(0, OPP_LIMIT).map(x => `<tr>${oppPerson(x.a)}
      <td>${x.high.icon} ${oppEsc(getRankName(x.high.id))}</td><td>${oppEsc(getRankName(x.qual.id))}</td><td><strong>${x.progress}%</strong></td>
      <td style="max-width:320px;">${x.missing.length ? oppEsc(x.missing.map(oppGapText).join(' · ')) : 'Cumple en papel: revisar piernas independientes y volumen'}</td>
      ${oppContact(x.a, 'recover')}</tr>`).join('');
    return header(excel) + oppNote(`${oppNum(rows.length)} personas califican hoy por debajo de su rango más alto, ordenadas por cercanía.${outside ? ` Otras ${oppNum(outside)} no están en el Target Report y no se pueden evaluar.` : ''}`)
      + oppTable(['Afiliado', 'Rango más alto', 'Califica hoy', 'Cercanía', 'Le falta', 'Contactar'], html, rows.length, 'Nadie por debajo de su rango más alto 🎉');
  }
  if (OPP.tab === 'new') {
    const rows = oppNewcomers();
    const html = rows.slice(0, OPP_LIMIT).map(x => `<tr>${oppPerson(x.a)}
      <td>${formatMonthShort(x.first)}</td><td>${oppNum(x.last)}</td><td>${x.cur == null ? '—' : oppNum(x.cur)}</td>
      <td><span class="badge" style="color:${OPP_STATE[x.state][1]};">${OPP_STATE[x.state][0]}</span></td>
      <td>${oppPct((x.a.outlook || {}).stay3)}</td><td>${oppPct((x.a.outlook || {}).stay6)}</td>${oppContact(x.a, 'new')}</tr>`).join('');
    const mirror = store.network && store.network.current && store.network.current.volumeMirror;
    return header(excel) + oppNote(`${oppNum(rows.length)} personas cuyo primer volumen en los últimos 12 meses es de hace 3 meses o menos. Puede incluir a quien regresa tras más de un año.${mirror && mirror.likelyNotStarted ? ' ⚠️ El VP del mes actual todavía repite el del mes cerrado.' : ''}`) + oppNote(`Seguir activo a 3 meses: ${oppQuality('stay3')}`) + oppNote(`A 6 meses: ${oppQuality('stay6')}`)
      + oppTable(['Afiliado', 'Primer mes', 'VP último cierre', 'VP mes actual', 'Estado', 'Activo a 3m', 'Activo a 6m', 'Contactar'], html, rows.length, 'No hay personas nuevas en los últimos 3 meses');
  }
  if (OPP.tab === 'react' || OPP.tab === 'risk') {
    const react = OPP.tab === 'react', key = react ? 'react3' : 'risk3';
    const rows = oppOutlook(key);
    const missing = !store.affiliates.some(a => a.outlook && Object.keys(a.outlook).length);
    const html = rows.slice(0, OPP_LIMIT).map(x => `<tr>${oppPerson(x.a)}
      <td>${oppRank(x.a.highestRank).icon} ${oppEsc(getRankName(x.a.highestRank))}</td>
      <td>${x.lastActive ? formatMonthLong(x.lastActive) : '—'}</td><td>${oppPct(x.p)}</td>${oppContact(x.a, react ? 'react' : 'risk')}</tr>`).join('');
    return header(excel) + oppNote(missing ? '⚠️ Vuelve a procesar los reportes para calcular estas predicciones.'
      : (react ? `${oppNum(rows.length)} personas que estuvieron activas y hoy no, ordenadas por probabilidad de volver a 100 VP en los próximos 3 meses.`
        : `${oppNum(rows.length)} personas activas al último cierre, ordenadas por probabilidad de bajar de 100 VP en alguno de los próximos 3 meses.`) + ' ' + oppQuality(key))
      + oppTable(['Afiliado', 'Rango más alto', 'Último mes activo', react ? 'Prob. de volver' : 'Riesgo', 'Contactar'], html, rows.length, 'Sin personas para esta lista');
  }
  const { rows, hasDates } = oppAchievements();
  const html = rows.slice(0, OPP_LIMIT).map(x => `<tr>${oppPerson(x.a)}
    <td>${OPP_KIND[x.kind]}</td><td>${x.rank.icon} ${oppEsc(getRankName(x.rank.id))}</td><td>${oppDetail(x)}</td>${oppContact(x.a, 'ach' + x.kind)}</tr>`).join('');
  return header(excel) + (hasDates ? oppNote('Los aniversarios salen de las fechas oficiales de rango, que el reporte trae desde Diamante.')
    : oppNote('⚠️ Estos datos se procesaron antes de guardar las fechas de rango. Vuelve a procesar los reportes para ver los aniversarios.'))
    + oppTable(['Afiliado', 'Tipo', 'Rango', 'Fecha', 'Contactar'], html, rows.length, 'No hay logros ni aniversarios este mes');
}
