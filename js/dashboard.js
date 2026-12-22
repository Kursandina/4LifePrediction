// dashboard.js — Dashboard analítico.
// Series de toda la red (store.network, calculadas en Python sobre Distributor Performance) +
// pronóstico calibrado por afiliado (a.forecast). Reemplaza las gráficas antiguas basadas en un solo mes.

const DB = { metric: 'active' };

function dbEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function dbL(es, en) { return AppState.currentLang === 'es' ? es : en; }
function dbFmt(n) { return Math.round(n || 0).toLocaleString('es-CO'); }
function dbPct(n, d) { return d > 0 ? Math.round((n / d) * 100) : 0; }
function dbDelta(cur, prev, unit = '') {
  if (prev == null || cur == null) return '';
  const d = cur - prev;
  if (d === 0) return `<span>= ${dbL('igual que el mes anterior', 'same as last month')}</span>`;
  const up = d > 0;
  return `<span style="color:${up ? 'var(--success)' : 'var(--danger)'}; font-weight:700;">${up ? '▲' : '▼'} ${dbFmt(Math.abs(d))}${unit}</span> <span>${dbL('vs mes anterior', 'vs last month')}</span>`;
}
function dbMonthShort(m) { try { return formatMonthShort(m); } catch (e) { return m; } }

// ───────────── Datos derivados del pronóstico ─────────────
function dbForecastSets() {
  // Solo afiliados del Target Report (mes en curso): son los únicos con inscritos, frontales y piernas verificables.
  const eligible = store.affiliates.filter(a => a.inTargetReport && a.forecast && a.forecast.eligible && a.rankId !== 'preferred_customer');
  const inGoal = eligible.filter(a => !(a.advancementEval && a.advancementEval.status === 'below_highrank'));
  const requal = eligible.length - inGoal.length;
  const p = (a, h) => (a.forecast.probability[h] || 0);
  const readyNow = inGoal.filter(a => (a.advancementEval && a.advancementEval.isReady) || p(a, '0') >= 90);
  const nextMonth = inGoal.filter(a => !readyNow.includes(a) && p(a, '1') >= 50);
  const expected1 = inGoal.reduce((s, a) => s + p(a, '1') / 100, 0);
  const expected3 = inGoal.reduce((s, a) => s + p(a, '3') / 100, 0);
  const inPlay = inGoal.filter(a => a.inTargetReport);
  return { eligible, inGoal, requal, readyNow, nextMonth, expected1, expected3, inPlay, p };
}

// ───────────── Componentes ─────────────
function dbHBars(items) {
  if (!items.length) return `<div style="padding:24px; text-align:center; color:var(--text-muted); font-size:0.85rem;">${dbL('Sin datos', 'No data')}</div>`;
  const max = Math.max(...items.map(i => i.value), 1);
  return `<div class="db-hbars">${items.map(i => `
    <div class="db-hrow" ${i.onclick ? `onclick="${i.onclick}" style="cursor:pointer;"` : ''}>
      <div class="db-hlabel" title="${dbEsc(i.label)}">${i.icon || ''}<span>${dbEsc(i.label)}</span></div>
      <div class="db-htrack"><div class="db-hfill" style="width:${Math.max(1.5, (i.value / max) * 100).toFixed(1)}%; background:${i.color || 'var(--primary)'};"></div></div>
      <div class="db-hval">${i.valueLabel != null ? i.valueLabel : dbFmt(i.value)}${i.sub ? `<small>${i.sub}</small>` : ''}</div>
    </div>`).join('')}</div>`;
}

function dbColumns(items) {
  const max = Math.max(...items.map(i => i.value), 1);
  return `<div class="db-cols">${items.map(i => `
    <div class="db-col" title="${dbEsc(i.title || i.label)}">
      <div class="db-col-val">${dbFmt(i.value)}</div>
      <div class="db-col-bar-wrap"><div class="db-col-bar" style="height:${Math.max(i.value > 0 ? 4 : 0, (i.value / max) * 100).toFixed(1)}%; background:${i.color};"></div></div>
      <div class="db-col-label">${i.label}</div>
    </div>`).join('')}</div>`;
}

function dbNiceMax(v) {
  const m = Math.max(v * 1.1, 1);
  const mag = Math.pow(10, Math.floor(Math.log10(m)));
  const n = m / mag;
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  return steps.find(x => n <= x) * mag;
}

const DB_METRICS = {
  active: { es: 'Afiliados activos (VP ≥ 100)', en: 'Active affiliates (PV ≥ 100)', key: 'active', color: '#6C47FF', skip: 0, fmt: v => dbFmt(v) },
  vp: { es: 'Volumen personal total (LP)', en: 'Total personal volume (LP)', key: 'vpTotal', color: '#06D6B8', skip: 0, fmt: v => dbFmt(v) },
  retention: { es: 'Retención mensual de activos', en: 'Monthly active retention', key: 'retention', color: '#16A34A', skip: 1, fmt: v => v + '%', pct: true },
};

function dbTrendSvg() {
  const net = store.network;
  const def = DB_METRICS[DB.metric] || DB_METRICS.active;
  const labels = net.months.slice(def.skip);
  const series = (net[def.key] || []).slice(def.skip);
  const pts = series.map((v, i) => ({ v, label: labels[i] })).filter(p => p.v != null);
  if (pts.length < 2) return `<div style="padding:40px; text-align:center; color:var(--text-muted);">${dbL('Sin datos suficientes', 'Not enough data')}</div>`;

  const W = 960, H = 270, pad = { t: 34, r: 28, b: 30, l: 50 };
  const cw = W - pad.l - pad.r, ch = H - pad.t - pad.b;
  const vals = pts.map(p => p.v);
  let lo = 0, hi = dbNiceMax(Math.max(...vals));
  if (def.pct) {
    lo = Math.floor((Math.min(...vals) - 5) / 5) * 5;
    hi = Math.ceil((Math.max(...vals) + 5) / 5) * 5;
  }
  const X = i => pad.l + (pts.length === 1 ? cw / 2 : (i / (pts.length - 1)) * cw);
  const Y = v => pad.t + ch - ((v - lo) / (hi - lo || 1)) * ch;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  const area = `${line} L${X(pts.length - 1).toFixed(1)},${(pad.t + ch).toFixed(1)} L${X(0).toFixed(1)},${(pad.t + ch).toFixed(1)} Z`;
  const gid = 'dbg' + DB.metric;
  let grid = '';
  for (let g = 0; g <= 4; g++) {
    const val = lo + ((hi - lo) * g) / 4, y = Y(val);
    grid += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 4"/>
      <text x="${pad.l - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)">${def.pct ? Math.round(val) + '%' : (val >= 10000 ? Math.round(val / 1000) + 'k' : dbFmt(val))}</text>`;
  }
  const maxI = vals.indexOf(Math.max(...vals)), minI = vals.indexOf(Math.min(...vals)), lastI = pts.length - 1;
  const marks = new Set([maxI, minI, lastI]);
  const dots = pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.v)}" r="${marks.has(i) ? 5 : 3.2}" fill="${marks.has(i) ? def.color : 'var(--bg-card)'}" stroke="${def.color}" stroke-width="2"><title>${dbMonthShort(p.label)}: ${def.fmt(p.v)}</title></circle>`).join('');
  const tags = [...marks].map(i => {
    const isMin = i === minI && i !== maxI && i !== lastI;
    const anchor = i === lastI ? 'end' : i === 0 ? 'start' : 'middle';
    const dx = i === lastI ? 6 : i === 0 ? -6 : 0;
    const y = Y(pts[i].v) + (isMin ? 20 : -11);
    return `<text x="${X(i) + dx}" y="${y}" text-anchor="${anchor}" font-size="11.5" font-weight="700" fill="${def.color}" stroke="var(--bg-card)" stroke-width="3" paint-order="stroke">${def.fmt(pts[i].v)}</text>`;
  }).join('');
  const xl = pts.map((p, i) => `<text x="${X(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${dbMonthShort(p.label)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block; overflow:visible;">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${def.color}" stop-opacity=".30"/><stop offset="1" stop-color="${def.color}" stop-opacity="0"/></linearGradient></defs>
    ${grid}
    <line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(avg)}" y2="${Y(avg)}" stroke="${def.color}" stroke-opacity=".55" stroke-dasharray="6 5"/>
    <line x1="${W - pad.r - 128}" x2="${W - pad.r - 108}" y1="12" y2="12" stroke="${def.color}" stroke-opacity=".7" stroke-dasharray="5 4"/>
    <text x="${W - pad.r}" y="16" text-anchor="end" font-size="11" fill="var(--text-muted)">${dbL('promedio', 'average')} ${def.fmt(Math.round(avg * 10) / 10)}</text>
    <path d="${area}" fill="url(#${gid})"/>
    <path d="${line}" fill="none" stroke="${def.color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    ${dots}${tags}${xl}
  </svg>`;
}

function dbSetMetric(m) {
  DB.metric = m;
  const box = document.getElementById('dbTrend');
  if (box) box.innerHTML = dbTrendSvg();
  const srcBox = document.getElementById('dbTrendSrc');
  if (srcBox) srcBox.innerHTML = dbSrc('trend_' + m);
  document.querySelectorAll('#dbMetricSwitch button').forEach(b => b.classList.toggle('active', b.getAttribute('data-m') === m));
  const sub = document.getElementById('dbTrendTitle');
  if (sub) sub.textContent = dbL(DB_METRICS[m].es, DB_METRICS[m].en);
}

function dbFlowSvg() {
  const net = store.network;
  const labels = net.months.slice(1), up = net.newActive.slice(1), down = net.lostActive.slice(1);
  const W = 640, H = 250, pad = { t: 22, r: 16, b: 30, l: 56 };
  const cw = W - pad.l - pad.r, ch = H - pad.t - pad.b;
  const mx = dbNiceMax(Math.max(...up, ...down, 1));
  const mid = pad.t + ch / 2, half = ch / 2 - 4;
  const slot = cw / labels.length, bw = Math.min(26, slot * 0.58);
  let out = '';
  [-1, -0.5, 0, 0.5, 1].forEach(g => {
    const y = mid - g * half;
    out += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-dasharray="${g === 0 ? '0' : '3 4'}"/>
      <text x="${pad.l - 8}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${dbFmt(Math.abs(g) * mx)}</text>`;
  });
  labels.forEach((m, i) => {
    const cx = pad.l + slot * i + slot / 2;
    const hu = (up[i] / mx) * half, hd = (down[i] / mx) * half;
    out += `<rect x="${cx - bw / 2}" y="${mid - hu}" width="${bw}" height="${hu}" rx="4" fill="#06D6B8"><title>${dbMonthShort(m)}: +${dbFmt(up[i])} ${dbL('se activaron (VP ≥ 100 este mes y < 100 el anterior)', 'became active (PV ≥ 100 now, < 100 before)')}</title></rect>
      <rect x="${cx - bw / 2}" y="${mid}" width="${bw}" height="${hd}" rx="4" fill="#EF4444" opacity=".85"><title>${dbMonthShort(m)}: −${dbFmt(down[i])} ${dbL('dejaron de ser activos', 'dropped')}</title></rect>
      <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${dbMonthShort(m)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;">${out}</svg>`;
}

// ───────────── Página ─────────────
// ───────────── Qué cambió desde la carga anterior (store.changes, calculado en changes.py) ─────────────
const DB_CHANGES = {
  rankUp: { es: 'Subieron de rango', en: 'Ranked up', color: 'var(--success)', txt: r => `${dbRank(r[1])} → ${dbRank(r[2])}` },
  near: { es: 'Quedaron cerca de su meta', en: 'Now close to their goal', color: 'var(--primary)', txt: r => `${r[1] ? dbRank(r[1]) + ' · ' : ''}${r[2]}% ${dbL('de lograrlo en 3 meses', 'likely within 3 months')}` },
  activated: { es: 'Llegaron a 100 VP', en: 'Reached 100 PV', color: 'var(--teal)', txt: r => `${dbFmt(r[1])} → ${dbFmt(r[2])} VP` },
  stopped: { es: 'Dejaron de estar activos', en: 'Stopped being active', color: 'var(--danger)', txt: r => `${dbFmt(r[1])} → ${dbFmt(r[2])} VP` },
  dropped: { es: 'Bajaron de 100 VP este mes', en: 'Fell below 100 PV this month', color: 'var(--amber)', txt: r => `${dbFmt(r[1])} → ${dbFmt(r[2])} VP` },
  new: { es: 'Nuevos en los reportes', en: 'New in the reports', color: 'var(--text-secondary)', txt: r => `${dbFmt(r[2])} VP` },
};
function dbRank(id) { return id && RANKS.some(r => r.id === id) ? getRankName(id) : '—'; }
function dbChangeKeys() {
  const c = store.changes;
  return c && c.counts ? Object.keys(DB_CHANGES).filter(k => c.counts[k]) : [];
}
function dbPickChange(k) {
  DB.change = k;
  const el = document.getElementById('dbChanges');
  if (el) el.outerHTML = dbChangesCard();
}
function dbChangesCard() {
  const c = store.changes, keys = dbChangeKeys();
  if (!keys.length) return '';
  const sel = keys.includes(DB.change) ? DB.change : keys[0], def = DB_CHANGES[sel];
  const rows = c.lists[sel], want = new Set(rows.slice(0, 12).map(r => r[0]));
  const byId = new Map(store.affiliates.filter(a => want.has(a.id)).map(a => [a.id, a]));
  const since = bogFormat(c.since, AppState.currentLang === 'es' ? 'es-CO' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }, Boolean(typeof AUTH !== 'undefined' && AUTH.cfg && AUTH.cfg.serverless));
  return `
    <div class="card" id="dbChanges" style="margin-bottom:18px;">
      <div class="card-header"><div>
        <div class="card-title">${dbL('Qué cambió desde la carga anterior', 'What changed since the previous upload')}</div>
        <div class="card-subtitle">${dbL('Comparado con los datos de', 'Compared with data from')} ${dbMonthShort(c.fromMonth)}${since ? ` · ${dbL('cargados el', 'uploaded')} ${dbEsc(since)}` : ''}${sel === 'stopped' && c.closedMonth ? ` · ${dbL('al cierre de', 'at the close of')} ${dbMonthShort(c.closedMonth)}` : ''}</div>
      </div><button class="btn btn-ghost btn-sm" onclick="dbExportChanges()">📊 Excel</button></div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
        ${keys.map(k => `<button class="btn btn-xs ${k === sel ? 'btn-primary' : 'btn-secondary'}" onclick="dbPickChange('${k}')">${dbL(DB_CHANGES[k].es, DB_CHANGES[k].en)} (${dbFmt(c.counts[k])})</button>`).join('')}
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:4px 14px;">
        ${rows.slice(0, 12).map(r => {
          const a = byId.get(r[0]);
          return `<div class="spark-row" ${a ? `onclick="navigateTo('affiliate-detail', '${dbEsc(r[0])}')"` : ''}>
            <div class="spark-meta"><div class="spark-name">${dbEsc(a ? a.name : 'ID ' + r[0])}</div>
              <div class="spark-sub" style="color:${def.color}; font-weight:600;">${def.txt(r)}</div></div></div>`;
        }).join('')}
      </div>
      ${c.counts[sel] > 12 ? `<p style="font-size:0.75rem; color:var(--text-muted); margin:10px 0 0;">${dbL(`Se muestran 12 de ${dbFmt(c.counts[sel])}. El Excel trae ${c.counts[sel] > rows.length ? `los ${dbFmt(rows.length)} principales` : 'todos'}.`, `Showing 12 of ${dbFmt(c.counts[sel])}. Excel has ${c.counts[sel] > rows.length ? `the top ${dbFmt(rows.length)}` : 'all of them'}.`)}</p>` : ''}
    </div>`;
}
function dbExportChanges() {
  const byId = new Map(store.affiliates.map(a => [a.id, a]));
  const rows = dbChangeKeys().flatMap(k => store.changes.lists[k].map(r => {
    const a = byId.get(r[0]) || {};
    return { 'Cambio': DB_CHANGES[k].es, 'ID': r[0], 'Nombre': a.name || '', 'Detalle': DB_CHANGES[k].txt(r), 'Teléfono': a.phone || '',
      'Departamento': a.department || '', 'Matriculador': a.enrollerName || '' };
  }));
  downloadRows(rows, 'Que cambio', '4life_que_cambio');
}

function renderDashboard() {
  const hasData = store.affiliates.length > 0;
  if (!hasData) {
    return `
      <div class="page-header"><div><h1>${getGreeting()}</h1><p>${t('dashboardSubtitle')}</p></div></div>
      <div class="empty-state">
        <div class="empty-icon">${uiIcon('predictions', 38)}</div><h3>${t('noData')}</h3><p>${t('noDataDesc')}</p>
        <div style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="navigateTo('import')">${uiIcon('import', 16)} ${t('importData')}</button>
          <button class="btn btn-secondary" onclick="loadDemo()">${uiIcon('sparkles', 16)} ${dbL('Cargar Demo (6 meses)', 'Load Demo (6 months)')}</button>
        </div>
      </div>`;
  }

  const net = store.network;
  const fs = dbForecastSets();
  const nLast = net ? net.months.length - 1 : -1;
  const lastMonth = net ? net.months[nLast] : null;
  const cur = net && net.current ? net.current : null;

  // ── KPIs
  const kpiActive = net ? `
    <div class="kpi-card gradient-violet">
      <div class="kpi-body">
        <div class="kpi-label">${dbL('Activos último mes cerrado', 'Active, last closed month')} · ${dbMonthShort(lastMonth)}</div>
        <div class="kpi-value">${dbFmt(net.active[nLast])}</div>
        <div class="kpi-change">${dbDelta(net.active[nLast], net.active[nLast - 1])}</div>
      </div><div class="kpi-glass-icon">${uiIcon('affiliates', 22)}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-body">
        <div class="kpi-label">${dbL('Retención mensual', 'Monthly retention')}</div>
        <div class="kpi-value">${net.retention[nLast]}%</div>
        <div class="kpi-change">${dbL('de los activos del mes anterior siguen activos', 'of last month\'s active are still active')}</div>
      </div><div class="kpi-glass-icon" style="background:var(--teal-bg); color:var(--teal);">${uiIcon('shield', 22)}</div>
    </div>` : `
    <div class="kpi-card gradient-violet"><div class="kpi-body"><div class="kpi-label">${dbL('Afiliados en seguimiento', 'Tracked affiliates')}</div><div class="kpi-value">${dbFmt(store.affiliates.length)}</div></div><div class="kpi-glass-icon">${uiIcon('affiliates', 22)}</div></div>
    <div class="kpi-card"><div class="kpi-body"><div class="kpi-label">${dbL('Activos (VP ≥ 100)', 'Active (PV ≥ 100)')}</div><div class="kpi-value">${dbFmt(store.affiliates.filter(a => (a.vp || 0) >= 100).length)}</div></div><div class="kpi-glass-icon">${uiIcon('bolt', 22)}</div></div>`;

  const kpis = `
    <div class="kpi-grid">
      ${kpiActive}
      <div class="kpi-card gradient-amber">
        <div class="kpi-body">
          <div class="kpi-label">${dbL('Cierran rango este mes (Target)', 'Ranking up this month (Target)')}</div>
          <div class="kpi-value">${fs.readyNow.length}</div>
          <div class="kpi-change">+${fs.nextMonth.length} ${dbL('con ≥ 50% el próximo mes', 'with ≥ 50% next month')}</div>
        </div><div class="kpi-glass-icon">${uiIcon('trendUp', 22)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-body">
          <div class="kpi-label">${dbL('Avances esperados (3 meses)', 'Expected advances (3 mo)')}</div>
          <div class="kpi-value">${fs.expected3.toFixed(1)}</div>
          <div class="kpi-change">${dbL('Suma de probabilidades; solo afiliados del Target (con requisitos verificables)', 'Sum of probabilities; Target affiliates only (verifiable requirements)')}</div>
        </div><div class="kpi-glass-icon" style="background:var(--amber-bg); color:var(--amber);">${uiIcon('target', 22)}</div>
      </div>
    </div>`;

  // ── Mes en curso: viene SOLO del Target Report
  const curPanel = cur ? `
    <div class="card" style="margin-bottom:var(--space-lg);">
      <div class="card-header">
        <div>
          <div class="card-title">${dbL('Mes en curso', 'Current month')} · ${dbMonthShort(cur.month)} <span style="font-weight:500; color:var(--text-muted); font-size:0.78rem;">(${dbL('fuente: Target Report', 'source: Target Report')})</span></div>
          <div class="card-subtitle">${dbL('El Performance solo trae meses cerrados (hasta', 'Performance only holds closed months (up to')} ${dbMonthShort(cur.lastClosedMonth)}${dbL('). El mes en curso sale únicamente de los', '). The current month comes only from the')} ${dbFmt(cur.inReport)} ${dbL('afiliados del Target; no representa a toda la red.', 'Target affiliates; it does not represent the whole network.')}</div>
        </div>
      </div>
      ${dbMirrorWarn()}
      <div class="kpi-grid" style="margin-bottom:0;">
        <div class="kpi-card"><div class="kpi-body"><div class="kpi-label">${dbL('En el Target', 'In Target')}</div><div class="kpi-value">${dbFmt(cur.inReport)}</div><div class="kpi-change">${cur.coveragePct != null ? `${dbL('equivale al', 'equals')} ${cur.coveragePct}% ${dbL('de los activos del último mes cerrado', 'of last closed month actives')}` : ''}</div></div></div>
        <div class="kpi-card"><div class="kpi-body"><div class="kpi-label">${dbL('Con VP ≥ 100 en el Target', 'With PV ≥ 100 in Target')}</div><div class="kpi-value">${dbFmt(cur.activeNow)}</div><div class="kpi-change">${dbL('VP promedio', 'avg PV')}: ${dbFmt(cur.avgVPNow)}</div></div></div>
        <div class="kpi-card"><div class="kpi-body"><div class="kpi-label">${dbL('Ya activos y siguen activos', 'Active before and still')}</div><div class="kpi-value">${dbFmt(cur.sameGroupKept)}<small style="font-size:0.9rem; color:var(--text-muted);"> / ${dbFmt(cur.sameGroupActiveLastClosed)}</small></div><div class="kpi-change">${dbL('mismo grupo, mes cerrado vs. hoy', 'same group, closed month vs today')}</div></div></div>
      </div>
      ${dbSrc('current')}
    </div>` : '';

  // ── Resumen en lenguaje natural
  const bnCount = {};
  fs.inPlay.forEach(a => { const k = a.forecast.bottleneck ? a.forecast.bottleneck.key : 'ok'; bnCount[k] = (bnCount[k] || 0) + 1; });
  const bnNames = { vp: 'VP personal', lp3: 'LP en 3 niveles', ov: 'OV organizacional', front: 'inscritos frontales', enrolled: 'inscritos totales', legs: 'piernas', hidden: 'un requisito no visible' };
  const topBn = Object.entries(bnCount).filter(([k]) => k !== 'ok').sort((a, b) => b[1] - a[1])[0];
  const insight = `
    <div class="ai-insight slide-enter">
      <div class="ai-icon">${uiIcon('dashboard', 22)}</div>
      <div class="ai-text">
        <div class="ai-title">${dbL('Lectura rápida de la red', 'Network at a glance')}</div>
        <div class="ai-desc">
          ${net ? `${dbL('Sobre', 'Across')} <strong>${dbFmt(net.totalNetwork)}</strong> ${dbL('afiliados de ' + ctName() + ', el último mes cerrado hubo', 'affiliates in ' + ctName() + ', last closed month had')} <strong>${dbFmt(net.active[nLast])}</strong> ${dbL('activos', 'active')} (${dbPct(net.active[nLast], net.totalNetwork)}%) ${dbL('y una retención de', 'and retention of')} <strong>${net.retention[nLast]}%</strong>. ` : ''}
          ${dbL('Hoy hay', 'There are')} <strong>${fs.readyNow.length}</strong> ${dbL('afiliados que cierran rango este mes y', 'affiliates ranking up this month and')} <strong>${fs.expected3.toFixed(1)}</strong> ${dbL('avances esperados en 3 meses', 'expected advances in 3 months')}.
          ${topBn ? `${dbL('El principal cuello de botella entre quienes ya están en carrera es', 'The main bottleneck among those in the race is')} <strong>${bnNames[topBn[0]] || topBn[0]}</strong> (${topBn[1]} ${dbL('afiliados', 'affiliates')}).` : ''}
          ${fs.requal ? `<br><span style="color:var(--text-muted); font-size:0.8rem;">${fs.requal} ${dbL('afiliados están por debajo de su rango más alto y primero deben recalificar.', 'affiliates are below their highest rank and must requalify first.')}</span>` : ''}
        </div>
      </div>
    </div>`;

  // ── Evolución de la red
  const evolutionCards = net ? `
      <div class="card bento-span-2">
        <div class="card-header">
          <div>
            <div class="card-title" id="dbTrendTitle">${dbL(DB_METRICS[DB.metric].es, DB_METRICS[DB.metric].en)}</div>
            <div class="card-subtitle">${dbL('Últimos 12 meses cerrados · toda la red de Distributor Performance', 'Last 12 closed months · full Distributor Performance network')}</div>
          </div>
          <div class="pill-switch" id="dbMetricSwitch">
            <button data-m="active" class="${DB.metric === 'active' ? 'active' : ''}" onclick="dbSetMetric('active')">${dbL('Activos', 'Active')}</button>
            <button data-m="vp" class="${DB.metric === 'vp' ? 'active' : ''}" onclick="dbSetMetric('vp')">${dbL('Volumen', 'Volume')}</button>
            <button data-m="retention" class="${DB.metric === 'retention' ? 'active' : ''}" onclick="dbSetMetric('retention')">${dbL('Retención', 'Retention')}</button>
          </div>
        </div>
        <div id="dbTrend">${dbTrendSvg()}</div>
        <div id="dbTrendSrc">${dbSrc('trend_' + DB.metric)}</div>
      </div>
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">${dbL('Rotación mensual de activos', 'Monthly active churn')}</div>
            <div class="card-subtitle"><span style="color:#06D6B8;">■</span> ${dbL('se activaron (VP ≥ 100; mes anterior < 100)', 'became active (PV ≥ 100; previous < 100)')} &nbsp; <span style="color:#EF4444;">■</span> ${dbL('dejaron de ser activos (mes anterior ≥ 100; ahora < 100)', 'dropped (previous ≥ 100; now < 100)')}</div>
          </div>
        </div>
        ${dbFlowSvg()}
        ${dbSrc('flow')}
      </div>` : '';

  // ── Estructura de rangos + departamentos
  const rankItems = net ? RANKS.filter(r => r.level >= 1 && net.rankLatest[r.id]).map(r => ({
    label: getRankName(r.id), icon: `<span style="margin-right:6px;">${r.icon}</span>`, value: net.rankLatest[r.id],
    color: r.color, sub: dbPct(net.rankLatest[r.id], net.active[nLast]) + '%',
  })) : [];
  const prefN = net ? (net.rankLatest.preferred_customer || 0) : 0;
  const structureCards = net ? `
      <div class="card">
        <div class="card-header"><div>
          <div class="card-title">${dbL('Rangos de los afiliados activos', 'Active affiliates by rank')}</div>
          <div class="card-subtitle">${dbL('Rango pagado en el último mes cerrado · VP ≥ 100', 'Paid rank in last closed month · PV ≥ 100')}${prefN ? ` · ${dbFmt(prefN)} ${dbL('clientes preferentes no incluidos', 'preferred customers excluded')}` : ''}</div>
        </div></div>
        ${dbHBars(rankItems)}${dbSrc('rank')}
      </div>
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">${dbL('Activos por departamento', 'Active by department')}</div>
            <div class="card-subtitle">${dbL('Mapa de ' + ctName() + ' · último mes cerrado · pasa el cursor sobre una región', ctName() + ' map · last closed month · hover a region')}</div>
          </div>
          <div class="pill-switch" id="dbMapSwitch">
            <button data-m="active" class="active" onclick="dbSetMapMetric('active')">${dbL('Activos', 'Active')}</button>
            <button data-m="rate" onclick="dbSetMapMetric('rate')">${dbL('% activos', '% active')}</button>
            <button data-m="avg" onclick="dbSetMapMetric('avg')">${dbL('VP prom.', 'Avg PV')}</button>
          </div>
        </div>
        <div id="dbMap" class="db-map"><div style="padding:40px; text-align:center; color:var(--text-muted);">${dbL('Cargando mapa…', 'Loading map…')}</div></div>
        ${dbSrc('dept')}
      </div>` : '';

  // ── Pronóstico: histograma, complejidad, cuellos de botella
  const buckets = [
    { label: '< 5%', lo: 0, hi: 5, color: '#CBD5E1' }, { label: '5–20%', lo: 5, hi: 20, color: '#94A3B8' },
    { label: '20–50%', lo: 20, hi: 50, color: '#FFA94D' }, { label: '50–80%', lo: 50, hi: 80, color: '#06D6B8' },
    { label: '≥ 80%', lo: 80, hi: 101, color: '#6C47FF' },
  ];
  const histo = buckets.map(b => ({ ...b, value: fs.inPlay.filter(a => { const v = fs.p(a, '3'); return v >= b.lo && v < b.hi; }).length, title: `${b.label}` }));
  const cxColors = { 1: '#10B981', 2: '#22C55E', 3: '#F59E0B', 4: '#F97316', 5: '#EF4444' };
  const cxLabels = { 1: 'Muy fácil', 2: 'Fácil', 3: 'Media', 4: 'Difícil', 5: 'Muy difícil' };
  const cxItems = [1, 2, 3, 4, 5].map(c => ({ label: `${c}<br><span style="font-size:0.62rem;">${cxLabels[c]}</span>`, title: cxLabels[c], value: fs.inPlay.filter(a => a.forecast.complexity === c).length, color: cxColors[c] }));

  const bnMonths = {};
  fs.inPlay.forEach(a => { const b = a.forecast.bottleneck; if (b && b.monthsNeeded != null) (bnMonths[b.key] = bnMonths[b.key] || []).push(b.monthsNeeded); });
  const median = arr => { const s = [...arr].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const bnColors = { vp: '#16A34A', lp3: '#6C47FF', ov: '#0EA5E9', front: '#FF8A34', enrolled: '#F59E0B', legs: '#EC4899', hidden: '#EF4444' };
  const bnItems = Object.entries(bnCount).filter(([k]) => k !== 'ok').sort((a, b) => b[1] - a[1]).map(([k, v]) => {
    const m = median(bnMonths[k] || []);
    return { label: (bnNames[k] || k).replace(/^./, c => c.toUpperCase()), value: v, color: bnColors[k] || '#6C47FF', sub: m != null ? `~${m} ${dbL('meses', 'mo')}` : '' };
  });

  const forecastCards = `
      <div class="card">
        <div class="card-header"><div>
          <div class="card-title">${dbL('Probabilidad de avanzar (3 meses)', 'Advance probability (3 mo)')}</div>
          <div class="card-subtitle">${dbL(`${dbFmt(fs.inPlay.length)} afiliados del Target Report con meta de ascenso`, `${dbFmt(fs.inPlay.length)} Target Report affiliates with a rank goal`)}</div>
        </div></div>
        ${dbColumns(histo)}${dbSrc('prob')}
      </div>
      <div class="card">
        <div class="card-header"><div>
          <div class="card-title">${dbL('Dificultad del ascenso', 'Advancement difficulty')}</div>
          <div class="card-subtitle">${dbL('Complejidad 1–5 según los requisitos que les faltan', 'Complexity 1–5 from their missing requirements')}</div>
        </div></div>
        ${dbColumns(cxItems)}${dbSrc('diff')}
      </div>
      <div class="card">
        <div class="card-header"><div>
          <div class="card-title">${dbL('¿Qué los frena?', 'What holds them back?')}</div>
          <div class="card-subtitle">${dbL('Requisito cuello de botella · meses típicos para cerrarlo', 'Bottleneck requirement · typical months to close it')}</div>
        </div></div>
        ${dbHBars(bnItems)}${dbSrc('bottleneck')}
      </div>`;

  // ── Riesgo de caída
  const churnAll = store.affiliates.filter(a => a.churn);
  const churnOpen = churnAll.filter(a => !a.churn.secured);
  const churnSecured = churnAll.length - churnOpen.length;
  const churnExpected = churnOpen.reduce((s, a) => s + a.churn.risk / 100, 0);
  const zeroVpStreak = churnOpen.filter(a => a.inTargetReport && (a.vp || 0) === 0 && a.churn.streak >= 3);
  const valuableOpen = churnOpen.filter(a => typeof actIsValuable === 'function' && actIsValuable(a));
  const cb = [
    { label: '< 20%', lo: 0, hi: 20, color: '#16A34A' }, { label: '20–40%', lo: 20, hi: 40, color: '#84CC16' },
    { label: '40–60%', lo: 40, hi: 60, color: '#F59E0B' }, { label: '60–80%', lo: 60, hi: 80, color: '#F97316' },
    { label: '≥ 80%', lo: 80, hi: 101, color: '#EF4444' },
  ].map(b => ({ ...b, value: valuableOpen.filter(a => a.churn.risk >= b.lo && a.churn.risk < b.hi).length, title: b.label }));
  const cm = store.forecastModel && store.forecastModel.churn;
  const topRisk = [...valuableOpen].filter(a => a.churn.risk >= 40)
    .sort((x, y) => (y.churn.risk * y.churn.avgVP3) - (x.churn.risk * x.churn.avgVP3)).slice(0, 6);
  const churnCards = churnAll.length ? `
      <div class="card">
        <div class="card-header"><div>
          <div class="card-title">${dbL('Riesgo de caída este mes', 'Drop-off risk this month')}</div>
          <div class="card-subtitle">${dbL(`Afiliados valiosos (Constructor o más, con equipo o volumen) · ${dbFmt(valuableOpen.length)} de ${dbFmt(churnAll.length)} activos del mes pasado`, `Valuable affiliates · ${dbFmt(valuableOpen.length)} of ${dbFmt(churnAll.length)} last-month actives`)}</div>
        </div><button class="btn btn-ghost btn-sm" onclick="AppState.todayFilter='churn'; navigateTo('today')">${dbL('Ver tareas', 'View tasks')}</button></div>
        ${dbColumns(cb)}
        ${dbSrc('churn')}
        <p style="font-size:0.78rem; color:var(--text-muted); margin:10px 0 0; line-height:1.5;">
          ${dbL(`Se esperan unas <strong>${Math.round(churnExpected)}</strong> caídas entre los ${dbFmt(churnOpen.length)} activos que aún no llegan a 100 VP este mes; ${dbFmt(churnSecured)} ya quedaron asegurados.`, `About <strong>${Math.round(churnExpected)}</strong> drops expected; ${dbFmt(churnSecured)} already secured.`)}
          ${cm && cm.auc ? dbL(` Modelo validado con los últimos 3 meses reales: AUC ${cm.auc} (0,5 = azar).`, ` Validated on the last 3 real months: AUC ${cm.auc}.`) : ''}
        </p>
        ${zeroVpStreak.length ? `
          <div style="margin-top:10px; padding:9px 12px; border-radius:var(--radius-sm); background:rgba(245,158,11,.12); border:1px solid rgba(245,158,11,.35); display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:0.78rem;">
            <span><strong>⏱️ ${dbL('Alerta temprana:', 'Early alert:')}</strong> ${dbFmt(zeroVpStreak.length)} ${dbL('afiliados con racha activa (≥3 meses) siguen en 0 VP este mes.', 'affiliates with active streak (≥3 mo) still at 0 PV this month.')}</span>
            <button class="btn btn-xs btn-secondary" onclick="AppState.todayFilter='early_retention'; navigateTo('today')">${dbL('Contactar ahora', 'Contact now')}</button>
          </div>` : ''}
      </div>
      <div class="card">
        <div class="card-header"><div>
          <div class="card-title">${dbL('A quién llamar primero', 'Who to call first')}</div>
          <div class="card-subtitle">${dbL('Mayor riesgo × volumen que se pierde', 'Highest risk × volume at stake')}</div>
        </div></div>
        ${dbSrc('call')}
        <div class="spark-list">
          ${topRisk.length ? topRisk.map(a => {
            const rank = RANKS.find(r => r.id === (a.highestRank || a.rankId)) || RANKS[0];
            return `<div class="spark-row" onclick="navigateTo('affiliate-detail', '${dbEsc(a.id)}')">
              <div class="spark-avatar" style="background:${rank.color}">${dbEsc(a.name.charAt(0))}</div>
              <div class="spark-meta"><div class="spark-name">${dbEsc(a.name)}</div>
                <div class="spark-sub"><span>${rank.icon} ${getRankName(rank.id)}</span><span>·</span><span>${dbL('prom. 3m', 'avg 3m')} ${a.churn.avgVP3} VP</span></div></div>
              <div class="spark-score"><strong style="color:${a.churn.risk >= 60 ? 'var(--danger)' : 'var(--amber)'}">${Math.round(a.churn.risk)}%</strong><span>${dbL('riesgo', 'risk')}</span></div>
            </div>`;
          }).join('') : `<div style="padding:24px; text-align:center; color:var(--text-muted);">${dbL('Sin afiliados valiosos en riesgo alto', 'No valuable affiliates at high risk')}</div>`}
        </div>
      </div>` : '';

  // ── Pipeline por rango objetivo
  const byTarget = {};
  fs.inGoal.forEach(a => {
    const id = a.targetRankId; if (!id) return;
    const e = byTarget[id] || (byTarget[id] = { n: 0, hot: 0, exp: 0 });
    e.n++; e.exp += fs.p(a, '3') / 100; if (fs.p(a, '3') >= 20) e.hot++;
  });
  const pipeline = RANKS.filter(r => byTarget[r.id] && byTarget[r.id].exp >= 0.05).map(r => ({
    label: getRankName(r.id), icon: `<span style="margin-right:6px;">${r.icon}</span>`, value: byTarget[r.id].exp, color: r.color,
    valueLabel: byTarget[r.id].exp.toFixed(1), sub: `${byTarget[r.id].hot} ${dbL('con ≥20%', 'with ≥20%')}`,
  }));
  const pipelineCard = `
    <div class="card">
      <div class="card-header"><div>
        <div class="card-title">${dbL('Avances esperados por rango objetivo (3 meses)', 'Expected advances by target rank (3 mo)')}</div>
        <div class="card-subtitle">${dbL('Suma de probabilidades calibradas; indica cuántos ascensos deberían ocurrir hacia cada rango', 'Sum of calibrated probabilities: how many promotions to expect into each rank')}</div>
      </div></div>
      ${dbHBars(pipeline)}${dbSrc('pipeline')}
    </div>`;

  // ── Mejores oportunidades
  const top = [...fs.inGoal].sort((a, b) => (fs.p(b, '3') - fs.p(a, '3')) || ((b.forecast.probability['1'] || 0) - (a.forecast.probability['1'] || 0))).slice(0, 7);
  const opp = `
    <div class="card">
      <div class="card-header">
        <div><div class="card-title">${t('topOpportunities')}</div><div class="card-subtitle">${dbL('Mayor probabilidad real de avanzar en 3 meses', 'Highest real probability of advancing in 3 months')}</div></div>
        <button class="btn btn-ghost btn-sm" onclick="navigateTo('predictions')">${t('viewAll')}</button>
      </div>
      ${dbSrc('opp')}
      <div class="spark-list">
        ${top.map(a => {
          const rank = RANKS.find(r => r.id === a.rankId) || RANKS[0];
          const sv = store.getAffiliateSparkline(a.id, 'lp3');
          const isUp = sv.length >= 2 ? sv[sv.length - 1] >= sv[0] : true;
          const p3 = fs.p(a, '3');
          return `<div class="spark-row" onclick="navigateTo('affiliate-detail', '${dbEsc(a.id)}')">
            <div class="spark-avatar" style="background:${rank.color}">${dbEsc(a.name.charAt(0))}</div>
            <div class="spark-meta">
              <div class="spark-name">${dbEsc(a.name)}</div>
              <div class="spark-sub"><span>${dbEsc(a.id)}</span><span>·</span><span style="color:${rank.color}; font-weight:600;">${rank.icon} ${getRankName(rank.id)} → ${dbEsc(a.targetRank || '')}${(a.ranksAhead || 1) >= 2 ? ` <b style="color:var(--success);">+${a.ranksAhead}</b>` : ''}</span></div>
            </div>
            <div class="spark-chart">${renderMiniSparklineSVG(sv, isUp ? '#16A34A' : '#EF4444')}</div>
            <div class="spark-score"><strong style="color:${getScoreColor(p3)}">${Math.round(p3)}%</strong><span>${dbEsc(a.forecast.etaLabel)}</span></div>
          </div>`;
        }).join('')}
      </div>
    </div>`;

  const leaders = `
    <div class="card">
      <div class="card-header">
        <div><div class="card-title" style="display:flex; align-items:center; gap:7px;">${uiIcon('leaders', 18)} ${t('leaders')}</div><div class="card-subtitle">${t('networkOverview')}</div></div>
        <button class="btn btn-ghost btn-sm" onclick="navigateTo('leaders')">${t('viewAll')}</button>
      </div>
      ${dbSrc('leaders')}
      <div class="grid-leaders">${renderLeadersList()}</div>
    </div>`;

  if (typeof setTimeout === 'function' && typeof document !== 'undefined') {
    setTimeout(dbDrawMap, 0);
    setTimeout(dbLayoutMasonry, 0);
  }
  return `
    <div class="page-header">
      <div><h1>${getGreeting()}</h1><p>${t('dashboardSubtitle')}</p></div>
      <button class="btn btn-primary btn-sm" onclick="navigateTo('import')">${uiIcon('import', 15)} ${t('importData')}</button>
    </div>
    ${kpis}
    ${dbSrc('kpis')}
    ${dbChangesCard()}
    ${curPanel}
    ${insight}
    <div class="bento-masonry" id="dbMasonry">
      ${evolutionCards}
      ${forecastCards}
      ${churnCards}
      ${pipelineCard}
      ${opp}
      ${structureCards}
    </div>
    ${leaders}`;
}

let _dbMasonryObs = null;
let _dbMasonryRaf = null;
function dbLayoutMasonry() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const grid = document.getElementById('dbMasonry');
  if (!grid || !grid.children) return;
  const measure = () => {
    if (!grid.isConnected) return;
    if (window.innerWidth <= 860) {
      for (const el of grid.children) {
        if (el.style.gridRowEnd) el.style.gridRowEnd = '';
      }
      return;
    }
    const cs = window.getComputedStyle(grid);
    const rowH = parseFloat(cs.getPropertyValue('grid-auto-rows')) || 8;
    const gap = parseFloat(cs.getPropertyValue('row-gap')) || 18;
    for (const el of grid.children) {
      const prev = el.style.gridRowEnd;
      el.style.gridRowEnd = 'auto';
      const h = el.getBoundingClientRect().height;
      const span = Math.max(1, Math.ceil((h + gap) / (rowH + gap)));
      const next = `span ${span}`;
      el.style.gridRowEnd = prev === next ? prev : next;
    }
  };
  const schedule = () => {
    if (_dbMasonryRaf) cancelAnimationFrame(_dbMasonryRaf);
    _dbMasonryRaf = requestAnimationFrame(measure);
  };
  measure();
  if (typeof ResizeObserver !== 'undefined') {
    if (_dbMasonryObs) _dbMasonryObs.disconnect();
    _dbMasonryObs = new ResizeObserver(schedule);
    for (const el of grid.children) _dbMasonryObs.observe(el);
  }
}

// Las gráficas son SVG/HTML en línea: no hay nada que dibujar después de insertar la página.
function renderDashboardCharts() { /* sin-op: el dashboard se renderiza completo en renderDashboard() */ }


// ───────────── Banners de procedencia: de dónde sale cada gráfica y con qué criterios ─────────────
function dbSrcDefs() {
  const net = store.network || {};
  const cur = net.current || {};
  const cov = store.coverage || {};
  const p = cov.performance || {}, tg = cov.target || {};
  const lastM = dbMonthShort(p.lastClosedMonth || (net.months ? net.months[net.months.length - 1] : ''));
  const curM = dbMonthShort(tg.month || cur.month || store.activeMonth || '');
  const nPerf = dbFmt(p.loaded || net.totalNetwork || 0);
  const nTgt = dbFmt(tg.loaded || cur.inReport || 0);
  const PERF = { es: 'Distributor Performance', en: 'Distributor Performance', c: '#6C47FF' };
  const TGT = { es: 'Target Report', en: 'Target Report', c: '#06B6A0' };
  const MOD = { es: 'Modelo estadístico', en: 'Statistical model', c: '#FF8A34' };
  return {
    kpis: {
      tags: [PERF, TGT, MOD],
      es: [
        ['Activos último mes cerrado', `Performance, columnas de VP mensual (${lastM}). Activo = VP ≥ 100. Se cuentan los ${nPerf} afiliados del archivo; la variación compara contra el mes anterior.`],
        ['Retención mensual', `Performance: de los activos del mes anterior, qué % vuelve a tener VP ≥ 100 en ${lastM}.`],
        ['Cierran rango este mes', `Target Report (${curM}): afiliados que ya cumplen todos los requisitos del siguiente rango, o con probabilidad de cierre este mes ≥ 90 %. Solo los ${nTgt} del Target.`],
        ['Avances esperados (3 meses)', `Modelo de regresión logística entrenado con 12 meses del Performance; se suma la probabilidad a 3 meses de los afiliados del Target con meta de ascenso (sin los que deben recalificar). No incluye afiliados fuera del Target: no tienen inscritos ni piernas verificables.`],
      ],
      en: [
        ['Active, last closed month', `Performance monthly PV columns (${lastM}). Active = PV ≥ 100, across all ${nPerf} affiliates.`],
        ['Monthly retention', `Performance: share of last month's actives with PV ≥ 100 in ${lastM}.`],
        ['Ranking up this month', `Target Report (${curM}): everyone meeting all next-rank requirements, or ≥ 90 % chance to close this month.`],
        ['Expected advances (3 mo)', `Logistic model trained on 12 months of Performance; sums the 3-month probability of Target affiliates with a rank goal.`],
      ],
    },
    current: {
      tags: [TGT, PERF],
      es: [
        ['Fuente', `Solo Target Report de ${curM}: ${nTgt} filas. El Performance únicamente trae meses cerrados, por eso no se usa para el mes en curso.`],
        ['Qué se mide', 'Con VP ≥ 100 = campo LP del Target. "Ya activos y siguen activos" compara a esos mismos afiliados contra su VP del último mes cerrado (Performance), para que la comparación sea justa.'],
        ['Límite', 'El Target solo lista a los afiliados cercanos a avanzar, no a toda la red; por eso representa una fracción de los activos del mes cerrado.'],
        ['Control de frescura', 'Se compara el VP, LP 3 Niveles y OV de cada afiliado del Target con su cierre del mes anterior. Si son idénticos (como pasa justo después del cierre), el volumen no es del mes nuevo y se avisa.'],
      ],
      en: [
        ['Source', `Target Report only (${curM}), ${nTgt} rows.`],
        ['Measured', 'PV ≥ 100 uses the Target LP field; the same affiliates are compared with their last closed-month PV.'],
        ['Limit', 'The Target only lists affiliates close to advancing, not the whole network.'],
      ],
    },
    trend_active: { tags: [PERF], es: [['Datos', `${nPerf} afiliados × 12 meses de VP (columnas "Personal Volume" del Performance).`], ['Criterio', 'Un afiliado es activo en un mes si su VP de ese mes es ≥ 100. Se cuenta cada mes por separado, con todos los afiliados (sin sesgo de supervivencia).']], en: [['Data', `${nPerf} affiliates × 12 months of PV.`], ['Criterion', 'Active in a month if PV ≥ 100.']] },
    trend_vp: { tags: [PERF], es: [['Datos', 'Suma del VP mensual (LP) de todos los afiliados del Performance, 12 meses cerrados.'], ['Criterio', 'Solo se suman valores de VP mayores que 0. Es volumen personal, no volumen organizacional.']], en: [['Data', 'Sum of monthly PV of all Performance affiliates.'], ['Criterion', 'Only PV > 0 is summed.']] },
    trend_retention: { tags: [PERF], es: [['Datos', 'VP mensual de cada afiliado en meses consecutivos (Performance).'], ['Criterio', 'Retención de un mes = afiliados activos (VP ≥ 100) en el mes anterior que siguen activos, dividido entre los activos del mes anterior. El primer mes no tiene base.']], en: [['Data', 'Consecutive monthly PV.'], ['Criterion', 'Active last month and still active ÷ active last month.']] },
    flow: { tags: [PERF], es: [['Datos', 'VP mensual de todos los afiliados del Performance (12 meses), comparando cada mes con el anterior.'], ['Se activaron (barras verdes)', 'VP ≥ 100 este mes y < 100 el mes anterior. Solo se compara cada mes contra el inmediato anterior.'], ['Dejaron de ser activos (barras rojas)', 'VP ≥ 100 el mes anterior y < 100 este mes (incluye VP entre 1 y 99 y VP 0). Cuenta cada afiliado una vez por mes.'], ['Verificación', 'Activos del mes = activos del mes anterior − dejaron + se activaron.']], en: [['Data', 'Monthly PV of all Performance affiliates.'], ['Activated', 'PV ≥ 100 now and < 100 before; split into reactivated (active earlier in the window) and no prior activity in the window.'], ['Dropped', 'PV ≥ 100 before and < 100 now.'], ['Check', 'Active = previous − dropped + activated.']] },
    rank: { tags: [PERF], es: [['Datos', `"Paid As Rank" de ${lastM} (Performance) de los afiliados con VP ≥ 100 ese mes.`], ['Criterio', 'Es el rango pagado del último mes cerrado, no el HighRank histórico. Se excluyen los clientes preferentes.']], en: [['Data', `"Paid As Rank" of ${lastM} for affiliates with PV ≥ 100.`], ['Criterion', 'Paid rank, not HighRank; preferred customers excluded.']] },
    dept: { tags: [PERF], es: [['Datos', `Columna "Bill State" y VP de ${lastM} del Performance (${nPerf} afiliados). Los nombres se normalizan al código DANE de cada departamento (quita tildes y mayúsculas; reconoce también las abreviaturas del Target, p. ej. BOG, VAC).`], ['Criterio', 'Activo = VP ≥ 100 en el último mes cerrado. "% activos" = activos ÷ afiliados registrados en ese departamento; "VP prom." = VP promedio de sus activos. El color se escala contra el departamento con el valor más alto.'], ['Mapa', 'Límites departamentales DANE (Marco Geoestadístico Nacional 2018), simplificados para la web. Bogotá D.C. se marca con un punto porque es muy pequeña. Afiliados sin departamento reconocido no se pintan (se indican debajo del mapa).']], en: [['Data', `"Bill State" and ${lastM} PV, normalised to DANE codes.`], ['Criterion', 'Active = PV ≥ 100; % active = active ÷ registered; colour scaled to the highest department.'], ['Map', 'DANE 2018 department boundaries, simplified.']] },
    prob: { tags: [TGT, PERF, MOD], es: [['Datos', `Requisitos actuales del Target (${curM}) + historial de 12 meses del Performance de cada afiliado.`], ['Criterio', 'Probabilidad de alcanzar el siguiente rango en 3 meses (regresión logística calibrada con backtest). Entran afiliados del Target con meta superior a su HighRank; los que deben recalificar primero no cuentan. Cada barra agrupa afiliados por rango de probabilidad.']], en: [['Data', 'Target requirements + 12-month Performance history.'], ['Criterion', '3-month probability from a calibrated logistic model; Target affiliates only.']] },
    diff: { tags: [TGT, MOD], es: [['Datos', 'Requisitos que le faltan a cada afiliado del Target frente al siguiente rango (VP, LP 3 niveles, OV, inscritos, frontales, piernas).'], ['Criterio', 'Complejidad de 1 a 5: combina el requisito pendiente más difícil (máximo) y el promedio de los que faltan; cada requisito se puntúa por los meses que tardaría en cerrarse y por la complejidad base de config/complexity.json (editable).']], en: [['Data', 'Missing requirements vs. next rank.'], ['Criterion', 'Complexity 1–5 from the hardest missing requirement; weights in config/complexity.json.']] },
    bottleneck: { tags: [TGT, MOD], es: [['Datos', 'Brechas de cada afiliado del Target frente al siguiente rango y su ritmo histórico (Performance).'], ['Criterio', 'Cuello de botella = el requisito que más meses tardaría en cerrarse. Se cuenta un afiliado por requisito; "meses" es el tiempo típico estimado para cerrarlo.']], en: [['Data', 'Gaps vs. next rank and historical pace.'], ['Criterion', 'Bottleneck = requirement taking the most months.']] },
    churn: { tags: [PERF, TGT, MOD], es: [['Datos', `VP mensual de los 12 meses del Performance; afiliados activos (VP ≥ 100) en ${lastM}. El VP de ${curM} del Target indica quién ya quedó asegurado.`], ['Criterio', 'Modelo que estima la probabilidad de no llegar a 100 VP este mes usando solo meses pasados (promedio de 3 meses, racha activa, último VP, tendencia). Validado con los últimos 3 meses reales. "Asegurado" = el Target ya muestra VP ≥ 100.']], en: [['Data', 'Performance PV history; Target PV marks secured.'], ['Criterion', 'Model of the chance of missing 100 PV, trained on past months only.']] },
    call: { tags: [PERF, MOD], es: [['Datos', 'Riesgo de caída (modelo) y VP promedio de 3 meses (Performance).'], ['Criterio', 'Orden = riesgo × VP promedio de 3 meses (volumen en juego), con riesgo ≥ 40 %. Solo afiliados activos el mes anterior, aún no asegurados en el Target, y de valor (Constructor o más, con equipo o volumen).']], en: [['Data', 'Drop-off risk and 3-month average PV.'], ['Criterion', 'Ordered by risk × volume at stake.']] },
    pipeline: { tags: [TGT, MOD], es: [['Datos', 'Probabilidad a 3 meses de cada afiliado del Target con meta de ascenso.'], ['Criterio', 'Para cada rango objetivo se suman las probabilidades (no se cuentan personas): la cifra indica cuántos ascensos se esperan. El número pequeño es cuántos tienen ≥ 20 %.']], en: [['Data', '3-month probability per Target affiliate.'], ['Criterion', 'Probabilities summed per target rank.']] },
    opp: { tags: [TGT, PERF, MOD], es: [['Datos', 'Requisitos del Target (' + curM + ') e historial del Performance.'], ['Criterio', 'Los 7 afiliados del Target con mayor probabilidad a 3 meses (desempata la de 1 mes).']], en: [['Data', 'Target requirements and Performance history.'], ['Criterion', 'Top 7 by 3-month probability.']] },
    leaders: { tags: [PERF], es: [['Datos', 'Columnas "Enroller ID / Name" del Performance y los afiliados de la lista.'], ['Criterio', 'Se agrupan los afiliados de la lista por su matriculador (enroller oficial) y se muestran los de mayor equipo.']], en: [['Data', 'Enroller columns of Performance.'], ['Criterion', 'Listed affiliates grouped by enroller.']] },
  };
}

function dbSrc(key) {
  if (typeof AppState !== 'undefined' && AppState.showStatExplanations === false) return '';
  const d = dbSrcDefs()[key];
  if (!d) return '';
  const es = AppState.currentLang === 'es';
  const rows = (es ? d.es : d.en) || d.es;
  const tags = (d.tags || []).map(t => `<span style="background:${t.c}1f; color:${t.c}; border:1px solid ${t.c}55; padding:1px 8px; border-radius:999px; font-size:0.68rem; font-weight:700;">${es ? t.es : t.en}</span>`).join(' ');
  const body = rows.map(r => `<div><strong>${dbEsc(r[0])}:</strong> ${dbEsc(r[1])}</div>`).join('');
  return `<div class="db-src"><div class="db-src-head">${typeof uiIcon === 'function' ? uiIcon('info', 14) : ''} ${dbL('De dónde salen estos datos', 'Where this data comes from')} ${tags}</div>${body}</div>`;
}

function dbMirrorWarn() {
  const cur = store.network && store.network.current;
  const m = cur && cur.volumeMirror;
  if (!m || !m.likelyNotStarted) return '';
  return `<div style="margin:0 0 14px; padding:10px 14px; border-radius:var(--radius-md); background:rgba(245,158,11,.12); border:1px solid rgba(245,158,11,.45); border-left:4px solid var(--amber); font-size:0.8rem; line-height:1.5;">
    ⚠️ <strong>${dbL('El Target aún no trae volumen propio de', 'The Target has no own volume yet for')} ${dbMonthShort(cur.month)}.</strong>
    ${dbL('En', 'For')} <strong>${dbFmt(m.identical)}</strong> ${dbL('de', 'of')} ${dbFmt(m.comparable)} ${dbL('afiliados (', 'affiliates (')}${m.pct}%${dbL(') el VP, LP 3 Niveles y OV son idénticos a su cierre de', ') PV, 3-Level LP and OV equal their close of')} ${dbMonthShort(cur.lastClosedMonth)} ${dbL('en el Performance: el backoffice todavía no empezó a contar el mes nuevo (o el reporte se bajó antes del reinicio). Lo que sí cambia en el Target son el rango en tiempo real, inscritos y piernas. Las cifras de "VP ≥ 100 hoy" son, en realidad, las del mes cerrado; descarga un Target más adelante en el mes para ver el volumen nuevo.', 'in Performance: the back office has not started counting the new month (or the report was pulled before the reset). Real-time rank, enrollees and legs do change. "PV ≥ 100 today" figures are really the closed month\'s; pull a later Target to see new volume.')}
  </div>`;
}


// ───────────── Mapa del país por departamento / estado / provincia ─────────────
const DB_MAP = { metric: 'active', geo: null, loading: null };

function dbLoadGeo() {
  if (DB_MAP.geo) return Promise.resolve(DB_MAP.geo);
  if (!DB_MAP.loading) {
    const url = (typeof ctGeoUrl === 'function' && ctGeoUrl()) || (typeof ctGeoUrl === 'function' ? null : '/data/geo/colombia.json');
    DB_MAP.loading = url ? fetch(url).then(r => r.json()).then(g => (DB_MAP.geo = g)).catch(() => null) : Promise.resolve(null);
  }
  return DB_MAP.loading;
}

function dbSetMapMetric(m) {
  DB_MAP.metric = m;
  document.querySelectorAll('#dbMapSwitch button').forEach(b => b.classList.toggle('active', b.getAttribute('data-m') === m));
  dbDrawMap();
}

function dbMapColor(t) {
  // violeta claro -> violeta intenso
  const a = [237, 233, 254], b = [76, 29, 149];
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

async function dbDrawMap() {
  const box = document.getElementById('dbMap');
  if (!box) return;
  const net = store.network;
  const geo = await dbLoadGeo();
  if (!geo || !geo.depts || !net || !net.departmentsAll) {
    box.innerHTML = `<div style="padding:30px; text-align:center; color:var(--text-muted); font-size:0.85rem;">${dbL('No hay datos de departamentos para dibujar el mapa. Vuelve a procesar los reportes.', 'No department data to draw the map.')}</div>`;
    return;
  }
  const byCode = {};
  net.departmentsAll.forEach(d => { byCode[d.code] = d; });
  const metric = DB_MAP.metric;
  const val = d => !d ? 0 : metric === 'rate' ? (d.registered ? (100 * d.active / d.registered) : 0) : metric === 'avg' ? d.avgVP : d.active;
  const fmt = v => metric === 'rate' ? v.toFixed(1) + '%' : metric === 'avg' ? dbFmt(v) + ' LP' : dbFmt(v);
  const maxV = Math.max(...geo.depts.map(g => val(byCode[g.code])), 1);
  const [W, H] = geo.viewBox;
  const ranked = [...geo.depts].sort((a, b) => val(byCode[b.code]) - val(byCode[a.code]));
  const topCodes = new Set(ranked.slice(0, 9).map(g => g.code));

  const paths = geo.depts.map(g => {
    const d = byCode[g.code];
    const v = val(d);
    const t = metric === 'active' ? Math.sqrt(v / maxV) : v / maxV;
    return `<path d="${g.d}" data-code="${g.code}" fill="${d && v > 0 ? dbMapColor(0.08 + 0.92 * t) : 'var(--track-bg)'}" stroke="var(--bg-card, #fff)" stroke-width="1.1" stroke-linejoin="round" style="cursor:pointer; transition:opacity .15s;"/>`;
  }).join('');
  const capCode = (geo.capital !== undefined) ? geo.capital : '11';
  const labels = geo.depts.filter(g => topCodes.has(g.code) && g.code !== capCode).map(g => {
    const v = val(byCode[g.code]);
    const t = metric === 'active' ? Math.sqrt(v / maxV) : v / maxV;
    return `<text x="${g.cx}" y="${g.cy + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="${t > 0.45 ? '#fff' : '#3b2a8c'}" pointer-events="none">${fmt(v)}</text>`;
  }).join('');
  const bog = capCode ? geo.depts.find(g => g.code === capCode) : null;
  const bogMark = bog ? `<circle cx="${bog.cx}" cy="${bog.cy}" r="7" fill="${dbMapColor(0.08 + 0.92 * (metric === 'active' ? Math.sqrt(val(byCode[capCode]) / maxV) : val(byCode[capCode]) / maxV))}" stroke="#1e1b4b" stroke-width="1.6" data-code="${capCode}" style="cursor:pointer;"/><text x="${bog.cx + 11}" y="${bog.cy + 4}" font-size="11" font-weight="700" fill="var(--text-primary)" pointer-events="none">${dbEsc(capCode === '11' ? 'Bogotá' : bog.name)} · ${fmt(val(byCode[capCode]))}</text>` : '';

  const legend = [0, 0.25, 0.5, 0.75, 1].map(t => `<span style="display:inline-block; width:34px; height:10px; background:${dbMapColor(0.08 + 0.92 * t)};"></span>`).join('');
  const top = ranked.slice(0, 5).map((g, i) => {
    const d = byCode[g.code];
    return `<div style="display:flex; justify-content:space-between; gap:8px; font-size:0.78rem;"><span>${i + 1}. ${dbEsc(g.name)}</span><strong>${fmt(val(d))}</strong></div>`;
  }).join('');
  const unm = net.departmentsUnmappedActive || 0;

  box.style.position = 'relative';
  box.innerHTML = `
    <div style="display:grid; grid-template-columns:minmax(0,1.5fr) minmax(150px,1fr); gap:14px; align-items:center;">
      <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block; max-height:520px;">${paths}${labels}${bogMark}</svg>
      <div>
        <div style="font-weight:700; font-size:0.8rem; margin-bottom:6px;">${dbL('Top 5', 'Top 5')}</div>
        <div style="display:flex; flex-direction:column; gap:5px; margin-bottom:14px;">${top}</div>
        <div style="font-size:0.7rem; color:var(--text-muted); margin-bottom:3px;">${dbL('Menor', 'Low')} → ${dbL('Mayor', 'High')}</div>
        <div style="display:flex; border-radius:5px; overflow:hidden; margin-bottom:10px;">${legend}</div>
        ${geo.source ? `<div style="font-size:0.66rem; color:var(--text-muted); margin-bottom:6px;">${dbL('Mapa', 'Map')}: ${dbEsc(geo.source)}</div>` : ''}
        ${unm ? `<div style="font-size:0.7rem; color:var(--text-muted);">${dbFmt(unm)} ${dbL('activos sin departamento reconocido no se pintan.', 'active affiliates without a recognised department are not drawn.')}</div>` : ''}
      </div>
    </div>
    <div id="dbMapTip" style="display:none; position:absolute; z-index:5; pointer-events:none; background:var(--text-primary, #111); color:#fff; padding:8px 10px; border-radius:8px; font-size:0.76rem; line-height:1.45; box-shadow:0 6px 18px rgba(0,0,0,.25);"></div>`;

  const tip = box.querySelector('#dbMapTip');
  box.querySelectorAll('[data-code]').forEach(el => {
    const code = el.getAttribute('data-code');
    const g = geo.depts.find(x => x.code === code);
    const d = byCode[code];
    const move = ev => {
      const r = box.getBoundingClientRect();
      tip.style.left = Math.min(ev.clientX - r.left + 14, r.width - 190) + 'px';
      tip.style.top = (ev.clientY - r.top + 14) + 'px';
    };
    el.addEventListener('mouseenter', ev => {
      el.style.opacity = '.78';
      tip.innerHTML = `<strong>${dbEsc(g.name)}</strong><br>${dbL('Activos', 'Active')}: ${dbFmt(d ? d.active : 0)}<br>${dbL('Registrados', 'Registered')}: ${dbFmt(d ? d.registered : 0)}<br>${dbL('% activos', '% active')}: ${d && d.registered ? (100 * d.active / d.registered).toFixed(1) : '0'}%<br>${dbL('VP promedio', 'Avg PV')}: ${dbFmt(d ? d.avgVP : 0)} LP`;
      tip.style.display = 'block';
      move(ev);
    });
    el.addEventListener('mousemove', move);
    el.addEventListener('mouseleave', () => { el.style.opacity = '1'; tip.style.display = 'none'; });
  });
}
