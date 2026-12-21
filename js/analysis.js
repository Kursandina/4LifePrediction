// analysis.js — Pestaña "Métricas": comparativo contra el mes anterior, gráficas claras con filtros y simulador de metas.
// Todo sale del dataset ya cargado (Performance: meses cerrados · Target: mes en curso). No inventa datos.

const AN = { dept: 'all', leader: 'all', simId: null, simDelta: {}, simQuery: '', mA: null, mB: null, cmpA: null, cmpB: null };

function anEs() { return AppState.currentLang !== 'en'; }
function anL(es, en) { return anEs() ? es : en; }
function anEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function anFmt(n) { return Math.round(Number(n) || 0).toLocaleString('es-CO'); }
function anName(a) { return String(a.name || '').replace(/\((CO|US|MX|PE|EC)\)\s*$/i, '').trim(); }
function anRank(id) { return RANKS.find(r => r.id === id) || RANKS[0]; }
function anMon(m) { try { return formatMonthShort(m); } catch (e) { return m; } }

// Departamento normalizado (el Target trae abreviaturas y el Performance nombres completos)
const AN_ABBR = { ANT: '05', ATL: '08', BOG: '11', BOL: '13', BOY: '15', CAL: '17', CAQ: '18', CAU: '19', CES: '20', COR: '23', CUN: '25', CHO: '27', HUI: '41', LAG: '44', MAG: '47', MET: '50', NAR: '52', NSA: '54', QUI: '63', RIS: '66', SAN: '68', SUC: '70', TOL: '73', VAC: '76', ARA: '81', CAS: '85', PUT: '86', SAP: '88', AMA: '91', GUA: '94', GUV: '95', VAU: '97', VIC: '99' };
let AN_DEPT = null;
function anDeptKey(txt) { return String(txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function anDeptInit() {
  if (AN_DEPT) return AN_DEPT;
  AN_DEPT = { byName: { BOGOTA: '11', BOGOTADC: '11', SANANDRES: '88' }, label: {} };
  ((store.network && store.network.departmentsAll) || []).forEach(d => { AN_DEPT.byName[anDeptKey(d.name)] = d.code; AN_DEPT.label[d.code] = d.name; });
  return AN_DEPT;
}
function anDeptCode(a) {
  if (a._dc !== undefined) return a._dc;
  const D = anDeptInit(), k = anDeptKey(a.department);
  a._dc = D.byName[k] || AN_ABBR[k] || null;
  return a._dc;
}
function anRankName(id) { return RANKS.some(r => r.id === id) ? getRankName(id) : (id === 'preferred_customer' ? anL('Cliente preferente', 'Preferred customer') : String(id || '')); }

function anBase() {
  return store.affiliates.filter(a =>
    (AN.dept === 'all' || anDeptCode(a) === AN.dept) &&
    (AN.leader === 'all' || String(a.leaderId || a.enrollerId) === AN.leader));
}
function anTargetEligible(list) { return list.filter(a => a.inTargetReport && a.forecast && a.forecast.eligible); }

function anDelta(cur, prev, pctUnit) {
  if (cur == null || prev == null) return '';
  const d = cur - prev;
  if (!d) return `<span style="color:var(--text-muted)">= ${anL('sin cambio', 'no change')}</span>`;
  const up = d > 0, txt = pctUnit ? Math.abs(d).toFixed(1) + ' pts' : anFmt(Math.abs(d)) + (prev ? ` (${Math.abs(Math.round((d / prev) * 100))}%)` : '');
  return `<span style="color:${up ? 'var(--success)' : 'var(--danger)'}; font-weight:700;">${up ? '▲' : '▼'} ${txt}</span>`;
}

// ───────────── Comparar dos meses cerrados ─────────────
function anSetMonth(k, v) { AN[k] = v; renderAnalysisPage(); anScrollTo('anMonthCmp'); }
function anScrollTo(id) { const e = document.getElementById(id); if (e) e.scrollIntoView({ block: 'start' }); }
function anMonthOpts(sel) {
  return ((store.network && store.network.months) || []).map(m => `<option value="${m}" ${m === sel ? 'selected' : ''}>${anEsc(typeof formatMonthLong === 'function' ? formatMonthLong(m) : m)}</option>`).join('');
}

function anCompareBlock(list) {
  const net = store.network; if (!net || !net.months || net.months.length < 2) return '';
  const months = net.months, n = months.length;
  if (months.indexOf(AN.mA) < 0) AN.mA = months[n - 2];
  if (months.indexOf(AN.mB) < 0) AN.mB = months[n - 1];
  const iA = months.indexOf(AN.mA), iB = months.indexOf(AN.mB), mA = AN.mA, mB = AN.mB;
  const items = [
    { k: 'active', t: anL('Afiliados activos', 'Active affiliates'), f: anFmt },
    { k: 'vpTotal', t: anL('Volumen personal total', 'Total personal volume'), f: anFmt },
    { k: 'retention', t: anL('Retención', 'Retention'), f: v => v + '%', pct: true },
    { k: 'newActive', t: anL('Nuevos activos', 'New actives'), f: anFmt },
    { k: 'lostActive', t: anL('Dejaron de ser activos', 'Lost actives'), f: anFmt, inverse: true },
  ];
  const cards = items.map(it => {
    const a = net[it.k][iA], b = net[it.k][iB];
    let delta = anDelta(b, a, it.pct);
    if (it.inverse && delta) delta = delta.replace('var(--success)', 'TMP').replace('var(--danger)', 'var(--success)').replace('TMP', 'var(--danger)');
    const mx = Math.max(a || 0, b || 0, 1);
    const bar = (v, c) => `<div style="display:flex; align-items:center; gap:6px; font-size:0.7rem; color:var(--text-muted);"><span style="width:26px;">${anMon(c)}</span><div style="flex:1; height:6px; background:var(--border); border-radius:9px;"><div style="width:${Math.round(((v || 0) / mx) * 100)}%; height:100%; border-radius:9px; background:${c === mB ? 'var(--primary,#6C47FF)' : '#94a3b8'};"></div></div><b style="color:var(--text-primary); min-width:46px; text-align:right;">${v == null ? '—' : it.f(v)}</b></div>`;
    return `<div class="stat-mini"><div class="stat-label">${it.t}</div><div style="margin:6px 0 4px;">${bar(a, mA)}${bar(b, mB)}</div><div style="font-size:0.78rem;">${delta}</div></div>`;
  }).join('');

  const lvl = id => (RANKS.find(r => r.id === id) || { level: 0 }).level;
  const ups = [], downs = [], gain = [], drop = []; let same = 0, vpUp = 0, vpDown = 0, both = 0;
  list.forEach(a => {
    const h = a.history || [];
    const hA = h.find(x => x.month === mA), hB = h.find(x => x.month === mB);
    if (!hA || !hB) return; both++;
    const d = lvl(hB.paidRank) - lvl(hA.paidRank);
    if (d > 0) ups.push({ a, d, from: hA.paidRank, to: hB.paidRank }); else if (d < 0) downs.push({ a, d, from: hA.paidRank, to: hB.paidRank }); else same++;
    if ((hB.vp || 0) > (hA.vp || 0)) vpUp++; else if ((hB.vp || 0) < (hA.vp || 0)) vpDown++;
    const dl = (hB.lp3 || 0) - (hA.lp3 || 0); if (dl > 0) gain.push({ a, dl }); else if (dl < 0) drop.push({ a, dl });
  });
  ups.sort((x, y) => y.d - x.d || (y.a.ov || 0) - (x.a.ov || 0)); downs.sort((x, y) => x.d - y.d || (y.a.ov || 0) - (x.a.ov || 0));
  gain.sort((x, y) => y.dl - x.dl); drop.sort((x, y) => x.dl - y.dl);
  const rkRow = e => `<div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid var(--border); cursor:pointer; font-size:0.82rem;" onclick="navigateTo('affiliate-detail','${e.a.id}')">
      <span>${anEsc(anName(e.a))}</span><span style="white-space:nowrap; color:var(--text-muted);">${anRank(e.from).icon} → ${anRank(e.to).icon} ${anEsc(anRankName(e.to))}</span></div>`;
  const lpRow = e => `<div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid var(--border); cursor:pointer; font-size:0.82rem;" onclick="navigateTo('affiliate-detail','${e.a.id}')">
      <span>${anEsc(anName(e.a))}</span><b style="color:${e.dl > 0 ? 'var(--success)' : 'var(--danger)'}; white-space:nowrap;">${e.dl > 0 ? '+' : '−'}${anFmt(Math.abs(e.dl))}</b></div>`;
  const none = `<div style="color:var(--text-muted); font-size:0.82rem;">—</div>`;
  const colTitle = (c, txt, n2) => `<div style="font-weight:700; color:${c}; margin-bottom:6px;">${txt} (${anFmt(n2)})</div>`;
  return `<div class="card" id="anMonthCmp" style="margin-bottom:var(--space-lg);">
      <div class="card-header"><div><div class="card-title">${anL('Comparar dos meses', 'Compare two months')}</div>
        <div class="card-subtitle">${anL('Red completa de Distributor Performance · meses cerrados', 'Full network · closed months')}</div></div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <select class="form-control" style="width:auto;" onchange="anSetMonth('mA', this.value)">${anMonthOpts(mA)}</select>
          <span style="font-weight:700;">→</span>
          <select class="form-control" style="width:auto;" onchange="anSetMonth('mB', this.value)">${anMonthOpts(mB)}</select></div></div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:10px;">${cards}</div>
    </div>
    <div class="card" style="margin-bottom:var(--space-lg);">
      <div class="card-header"><div><div class="card-title">${anL('Movimiento de afiliados', 'Affiliate movement')} · ${anMon(mA)} → ${anMon(mB)}</div>
        <div class="card-subtitle">${anFmt(both)} ${anL('afiliados con datos en ambos meses (de la selección)', 'affiliates with data in both months')} · ${anL('VP subió en', 'PV up for')} ${anFmt(vpUp)} · ${anL('bajó en', 'down for')} ${anFmt(vpDown)} · ${anL('mantuvieron rango', 'same rank')} ${anFmt(same)}</div></div></div>
      <div class="grid-2">
        <div>${colTitle('var(--success)', '▲ ' + anL('Subieron de rango pagado', 'Rank up'), ups.length)}${ups.slice(0, 8).map(rkRow).join('') || none}</div>
        <div>${colTitle('var(--danger)', '▼ ' + anL('Bajaron de rango pagado', 'Rank down'), downs.length)}${downs.slice(0, 8).map(rkRow).join('') || none}</div>
        <div style="margin-top:14px;">${colTitle('var(--success)', '📈 ' + anL('Mayor aumento de LP 3 niveles', 'Biggest LP3 gains'), gain.length)}${gain.slice(0, 8).map(lpRow).join('') || none}</div>
        <div style="margin-top:14px;">${colTitle('var(--danger)', '📉 ' + anL('Mayor caída de LP 3 niveles', 'Biggest LP3 drops'), drop.length)}${drop.slice(0, 8).map(lpRow).join('') || none}</div>
      </div>
    </div>`;
}

// ───────────── Comparar dos afiliados ─────────────
function anCmpSearch(slot, q) {
  const box = document.getElementById('anPickRes_' + slot); if (!box) return;
  const t = q.trim().toLowerCase();
  if (t.length < 2) { box.innerHTML = ''; return; }
  const res = store.affiliates.filter(a => anName(a).toLowerCase().includes(t) || String(a.id).includes(t)).slice(0, 6);
  box.innerHTML = res.map(a => `<div style="padding:7px 10px; cursor:pointer; border-bottom:1px solid var(--border); font-size:0.84rem;" onclick="anCmpPick('${slot}','${a.id}')">${anEsc(anName(a))} <span style="color:var(--text-muted)">· ID ${a.id} · ${anEsc(anRankName(a.rankId))}</span></div>`).join('') || `<div style="padding:8px; color:var(--text-muted); font-size:0.82rem;">${anL('Sin resultados', 'No results')}</div>`;
}
function anCmpPick(slot, id) { AN['cmp' + slot] = id; renderAnalysisPage(); anScrollTo('anAffCmp'); }
function anCmpClear() { AN.cmpA = null; AN.cmpB = null; renderAnalysisPage(); anScrollTo('anAffCmp'); }

function anLineChart(sA, sB, nameA, nameB) {
  const months = [...new Set([...Object.keys(sA), ...Object.keys(sB)])].sort().slice(-12);
  if (months.length < 2) return '';
  const W = 900, H = 230, pad = { t: 30, r: 20, b: 28, l: 56 }, cw = W - pad.l - pad.r, ch = H - pad.t - pad.b;
  const vals = months.flatMap(m => [sA[m], sB[m]]).filter(v => v != null);
  const hi = dbNiceMax(Math.max(...vals, 1));
  const X = i => pad.l + (i / (months.length - 1)) * cw, Y = v => pad.t + ch - (v / hi) * ch;
  let grid = '';
  for (let g = 0; g <= 4; g++) { const v = (hi * g) / 4, y = Y(v); grid += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 4"/><text x="${pad.l - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)">${v >= 10000 ? Math.round(v / 1000) + 'k' : anFmt(v)}</text>`; }
  const path = (s, c) => {
    const pts = months.map((m, i) => s[m] == null ? null : [X(i), Y(s[m]), s[m], m]).filter(Boolean);
    if (!pts.length) return '';
    return `<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linejoin="round"/>` +
      pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.4" fill="${c}"><title>${anMon(p[3])}: ${anFmt(p[2])}</title></circle>`).join('');
  };
  const xl = months.map((m, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${anMon(m)}</text>`).join('');
  const leg = `<g font-size="12" font-weight="700"><rect x="${pad.l}" y="6" width="12" height="12" rx="3" fill="#6C47FF"/><text x="${pad.l + 18}" y="16" fill="var(--text-primary)">${anEsc(nameA)}</text>
    <rect x="${pad.l + 230}" y="6" width="12" height="12" rx="3" fill="#06b6a0"/><text x="${pad.l + 248}" y="16" fill="var(--text-primary)">${anEsc(nameB)}</text></g>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;">${grid}${leg}${path(sA, '#6C47FF')}${path(sB, '#06b6a0')}${xl}</svg>`;
}

function anAffFacts(a) {
  const inT = !!a.inTargetReport, h0 = (a.history || [])[0] || {};
  const fc = a.forecast && a.forecast.eligible ? a.forecast : null;
  const nr = (a.targetRankId && RANKS.find(r => r.id === a.targetRankId)) || RANKS.find(r => r.level === anRank(a.rankId).level + 1);
  const ahead = a.ranksAhead || 1;
  const tag = ` <small style="color:var(--text-muted)">(${anMon(inT ? (a.dataMonth || store.activeMonth) : (h0.month || ''))}${inT ? '' : ', ' + anL('cerrado', 'closed')})</small>`;
  return [
    { l: anL('Rango actual', 'Current rank'), v: anRank(a.rankId).level, txt: `${anRank(a.rankId).icon} ${anRankName(a.rankId)}`, num: true },
    { l: anL('Rango más alto', 'Highest rank'), v: anRank(a.highestRank).level, txt: `${anRank(a.highestRank).icon} ${anRankName(a.highestRank)}`, num: true },
    { l: anL('Meta', 'Goal'), v: null, txt: nr ? `${nr.icon} ${getRankName(nr.id)}${ahead >= 2 ? ` (+${ahead})` : ''}` : '🏆' },
    { l: anL('Avance a la meta', 'Progress'), v: inT ? ((a.nextRankProgress || {}).overall || 0) : null, txt: inT ? ((a.nextRankProgress || {}).overall || 0) + '%' : '—', num: true },
    { l: 'VP', v: inT ? a.vp : (h0.vp || 0), txt: anFmt(inT ? a.vp : h0.vp) + tag, num: true },
    { l: anL('LP 3 niveles', '3-level LP'), v: inT ? a.lp3 : (h0.lp3 || 0), txt: anFmt(inT ? a.lp3 : h0.lp3) + tag, num: true },
    { l: 'OV', v: inT ? a.ov : (h0.ov || 0), txt: anFmt(inT ? a.ov : h0.ov) + tag, num: true },
    { l: anL('Inscritos frontales', 'Frontline'), v: inT ? (a.frontlineEnrolled || 0) : null, txt: inT ? (a.frontlineEnrolled || 0) : '—', num: true },
    { l: anL('Inscritos totales', 'Total enrolled'), v: inT ? (a.enrolled || 0) : null, txt: inT ? (a.enrolled || 0) : '—', num: true },
    { l: anL('Piernas calificadas', 'Qualified legs'), v: inT ? (a.qualifiedLegs || 0) : null, txt: inT ? (a.qualifiedLegs || 0) : '—', num: true },
    { l: anL('Prob. de avanzar en 3 meses', '3-month prob.'), v: fc ? fc.probability['3'] : null, txt: fc ? fc.probability['3'] + '%' : '—', num: true },
    { l: anL('Tiempo estimado', 'ETA'), v: null, txt: fc ? fc.etaLabel : '—' },
    { l: anL('Lo que más frena', 'Main blocker'), v: null, txt: fc && fc.bottleneck ? fc.bottleneck.label : '—' },
    { l: anL('Matriculador', 'Enroller'), v: null, txt: anEsc(anName({ name: a.enrollerName || a.leaderName })) || '—' },
  ];
}

function anAffCmpBlock() {
  const find = id => store.affiliates.find(x => String(x.id) === String(id));
  const A = AN.cmpA ? find(AN.cmpA) : null, B = AN.cmpB ? find(AN.cmpB) : null;
  const slot = (s, a) => `<div style="flex:1; min-width:240px; position:relative;">
      <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:4px;">${s === 'A' ? anL('Afiliado 1', 'Affiliate 1') : anL('Afiliado 2', 'Affiliate 2')}</div>
      <input class="form-control" placeholder="${anL('Buscar por nombre o ID…', 'Search…')}" oninput="anCmpSearch('${s}', this.value)">
      <div id="anPickRes_${s}" style="position:absolute; z-index:6; left:0; right:0; background:var(--bg-card); border:1px solid var(--border); border-radius:10px; overflow:hidden;"></div>
      ${a ? `<div style="margin-top:6px; font-weight:700; color:${s === 'A' ? '#6C47FF' : '#06b6a0'};">${anRank(a.rankId).icon} ${anEsc(anName(a))}</div>` : ''}</div>`;
  let table = '', chart = '';
  if (A && B) {
    const fa = anAffFacts(A), fb = anAffFacts(B);
    table = `<table class="data-table" style="width:100%; margin-top:14px;"><thead><tr><th></th><th style="color:#6C47FF;">${anEsc(anName(A))}</th><th style="color:#06b6a0;">${anEsc(anName(B))}</th></tr></thead><tbody>${fa.map((r, i) => {
      const s = fb[i]; let wa = '', wb = '';
      if (r.num && r.v != null && s.v != null && r.v !== s.v) { if (r.v > s.v) wa = 'font-weight:800; color:var(--success);'; else wb = 'font-weight:800; color:var(--success);'; }
      return `<tr><td style="color:var(--text-muted);">${r.l}</td><td style="${wa}">${r.txt}</td><td style="${wb}">${s.txt}</td></tr>`;
    }).join('')}</tbody></table><div style="font-size:0.72rem; color:var(--text-muted); margin-top:6px;">${anL('En verde, el valor más alto de cada fila. El mes de cada cifra va entre paréntesis: quien no está en el Target muestra su último mes cerrado y "—" en lo que solo trae el Target.', 'Green = higher value.')}</div>`;
    const ser = x => { const o = {}; store.getAffiliateTimeline(x.id).filter(h => !h.mirrored).forEach(h => { o[h.month] = h.lp3 || 0; }); return o; };
    chart = `<h4 style="margin:18px 0 6px;">${anL('Evolución del LP 3 niveles', '3-level LP trend')}</h4>${anLineChart(ser(A), ser(B), anName(A), anName(B))}`;
  } else {
    table = `<div style="margin-top:12px; color:var(--text-muted); font-size:0.85rem;">${anL('Elige dos afiliados para compararlos lado a lado.', 'Pick two affiliates.')}</div>`;
  }
  return `<div class="card" id="anAffCmp" style="margin-bottom:var(--space-lg);">
    <div class="card-header"><div><div class="card-title">⚖️ ${anL('Comparar dos afiliados', 'Compare two affiliates')}</div>
      <div class="card-subtitle">${anL('Rango, volúmenes, requisitos, probabilidad y evolución, uno junto al otro.', 'Side by side.')}</div></div>
      ${(A || B) ? `<button class="btn btn-ghost btn-sm" onclick="anCmpClear()">✖ ${anL('Limpiar', 'Clear')}</button>` : ''}</div>
    <div style="display:flex; gap:14px; flex-wrap:wrap;">${slot('A', A)}${slot('B', B)}</div>${table}${chart}</div>`;
}

// ───────────── Gráficas ─────────────
function anPyramid(list) {
  const ranks = RANKS.filter(r => r.level >= 1).sort((a, b) => b.level - a.level);
  const counts = {}; list.forEach(a => { counts[a.rankId] = (counts[a.rankId] || 0) + 1; });
  const rows = ranks.filter(r => counts[r.id]);
  if (!rows.length) return `<div style="padding:24px; text-align:center; color:var(--text-muted);">${anL('Sin datos', 'No data')}</div>`;
  const total = rows.reduce((s, r) => s + counts[r.id], 0);
  const W = 520, rh = 34, gap = 4, H = rows.length * (rh + gap);
  const bands = rows.map((r, i) => {
    const wTop = 140 + (i / rows.length) * 300, wBot = 140 + ((i + 1) / rows.length) * 300;
    const y = i * (rh + gap), cx = W / 2;
    return `<g><polygon points="${cx - wTop / 2},${y} ${cx + wTop / 2},${y} ${cx + wBot / 2},${y + rh} ${cx - wBot / 2},${y + rh}" fill="${r.color || '#6C47FF'}" opacity=".9"/>
      <text x="${cx}" y="${y + rh / 2 + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff" stroke="rgba(0,0,0,.25)" stroke-width="2.5" paint-order="stroke">${anEsc(getRankName(r.id))}</text>
      <text x="${W - 4}" y="${y + rh / 2 + 4}" text-anchor="end" font-size="12" font-weight="700" fill="var(--text-primary)">${anFmt(counts[r.id])} <tspan fill="var(--text-muted)" font-weight="500">· ${Math.round(counts[r.id] / total * 100)}%</tspan></text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;">${bands}</svg>`;
}

function anDonut(items, centerTop, centerBottom) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return `<div style="padding:24px; text-align:center; color:var(--text-muted);">${anL('Sin datos', 'No data')}</div>`;
  const R = 62, C = 2 * Math.PI * R; let off = 0;
  const arcs = items.map(i => {
    const len = (i.value / total) * C;
    const s = `<circle cx="90" cy="90" r="${R}" fill="none" stroke="${i.color}" stroke-width="26" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 90 90)"><title>${anEsc(i.label)}: ${anFmt(i.value)}</title></circle>`;
    off += len; return s;
  }).join('');
  const legend = items.map(i => `<div style="display:flex; align-items:center; gap:8px; font-size:0.82rem; margin:5px 0;"><span style="width:11px; height:11px; border-radius:3px; background:${i.color}; flex:none;"></span><span style="flex:1;">${anEsc(i.label)}</span><b>${anFmt(i.value)}</b><span style="color:var(--text-muted); width:38px; text-align:right;">${Math.round(i.value / total * 100)}%</span></div>`).join('');
  return `<div style="display:flex; gap:18px; align-items:center; flex-wrap:wrap;">
    <svg viewBox="0 0 180 180" width="170" height="170" style="flex:none;">${arcs}
      <text x="90" y="88" text-anchor="middle" font-size="26" font-weight="800" fill="var(--text-primary)">${anFmt(total)}</text>
      <text x="90" y="106" text-anchor="middle" font-size="10" fill="var(--text-muted)">${anEsc(centerBottom)}</text></svg>
    <div style="flex:1; min-width:200px;">${legend}</div></div>`;
}

function anRing(pct, color, size) {
  const R = 30, C = 2 * Math.PI * R, len = Math.max(0, Math.min(100, pct)) / 100 * C;
  return `<svg viewBox="0 0 80 80" width="${size || 74}" height="${size || 74}"><circle cx="40" cy="40" r="${R}" fill="none" stroke="var(--border)" stroke-width="9"/>
    <circle cx="40" cy="40" r="${R}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 40 40)"/>
    <text x="40" y="45" text-anchor="middle" font-size="15" font-weight="800" fill="var(--text-primary)">${Math.round(pct)}%</text></svg>`;
}

function anProbBands(el) {
  const p3 = a => (a.forecast.probability && a.forecast.probability['3']) || 0;
  const bands = [
    { t: anL('Alta', 'High'), sub: '≥ 50%', c: '#10b981', f: a => p3(a) >= 50 },
    { t: anL('Media', 'Medium'), sub: '20–49%', c: '#f59e0b', f: a => p3(a) >= 20 && p3(a) < 50 },
    { t: anL('Baja', 'Low'), sub: '< 20%', c: '#8b5cf6', f: a => p3(a) < 20 },
  ];
  const tot = el.length || 1;
  return `<div style="display:grid; grid-template-columns:repeat(3,1fr); gap:10px;">${bands.map(b => {
    const n = el.filter(b.f).length;
    return `<div style="text-align:center; padding:12px 6px; border:1px solid var(--border); border-radius:14px;">${anRing(n / tot * 100, b.c)}
      <div style="font-weight:800; font-size:1.25rem; margin-top:4px;">${anFmt(n)}</div><div style="font-weight:700; color:${b.c};">${b.t}</div><div style="font-size:0.72rem; color:var(--text-muted);">${anL('prob. a 3 meses', '3-month prob.')} ${b.sub}</div></div>`;
  }).join('')}</div>`;
}

function anBottleneckDonut(el) {
  const palette = { lp3: '#6C47FF', vp: '#06D6B8', enrolled: '#f59e0b', ov: '#ec4899', legs: '#3b82f6', front: '#10b981' };
  const map = {};
  el.forEach(a => { const b = a.forecast.bottleneck; if (b) { const k = b.key; map[k] = map[k] || { label: b.label, value: 0, color: palette[k] || '#94a3b8' }; map[k].value++; } });
  const items = Object.values(map).sort((a, b) => b.value - a.value);
  const top = items[0];
  const tot = items.reduce((s, i) => s + i.value, 0) || 1;
  return anDonut(items, '', anL('afiliados', 'affiliates')) +
    (top ? `<div style="margin-top:10px; padding:9px 12px; border-radius:10px; background:rgba(108,71,255,.08); font-size:0.82rem;">💡 ${anL('Lo que más frena a esta selección', 'Main blocker')}: <b>${anEsc(top.label)}</b> (${Math.round(top.value / tot * 100)}%).</div>` : '');
}

// ───────────── Simulador ─────────────
function anSimCandidates() {
  return anTargetEligible(store.affiliates).filter(a => (a.predictionFactors || []).length);
}
function anSimPick(id) { AN.simId = id; AN.simTargetId = null; AN.simDelta = {}; AN.simQuery = ''; renderAnalysisPage(); }
function anSimSetTarget(rankId) { AN.simTargetId = rankId; AN.simDelta = {}; renderAnalysisPage(); }
function anSimSearch(q) {
  AN.simQuery = q;
  const box = document.getElementById('anSimResults'); if (!box) return;
  const t = q.trim().toLowerCase();
  if (t.length < 2) { box.innerHTML = ''; return; }
  const res = anSimCandidates().filter(a => anName(a).toLowerCase().includes(t) || String(a.id).includes(t)).slice(0, 6);
  box.innerHTML = res.map(a => `<div style="padding:7px 10px; cursor:pointer; border-bottom:1px solid var(--border); font-size:0.84rem;" onclick="anSimPick('${a.id}')">${anEsc(anName(a))} <span style="color:var(--text-muted)">· ID ${a.id} · ${anEsc(getRankName(a.rankId))}</span></div>`).join('') || `<div style="padding:8px; color:var(--text-muted); font-size:0.82rem;">${anL('Sin resultados (solo afiliados del Target)', 'No results')}</div>`;
}
function anSimSet(key, v) { AN.simDelta[key] = Number(v) || 0; anSimRender(); }
function anSimFactorLabel(f) {
  return (typeof t === 'function' ? t(f.name) : f.name) + (f.key === 'legs' && f.legRank ? ` (${getRankName(f.legRank)})` : '');
}
function anSimActiveTarget(a) {
  const hi = anRank(a.highestRank || a.rankId).level;
  const baseLvl = hi > 0 ? hi : anRank(a.rankId).level;
  const cand = (AN.simTargetId && RANKS.find(r => r.id === AN.simTargetId && r.level > baseLvl))
    || (a.targetRankId && RANKS.find(r => r.id === a.targetRankId))
    || RANKS.find(r => r.level === baseLvl + 1);
  return { baseLvl, next: cand };
}
function anSimGetFactors(a, next, baseLvl) {
  if (!a || !next) return [];
  if (next.id === a.targetRankId && (a.predictionFactors || []).length) return a.predictionFactors;
  if (typeof store._evalFactorsForRank === 'function') {
    const qLvl = anRank(a.qualifyingRankId || a.rankId).level;
    return store._evalFactorsForRank(a, next, baseLvl, qLvl).factors;
  }
  return a.predictionFactors || [];
}
function anSimRender() {
  const out = document.getElementById('anSimOut'); if (!out) return;
  const a = store.affiliates.find(x => String(x.id) === String(AN.simId)); if (!a) return;
  const { baseLvl, next } = anSimActiveTarget(a);
  const factors = anSimGetFactors(a, next, baseLvl);
  let allMet = true, bars = '';
  const sim = {
    vp: (a.vp || 0) + (AN.simDelta.vp || 0),
    enrolled: (a.enrolled || 0) + (AN.simDelta.enrolled || 0),
    frontlineEnrolled: (a.frontlineEnrolled !== undefined ? (a.frontlineEnrolled || 0) : (a.enrolled || 0)) + (AN.simDelta.front || AN.simDelta.enrolled || 0),
    lp3: (a.lp3 || 0) + (AN.simDelta.lp3 || 0),
    ov: (a.ov || 0) + (AN.simDelta.ov || 0),
    qualifiedLegs: (a.qualifiedLegs || 0) + (AN.simDelta.legs || 0),
  };
  factors.forEach(f => {
    const d = AN.simDelta[f.key] || 0, cur = (f.current || 0) + d, met = cur >= f.required; if (!met) allMet = false;
    const pct = Math.min(100, Math.round(cur / (f.required || 1) * 100));
    bars += `<div style="margin-bottom:12px;"><div style="display:flex; justify-content:space-between; font-size:0.85rem; font-weight:600;"><span>${anEsc(anSimFactorLabel(f))}</span><span>${anFmt(cur)} / ${anFmt(f.required)} ${met ? '✅' : ''}</span></div>
      <div class="progress-bar" style="height:9px;"><div class="progress-fill ${met ? 'high' : pct >= 70 ? 'medium' : 'low'}" style="width:${pct}%"></div></div></div>`;
  });
  // Verificar el rango más alto que alcanzaría con estos valores simulados (puede saltar 2+ rangos)
  let highestReached = null;
  for (let lvl = baseLvl + 1; lvl <= 15; lvl++) {
    const r = RANKS.find(x => x.level === lvl); if (!r) break;
    const req = r.requirements;
    if (r.id === 'gold' && baseLvl < 11) continue;
    const legsOk = !req.legs || ((a.legsByRank && typeof store._countLegsForRank === 'function')
      ? Math.min(store._countLegsForRank(a.legsByRank, req.legRank) + (AN.simDelta.legs || 0), sim.frontlineEnrolled) >= req.legs
      : sim.qualifiedLegs >= req.legs);
    if (sim.vp >= req.vp && sim.enrolled >= req.enrolled && sim.frontlineEnrolled >= (req.frontlineEnrolled || 0) && sim.lp3 >= req.lp3 && sim.ov >= req.ov && legsOk) {
      highestReached = r;
    }
  }
  const jumpCount = highestReached ? (highestReached.level - baseLvl) : 0;
  out.innerHTML = `${bars}<div style="padding:11px 14px; border-radius:12px; font-weight:700; ${allMet ? 'background:rgba(16,185,129,.14); border:1px solid #10b981; color:#047857;' : 'background:rgba(245,158,11,.12); border:1px solid #f59e0b;'}">
    ${highestReached
      ? `🎉 ${anL('Con estos cambios alcanzaría', 'With these changes they would reach')} ${highestReached.icon} ${anEsc(getRankName(highestReached.id))}${jumpCount >= 2 ? ` (${anL(`¡salto de +${jumpCount} rangos!`, `+${jumpCount} rank jump!`)})` : ''}`
      : (allMet ? `🎉 ${anL('Con estos cambios cumpliría todos los requisitos de', 'Would meet all requirements for')} ${next ? anEsc(getRankName(next.id)) : ''}`
        : `⏳ ${anL('Aún faltan requisitos para', 'Still missing requirements for')} ${next ? anEsc(getRankName(next.id)) : ''}`)}</div>`;
}
function anSimBlock() {
  if (!AN.simId) {
    const best = anSimCandidates().filter(a => !(a.predictionFactors || []).every(f => f.met)).sort((x, y) => ((y.nextRankProgress || {}).overall || 0) - ((x.nextRankProgress || {}).overall || 0))[0];
    if (best) AN.simId = best.id;
  }
  const a = store.affiliates.find(x => String(x.id) === String(AN.simId));
  const targetInfo = a ? anSimActiveTarget(a) : { baseLvl: 0, next: null };
  const factors = a ? anSimGetFactors(a, targetInfo.next, targetInfo.baseLvl) : [];
  const higherOpts = a ? RANKS.filter(r => r.level > targetInfo.baseLvl && r.level <= Math.min(15, targetInfo.baseLvl + 4)) : [];
  const ctrls = factors.map(f => {
    const gap = Math.max(0, (f.required || 0) - (f.current || 0));
    const max = Math.max(5, Math.ceil(gap * 1.5));
    const step = max > 200 ? 10 : 1;
    return `<div style="margin-bottom:10px;"><label style="font-size:0.8rem; display:flex; justify-content:space-between;"><span>+ ${anEsc(anSimFactorLabel(f))}</span><b id="anSv_${f.key}">+${anFmt(AN.simDelta[f.key] || 0)}</b></label>
      <input type="range" min="0" max="${max}" step="${step}" value="${AN.simDelta[f.key] || 0}" style="width:100%;" oninput="document.getElementById('anSv_${f.key}').textContent='+'+Number(this.value).toLocaleString('es-CO'); anSimSet('${f.key}', this.value)"></div>`;
  }).join('');
  return `<div class="card" style="margin-bottom:var(--space-lg);">
    <div class="card-header"><div><div class="card-title" style="display:flex; align-items:center; gap:7px;">${uiIcon('target', 18)} ${anL('Simulador de metas (1 o más rangos)', 'Goal simulator (multi-rank)')}</div>
      <div class="card-subtitle">${anL('Mueve los controles o cambia la meta para ver hasta qué rango subiría la persona (puede saltar 2 o más rangos). Solo afiliados del Target.', 'Move the sliders or pick a higher target rank to test multi-rank jumps.')}</div></div></div>
    <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px; align-items:center;">
      <div style="position:relative; flex:1; min-width:240px; max-width:420px;">
        <input class="form-control" placeholder="${anL('Buscar afiliado por nombre o ID…', 'Search affiliate…')}" oninput="anSimSearch(this.value)" value="${anEsc(AN.simQuery)}">
        <div id="anSimResults" style="position:absolute; z-index:5; left:0; right:0; background:var(--bg-card); border:1px solid var(--border); border-radius:10px; overflow:hidden;"></div>
      </div>
      ${a && higherOpts.length ? `
        <select class="form-control" style="width:auto; min-width:210px;" onchange="anSimSetTarget(this.value)">
          ${higherOpts.map(r => `<option value="${r.id}" ${targetInfo.next && targetInfo.next.id === r.id ? 'selected' : ''}>🎯 ${anL('Meta', 'Target')}: ${getRankName(r.id)} (+${r.level - targetInfo.baseLvl})</option>`).join('')}
        </select>
      ` : ''}
    </div>
    ${a ? `<div style="margin-bottom:12px; font-weight:700;">${anRank(a.rankId).icon} ${anEsc(anName(a))} <span style="color:var(--text-muted); font-weight:500;">· ${anEsc(getRankName(a.rankId))} · ${(a.nextRankProgress || {}).overall || 0}%</span>
      <button class="btn btn-ghost btn-sm" onclick="navigateTo('affiliate-detail','${a.id}')">${anL('Ver perfil', 'Profile')}</button></div>
      <div class="grid-2"><div>${ctrls}</div><div id="anSimOut"></div></div>` : `<div style="color:var(--text-muted);">${anL('No hay afiliados del Target para simular.', 'Nothing to simulate.')}</div>`}
  </div>`;
}

// ───────────── Página ─────────────
function anSetFilter(k, v) { AN[k] = v; renderAnalysisPage(); }

function renderAnalysisPage() {
  const area = document.getElementById('contentArea'); if (!area) return;
  const all = store.affiliates;
  if (!all.length) { area.innerHTML = `<div class="empty-state"><h3>${anL('Sin datos cargados', 'No data')}</h3></div>`; return; }
  const list = anBase(), el = anTargetEligible(list);

  const deptCount = {}; all.forEach(a => { const c = anDeptCode(a); if (c) deptCount[c] = (deptCount[c] || 0) + 1; });
  const depts = Object.entries(deptCount).map(([c, n]) => [c, n, (anDeptInit().label[c] || c)]).sort((a, b) => b[1] - a[1]);
  const leaders = (store.getUniqueLeaders() || []).slice().sort((a, b) => (b.count || b.affiliateCount || 0) - (a.count || a.affiliateCount || 0)).slice(0, 60);

  area.innerHTML = `
    <div class="page-header"><div><h1 class="page-title-icon">${uiIcon('metrics', 24)} ${anL('Métricas y análisis', 'Metrics & analysis')}</h1>
      <p>${anL('Qué cambió, cómo está estructurada la red y qué pasaría si… Las gráficas respetan los filtros.', 'What changed, network structure and what-ifs.')}</p></div></div>
    <div class="card" style="margin-bottom:var(--space-lg);"><div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
      <b style="font-size:0.85rem; display:inline-flex; align-items:center; gap:5px;">${uiIcon('search', 14)} ${anL('Filtrar', 'Filter')}:</b>
      <select class="form-control" style="max-width:240px;" onchange="anSetFilter('dept', this.value)"><option value="all">${anL('Todos los departamentos', 'All departments')}</option>${depts.map(([d, n, lb]) => `<option value="${anEsc(d)}" ${AN.dept === d ? 'selected' : ''}>${anEsc(lb)} (${anFmt(n)})</option>`).join('')}</select>
      <select class="form-control" style="max-width:280px;" onchange="anSetFilter('leader', this.value)"><option value="all">${anL('Todos los matriculadores', 'All enrollers')}</option>${leaders.map(l => `<option value="${anEsc(String(l.id))}" ${AN.leader === String(l.id) ? 'selected' : ''}>${anEsc(String(l.name || '').replace(/\((CO|US)\)\s*$/i, ''))}</option>`).join('')}</select>
      ${(AN.dept !== 'all' || AN.leader !== 'all') ? `<button class="btn btn-ghost btn-sm" onclick="AN.dept='all';AN.leader='all';renderAnalysisPage()">✖ ${anL('Quitar filtros', 'Clear')}</button>` : ''}
      <span style="color:var(--text-muted); font-size:0.8rem;">${anFmt(list.length)} ${anL('afiliados', 'affiliates')} · ${anFmt(el.length)} ${anL('con pronóstico (Target)', 'with forecast')}</span></div></div>
    ${anCompareBlock(list)}
    ${anAffCmpBlock()}
    <div class="grid-2" style="margin-bottom:var(--space-lg);">
      <div class="card"><div class="card-header"><div><div class="card-title">${anL('Pirámide de rangos', 'Rank pyramid')}</div><div class="card-subtitle">${anL('Rango actual de los afiliados de la selección', 'Current rank')}</div></div></div>${anPyramid(list)}</div>
      <div class="card"><div class="card-header"><div><div class="card-title">${anL('¿Qué los frena?', 'What holds them back?')}</div><div class="card-subtitle">${anL('Requisito que más falta, por afiliado del Target', 'Main blocker per affiliate')}</div></div></div>${anBottleneckDonut(el)}</div>
    </div>
    <div class="card" style="margin-bottom:var(--space-lg);"><div class="card-header"><div><div class="card-title">${anL('Probabilidad de avanzar de rango en 3 meses', 'Likelihood of advancing in 3 months')}</div><div class="card-subtitle">${anL('Afiliados del Target con pronóstico · modelo estadístico', 'Target affiliates · statistical model')}</div></div></div>${anProbBands(el)}</div>
    ${anSimBlock()}`;
  anSimRender();
}
