// reports.js — Reportes PDF para afiliados y matriculadores (líderes).
// El PDF se genera con el motor de impresión del navegador (Imprimir → Guardar como PDF): sin librerías y con diseño propio.
// Para enviarlo: botón WhatsApp / Correo abre el mensaje listo y se adjunta el PDF descargado.

function rpEs() { return AppState.currentLang !== 'en'; }
function rpEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function rpNum(n) { return Math.round(Number(n) || 0).toLocaleString('es-CO'); }
function rpClean(name) { return String(name || '').replace(/\((CO|US|MX|PE|EC)\)\s*$/i, '').trim(); }
function rpRank(id) { return RANKS.find(r => r.id === id) || RANKS[0]; }
function rpProgress(a) { return Math.max(0, Math.min(100, (a.nextRankProgress && a.nextRankProgress.overall) || 0)); }
function rpMonthLabel() { return typeof formatMonthLong === 'function' ? formatMonthLong(store.activeMonth) : (store.activeMonth || ''); }

const RP_CSS = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: 'Segoe UI', Roboto, Arial, sans-serif; color: #1f2937; background: #fff; font-size: 12.5px; line-height: 1.45; }
  .page { width: 210mm; min-height: 297mm; padding: 0 0 18mm; position: relative; page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .hero { background: linear-gradient(135deg, #3b1d8f 0%, #6C47FF 55%, #06b6a0 100%); color: #fff; padding: 16mm 16mm 12mm; }
  .brand { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; opacity: .85; display: flex; justify-content: space-between; }
  .hero h1 { margin: 10px 0 2px; font-size: 27px; line-height: 1.15; }
  .hero .sub { opacity: .92; font-size: 13px; }
  .chips { margin-top: 12px; display: flex; gap: 8px; flex-wrap: wrap; }
  .chip { background: rgba(255,255,255,.18); border: 1px solid rgba(255,255,255,.35); padding: 4px 11px; border-radius: 999px; font-size: 11.5px; }
  .body { padding: 8mm 16mm 0; }
  h2 { font-size: 15px; margin: 18px 0 8px; color: #3b1d8f; border-bottom: 2px solid #ede9fe; padding-bottom: 4px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 4px; }
  .kpi { border: 1px solid #e5e7eb; border-radius: 10px; padding: 9px 11px; background: #faf9ff; }
  .kpi small { display: block; color: #6b7280; font-size: 10.5px; }
  .kpi b { font-size: 18px; color: #3b1d8f; }
  .bar { height: 10px; background: #ede9fe; border-radius: 99px; overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 99px; }
  .ok { background: #10b981; } .mid { background: #f59e0b; } .low { background: #8b5cf6; }
  .req { margin-bottom: 11px; page-break-inside: avoid; }
  .req .row { display: flex; justify-content: space-between; margin-bottom: 3px; font-weight: 600; }
  .req .row span:last-child { font-weight: 500; color: #4b5563; }
  .req .meta { font-size: 10.5px; color: #6b7280; margin-top: 2px; }
  .box { border-radius: 12px; padding: 12px 14px; margin: 10px 0; page-break-inside: avoid; }
  .box.motiv { background: linear-gradient(135deg, #ecfdf5, #eff6ff); border: 1px solid #a7f3d0; }
  .box.todo { background: #fffbeb; border: 1px solid #fde68a; }
  .box.note { background: #f9fafb; border: 1px solid #e5e7eb; color: #4b5563; font-size: 11px; }
  .box h3 { margin: 0 0 6px; font-size: 13px; }
  ul { margin: 4px 0 0 18px; padding: 0; } li { margin-bottom: 3px; }
  table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
  th { text-align: left; background: #3b1d8f; color: #fff; padding: 6px 8px; font-weight: 600; }
  td { padding: 6px 8px; border-bottom: 1px solid #eef0f4; vertical-align: top; }
  tr { page-break-inside: avoid; } tr:nth-child(even) td { background: #faf9ff; }
  .pct { font-weight: 700; color: #3b1d8f; }
  .mini { width: 70px; display: inline-block; vertical-align: middle; margin-right: 6px; }
  .foot { position: absolute; bottom: 7mm; left: 16mm; right: 16mm; font-size: 9.5px; color: #9ca3af; display: flex; justify-content: space-between; border-top: 1px solid #eee; padding-top: 5px; }
  .lstep { border: 1px solid #e5e7eb; border-radius: 12px; padding: 10px 12px; margin: 0 0 10px; page-break-inside: avoid; background: #fff; }
  .lstep .lh { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; }
  .lstep .lh b { font-size: 13.5px; color: #3b1d8f; }
  .lstep .tag { font-size: 10px; font-weight: 700; background: #ede9fe; color: #5b21b6; border-radius: 99px; padding: 1px 7px; margin-left: 6px; }
  .lstep .pr { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
  .lstep .pr span { background: #faf9ff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 3px 8px; font-size: 11px; }
  .lstep .pr b { color: #3b1d8f; }
  .lstep table { font-size: 11px; } .lstep th { background: #6b7280; padding: 4px 7px; } .lstep td { padding: 4px 7px; }
  .lmini th { background: #4b5563; font-size: 10.5px; } .lmini td { font-size: 10.5px; }
  .yes { color: #059669; font-weight: 700; } .no { color: #b45309; font-weight: 700; }
  .ph { background: #6C47FF; color: #fff; padding: 9mm 16mm 6mm; } .ph h1 { margin: 2px 0 0; font-size: 19px; } .ph div { font-size: 11.5px; opacity: .9; }
  .toolbar { position: fixed; top: 10px; right: 10px; background: #111827; color: #fff; padding: 8px 12px; border-radius: 10px; font-size: 12px; z-index: 9; }
  .toolbar button { background: #6C47FF; color: #fff; border: 0; border-radius: 7px; padding: 5px 11px; margin-left: 8px; cursor: pointer; }
  @media print { .toolbar { display: none; } }
`;

function rpDoc(title, inner) {
  const es = rpEs();
  return `<!DOCTYPE html><html lang="${es ? 'es' : 'en'}"><head><meta charset="utf-8"><title>${rpEsc(title)}</title><style>${RP_CSS}</style></head><body>
  <div class="toolbar">${es ? 'Elige "Guardar como PDF" como destino' : 'Choose "Save as PDF" as destination'}<button onclick="window.print()">${es ? 'Imprimir / Guardar PDF' : 'Print / Save PDF'}</button></div>
  ${inner}</body></html>`;
}

function rpOpen(title, inner) {
  const w = window.open('', '_blank');
  if (!w) { showToast(rpEs() ? 'El navegador bloqueó la ventana. Permite ventanas emergentes para este sitio.' : 'Pop-up blocked. Allow pop-ups for this site.', 'error'); return; }
  w.document.open(); w.document.write(rpDoc(title, inner)); w.document.close();
  w.document.title = title;
  setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* el usuario puede usar el botón */ } }, 600);
}

function rpFoot(left) {
  return `<div class="foot"><span>${rpEsc(left)}</span><span>${rpEs() ? 'Generado' : 'Generated'} ${new Date().toLocaleDateString('es-CO')} · 4Life Predict</span></div>`;
}

function rpBars(timeline) {
  const pts = (timeline || []).slice(-6);
  if (pts.length < 2) return '';
  const max = Math.max(1, ...pts.map(p => p.lp3 || 0));
  const w = 520, h = 110, bw = 44, gap = (w - pts.length * bw) / (pts.length + 1);
  const bars = pts.map((p, i) => {
    const bh = Math.max(3, ((p.lp3 || 0) / max) * (h - 34));
    const x = gap + i * (bw + gap);
    return `<rect x="${x}" y="${h - 18 - bh}" width="${bw}" height="${bh}" rx="5" fill="${p.current ? '#06b6a0' : '#8b5cf6'}"/>
      <text x="${x + bw / 2}" y="${h - 22 - bh}" font-size="9" text-anchor="middle" fill="#4b5563">${rpNum(p.lp3)}</text>
      <text x="${x + bw / 2}" y="${h - 4}" font-size="9" text-anchor="middle" fill="#6b7280">${rpEsc((typeof dbMonthShort === 'function' ? dbMonthShort(p.month) : p.month))}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-height:130px">${bars}</svg>`;
}

// ───────────── Reporte individual ─────────────
function rpP(v) { return v == null ? '–' : Math.round(v) + '%'; }

// Una tarjeta por rango: probabilidad 1/3/6 meses, tiempo, dificultad y requisitos uno a uno.
function rpLadderCards(a) {
  const es = rpEs();
  const steps = typeof ladderSteps === 'function' ? ladderSteps(a, true) : [];
  return steps.map(s => {
    const rows = s.factors.map(f => {
      const label = (typeof t === 'function' ? t(f.name) : f.name) + (f.key === 'legs' && f.legRank ? ` (${getRankName(f.legRank)})` : '');
      const gap = Math.max(0, (f.required || 0) - (f.current || 0));
      return `<tr><td>${rpEsc(label)}</td><td>${rpNum(f.current)}</td><td>${rpNum(f.required)}</td>
        <td class="${f.met ? 'yes' : 'no'}">${f.met ? '✅ ' + (es ? 'Cumplido' : 'Met') : (es ? 'Faltan ' : 'Missing ') + rpNum(gap)}</td></tr>`;
    }).join('');
    return `<div class="lstep"><div class="lh"><div><b>${s.rank.icon} ${rpEsc(getRankName(s.rankId))}</b>${s.ahead >= 2 ? `<span class="tag">+${s.ahead}</span>` : `<span class="tag">${es ? 'Siguiente' : 'Next'}</span>`}</div>
        <div class="pct">${s.met}/${s.total} ${es ? 'requisitos' : 'req.'} · ${s.progress}%</div></div>
      <div class="pr"><span>${es ? 'Este mes' : '1 month'}: <b>${rpP(s.p['1'])}</b></span><span>${es ? '3 meses' : '3 months'}: <b>${rpP(s.p['3'])}</b></span><span>${es ? '6 meses' : '6 months'}: <b>${rpP(s.p['6'])}</b></span>
        <span>⏱️ ${rpEsc(s.etaLabel || '–')}</span><span>${es ? 'Dificultad' : 'Difficulty'}: <b>${rpEsc(s.complexityLabel || '–')}</b></span></div>
      ${s.bottleneck && s.bottleneck.label ? `<div class="meta" style="margin:0 0 6px;">🔒 ${es ? 'Lo que más pesa' : 'Main blocker'}: <b>${rpEsc(s.bottleneck.label)}</b></div>` : ''}
      ${rows ? `<table><thead><tr><th>${es ? 'Requisito' : 'Requirement'}</th><th>${es ? 'Actual' : 'Current'}</th><th>${es ? 'Necesario' : 'Needed'}</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : ''}</div>`;
  }).join('');
}

function rpAffiliateLadderPage(a, name) {
  const es = rpEs();
  const cards = a.inTargetReport ? rpLadderCards(a) : '';
  if (!cards) return '';
  return `<div class="page"><div class="ph"><div>4Life ${rpEsc(typeof ctName === 'function' ? ctName() : 'Colombia')} · ${rpEsc(rpMonthLabel())}</div>
      <h1>${es ? 'Camino de rangos: detalle por rango' : 'Rank path: detail per rank'}</h1><div>${rpEsc(name)} · ID ${rpEsc(a.id)}</div></div>
    <div class="body"><div class="box note" style="margin-top:0">${es
      ? 'Cada rango exige cumplir también los anteriores, por eso la probabilidad baja a medida que se sube. Aquí ves, rango por rango, qué tan cerca estás y qué te falta.'
      : 'Each rank also requires the previous ones, so the probability drops as you go up. Here is each rank, how close you are and what is missing.'}</div>
      ${cards}</div>${rpFoot(name)}</div>`;
}

function rpAffiliateHtml(a) {
  const es = rpEs();
  const rank = rpRank(a.rankId);
  const next = (a.targetRankId && RANKS.find(r => r.id === a.targetRankId)) || RANKS.find(r => r.level === rank.level + 1);
  const ahead = a.ranksAhead || (next ? Math.max(1, next.level - rank.level) : 1);
  const name = rpClean(a.name);
  const first = actFirstName(name);
  const inT = !!a.inTargetReport;
  const factors = a.predictionFactors || [];
  const missing = (a.advancementEval && a.advancementEval.missingRequirements) || [];
  const fc = a.forecast && a.forecast.eligible ? a.forecast : null;
  const prog = rpProgress(a);
  const left = actDaysLeft();
  const tl = store.getAffiliateTimeline(a.id).filter(h => !h.mirrored);

  const reqs = !inT
    ? `<div class="box note">📍 ${es ? 'Este afiliado no aparece en el Target Report del mes en curso, por eso no hay cifras actuales para medir sus requisitos. Se muestra su último mes cerrado.' : 'Not in the current Target Report: no current figures to measure requirements.'}</div>`
    : !next ? `<div class="box motiv"><h3>🏆 ${es ? '¡Rango máximo alcanzado!' : 'Maximum rank reached!'}</h3></div>`
    : factors.map(f => {
      const label = (typeof t === 'function' ? t(f.name) : f.name) + (f.key === 'legs' && f.legRank ? ` (${getRankName(f.legRank)})` : '');
      const pct = Math.round(Math.min(f.progress, 1) * 100);
      const gap = Math.max(0, (f.required || 0) - (f.current || 0));
      return `<div class="req"><div class="row"><span>${rpEsc(label)}</span><span><b>${rpNum(f.current)}</b> / ${rpNum(f.required)}</span></div>
        <div class="bar"><i class="${f.met ? 'ok' : f.progress >= 0.7 ? 'mid' : 'low'}" style="width:${pct}%"></i></div>
        <div class="meta">${f.met ? '✅ ' + (es ? 'Cumplido' : 'Met') : `${pct}% · ${es ? 'te faltan' : 'missing'} <b>${rpNum(gap)}</b>`}</div></div>`;
    }).join('');

  const motiv = prog >= 80 ? (es ? `¡${first}, estás a un paso de ${next ? getRankName(next.id) : 'tu siguiente meta'}! Un último empujón y lo logras.` : 'You are one step away!')
    : prog >= 50 ? (es ? `${first}, ya recorriste más de la mitad del camino hacia ${next ? getRankName(next.id) : 'tu siguiente rango'}. Sigue con constancia.` : 'You are past halfway. Keep going.')
    : (es ? `${first}, cada pedido y cada persona que inscribes te acerca a ${next ? getRankName(next.id) : 'tu siguiente rango'}. Empieza por lo que más te falta.` : 'Every order and enrollment moves you forward.');

  const actions = [];
  if (inT && next) {
    if (fc && fc.bottleneck) actions.push(`${es ? 'Enfócate primero en' : 'Focus first on'}: <b>${rpEsc(fc.bottleneck.label)}</b> (${es ? 'faltan' : 'missing'} ${rpNum(fc.bottleneck.gap)}).`);
    missing.slice(0, 4).forEach(m => actions.push(rpEsc(m)));
    if (left > 0) actions.push(es ? `Quedan <b>${left} día${left === 1 ? '' : 's'}</b> para el cierre del mes.` : `${left} day(s) left in the month.`);
  }

  return `<div class="page">
    <div class="hero"><div class="brand"><span>4Life ${rpEsc(typeof ctName === 'function' ? ctName() : 'Colombia')}</span><span>${rpEsc(rpMonthLabel())}</span></div>
      <h1>${es ? 'Tu avance, ' : 'Your progress, '}${rpEsc(first)}</h1>
      <div class="sub">${rpEsc(name)} · ID ${rpEsc(a.id)}</div>
      <div class="chips"><span class="chip">${rank.icon} ${rpEsc(getRankName(rank.id))}</span>${next ? `<span class="chip">🎯 ${es ? 'Meta' : 'Goal'}: ${next.icon} ${rpEsc(getRankName(next.id))}${ahead >= 2 ? ` (+${ahead})` : ''}</span>` : ''}${inT && next ? `<span class="chip">${prog}% ${es ? 'completado' : 'complete'}</span>` : ''}</div></div>
    <div class="body">
      ${inT ? `<div class="kpis">
        <div class="kpi"><small>VP ${es ? 'personal' : 'personal'}</small><b>${rpNum(a.vp)}</b></div>
        <div class="kpi"><small>LP 3 ${es ? 'niveles' : 'levels'}</small><b>${rpNum(a.lp3)}</b></div>
        <div class="kpi"><small>OV</small><b>${rpNum(a.ov)}</b></div>
        <div class="kpi"><small>${es ? 'Frontales / Totales' : 'Front / Total'}</small><b>${a.frontlineEnrolled || 0} / ${a.enrolled || 0}</b></div></div>` : ''}
      <div class="box motiv"><h3>💬 ${es ? 'Mensaje para ti' : 'A message for you'}</h3>${motiv}</div>
      <h2>${es ? 'Lo que necesitas para el siguiente rango' : 'What you need for the next rank'}</h2>
      ${reqs}
      ${actions.length ? `<div class="box todo"><h3>✅ ${es ? 'Tu plan para los próximos días' : 'Your plan'}</h3><ul>${actions.map(x => `<li>${x}</li>`).join('')}</ul></div>` : ''}
      ${fc ? `<h2>${es ? 'Probabilidad de lograrlo' : 'Likelihood'}</h2>
        <div class="kpis" style="grid-template-columns:repeat(4,1fr)">
          <div class="kpi"><small>${es ? 'Este mes' : 'This month'}</small><b>${fc.probability['1']}%</b></div>
          <div class="kpi"><small>${es ? 'En 3 meses' : '3 months'}</small><b>${fc.probability['3']}%</b></div>
          <div class="kpi"><small>${es ? 'En 6 meses' : '6 months'}</small><b>${fc.probability['6']}%</b></div>
          <div class="kpi"><small>${es ? 'A tu ritmo' : 'At your pace'}</small><b style="font-size:13px">${rpEsc(fc.etaLabel || '—')}</b></div></div>` : ''}
      ${tl.length > 1 ? `<h2>${es ? 'Tu evolución (LP 3 niveles)' : 'Your trend (3-level LP)'}</h2>${rpBars(tl)}` : ''}
      <div class="box note">${es ? 'Cifras del Target Report del mes en curso y del historial de meses cerrados (Performance). Las probabilidades son estimaciones estadísticas, no garantías.' : 'Figures from the current Target Report and closed months. Probabilities are estimates.'}</div>
    </div>${rpFoot(name)}</div>${rpAffiliateLadderPage(a, name)}`;
}

function rpAffiliateMessage(a) {
  const es = rpEs(); const first = actFirstName(a.name);
  const next = (a.targetRankId && RANKS.find(r => r.id === a.targetRankId)) || RANKS.find(r => r.level === rpRank(a.rankId).level + 1);
  if (!a.inTargetReport || !next) return `Hola ${first} 👋 Te comparto tu reporte de avance de 4Life.`;
  const ahead = a.ranksAhead || 1;
  return `Hola ${first} 👋 Te comparto tu reporte de avance: vas en un ${rpProgress(a)}% hacia ${getRankName(next.id)}${ahead >= 2 ? ` (+${ahead} rangos)` : ''}. Ahí ves exactamente qué te falta y un plan para lograrlo 💪${actDaysLeft() > 0 ? ` Quedan ${actDaysLeft()} días para el cierre.` : ''}`;
}

// ───────────── Reporte de matriculador / líder ─────────────
function rpLeaderMembers(leaderId, o) {
  let list = store.getLeaderAffiliates(leaderId).filter(a => rpRank(a.rankId).level < 99);
  if (o.onlyTarget) list = list.filter(a => a.inTargetReport);
  if (o.onlyActive) list = list.filter(a => a.active);
  if (o.rank && o.rank !== 'all') list = list.filter(a => a.rankId === o.rank);
  if (o.excludeMax) list = list.filter(a => RANKS.find(r => r.level === rpRank(a.rankId).level + 1));
  list = list.filter(a => rpProgress(a) >= o.minPct && (o.maxPct == null || rpProgress(a) <= o.maxPct));
  list.sort((x, y) => o.sort === 'name' ? rpClean(x.name).localeCompare(rpClean(y.name)) : rpProgress(y) - rpProgress(x));
  return list.slice(0, o.limit || 40);
}

// Detalle por rango de cada afiliado de la red (una tabla compacta por persona).
function rpLeaderDetailPage(leader, members) {
  const es = rpEs();
  const blocks = members.filter(a => a.inTargetReport).map(a => {
    const steps = typeof ladderSteps === 'function' ? ladderSteps(a, true) : [];
    if (!steps.length) return '';
    const rows = steps.map(s => `<tr><td><b>${s.rank.icon} ${rpEsc(getRankName(s.rankId))}</b>${s.ahead >= 2 ? ` <small style="color:#059669;font-weight:700;">(+${s.ahead})</small>` : ''}</td>
      <td>${s.met}/${s.total} · ${s.progress}%</td><td>${rpP(s.p['1'])}</td><td>${rpP(s.p['3'])}</td><td>${rpP(s.p['6'])}</td>
      <td>${rpEsc(s.etaLabel || '–')}</td><td>${rpEsc(s.complexityLabel || '–')}</td>
      <td>${rpEsc((s.factors.filter(f => !f.met).map(f => (typeof t === 'function' ? t(f.name) : f.name) + ' −' + rpNum(Math.max(0, (f.required || 0) - (f.current || 0)))).slice(0, 3).join(' · ')) || (es ? 'Todo cumplido' : 'All met'))}</td></tr>`).join('');
    return `<div class="lstep"><div class="lh"><div><b>${rpEsc(rpClean(a.name))}</b> <small style="color:#6b7280">ID ${rpEsc(a.id)} · ${rpRank(a.rankId).icon} ${rpEsc(getRankName(a.rankId))}</small></div></div>
      <table class="lmini"><thead><tr><th>${es ? 'Rango' : 'Rank'}</th><th>${es ? 'Requisitos' : 'Req.'}</th><th>1m</th><th>3m</th><th>6m</th><th>${es ? 'Tiempo' : 'ETA'}</th><th>${es ? 'Dificultad' : 'Difficulty'}</th><th>${es ? 'Lo que falta' : 'Missing'}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }).join('');
  if (!blocks) return '';
  return `<div class="page"><div class="ph"><div>4Life ${rpEsc(typeof ctName === 'function' ? ctName() : 'Colombia')} · ${rpEsc(rpMonthLabel())}</div>
      <h1>${es ? 'Detalle por rango de tu red' : 'Per-rank detail of your team'}</h1><div>${rpEsc(rpClean(leader.name))}</div></div>
    <div class="body"><div class="box note" style="margin-top:0">${es
      ? 'Para cada persona se muestran todos los rangos alcanzables: requisitos cumplidos, probabilidad a 1, 3 y 6 meses, tiempo estimado, dificultad y lo que falta. La probabilidad baja en cada rango porque exige cumplir también los anteriores.'
      : 'Every reachable rank for each person: requirements met, 1/3/6-month probability, ETA, difficulty and what is missing.'}</div>${blocks}</div>${rpFoot(rpClean(leader.name))}</div>`;
}

function rpLeaderHtml(leader, members, o, all) {
  const es = rpEs();
  const lr = rpRank(leader.rank);
  const first = actFirstName(rpClean(leader.name));
  const ready = members.filter(a => rpProgress(a) >= 80).length;
  const close = members.filter(a => rpProgress(a) >= 50 && rpProgress(a) < 80).length;
  const active = all.filter(a => a.active).length;
  const rows = members.map(a => {
    const next = (a.targetRankId && RANKS.find(r => r.id === a.targetRankId)) || RANKS.find(r => r.level === rpRank(a.rankId).level + 1);
    const ahead = a.ranksAhead || 1;
    const p = rpProgress(a);
    const lad = (typeof ladderSteps === 'function' ? ladderSteps(a, true) : []).map(s => `<div style="white-space:nowrap">${s.rank.icon} ${rpEsc(getRankName(s.rankId))}: <b>${rpP(s.p['3'])}</b></div>`).join('');
    const miss = ((a.advancementEval && a.advancementEval.missingRequirements) || []).slice(0, 3).join(' · ');
    return `<tr><td><b>${rpEsc(rpClean(a.name))}</b><br><small style="color:#6b7280">ID ${rpEsc(a.id)}</small></td>
      <td>${rpRank(a.rankId).icon} ${rpEsc(getRankName(a.rankId))}</td>
      <td>${next ? next.icon + ' ' + rpEsc(getRankName(next.id)) + (ahead >= 2 ? ` <small style="color:#059669;font-weight:700;">(+${ahead})</small>` : '') : '—'}</td>
      <td style="white-space:nowrap"><span class="mini bar"><i class="${p >= 80 ? 'ok' : p >= 50 ? 'mid' : 'low'}" style="width:${p}%"></i></span><span class="pct">${p}%</span></td>
      <td style="font-size:10.5px">${lad || '—'}<div style="color:#9ca3af">${es ? 'prob. a 3 meses' : '3-month prob.'}</div></td>
      <td style="font-size:10.5px">${rpEsc(miss || (a.inTargetReport ? '—' : (es ? 'Sin datos del mes' : 'No current data')))}</td></tr>`;
  }).join('');
  const crit = [`${es ? 'Avance' : 'Progress'} ≥ ${o.minPct}%`, o.onlyTarget ? (es ? 'con datos del mes' : 'with current data') : '', o.onlyActive ? (es ? 'solo activos' : 'active only') : '',
    o.rank && o.rank !== 'all' ? `${es ? 'rango' : 'rank'} ${getRankName(o.rank)}` : ''].filter(Boolean).join(' · ');

  return `<div class="page">
    <div class="hero"><div class="brand"><span>4Life ${rpEsc(typeof ctName === 'function' ? ctName() : 'Colombia')}</span><span>${rpEsc(rpMonthLabel())}</span></div>
      <h1>${es ? 'Tu red está en movimiento' : 'Your team is moving'}</h1>
      <div class="sub">${rpEsc(rpClean(leader.name))} · ${lr.icon} ${rpEsc(getRankName(leader.rank))} · ID ${rpEsc(leader.id)}</div>
      <div class="chips"><span class="chip">👥 ${all.length} ${es ? 'afiliados en tu red' : 'in your network'}</span><span class="chip">🔥 ${members.length} ${es ? 'cerca de avanzar' : 'close to advancing'}</span></div></div>
    <div class="body">
      <div class="kpis"><div class="kpi"><small>${es ? 'Afiliados en la red' : 'Network'}</small><b>${all.length}</b></div>
        <div class="kpi"><small>${es ? 'Activos (VP ≥ 100)' : 'Active'}</small><b>${active}</b></div>
        <div class="kpi"><small>${es ? 'Casi listos (≥ 80%)' : 'Almost there'}</small><b>${ready}</b></div>
        <div class="kpi"><small>${es ? 'En camino (50–79%)' : 'On the way'}</small><b>${close}</b></div></div>
      <div class="box motiv"><h3>💬 ${es ? 'Mensaje para ti' : 'A message for you'}</h3>${es
        ? `${rpEsc(first)}, ${members.length ? `estas <b>${members.length}</b> personas de tu red están cerca de su siguiente rango. Una llamada, un mensaje o una reunión de apoyo esta semana puede ser lo que les falta para lograrlo.` : 'este mes revisa a tu red y acompaña a quienes más lo necesitan.'}`
        : `${members.length} people in your team are close to their next rank.`}</div>
      <h2>${es ? 'A quién motivar y qué les falta' : 'Who to motivate and what they need'}</h2>
      ${members.length ? `<table><thead><tr><th>${es ? 'Afiliado' : 'Affiliate'}</th><th>${es ? 'Rango actual' : 'Current'}</th><th>${es ? 'Meta' : 'Goal'}</th><th>${es ? 'Avance' : 'Progress'}</th><th>${es ? 'Probabilidad por rango' : 'Probability per rank'}</th><th>${es ? 'Lo que falta' : 'Missing'}</th></tr></thead><tbody>${rows}</tbody></table>`
        : `<div class="box note">${es ? 'Ningún afiliado cumple los criterios elegidos.' : 'No one matches the criteria.'}</div>`}
      <div class="box todo"><h3>✅ ${es ? 'Cómo ayudarles' : 'How to help'}</h3><ul>
        <li>${es ? 'Empieza por los de mayor avance: son los que más rápido se convierten en logros.' : 'Start with the highest progress.'}</li>
        <li>${es ? 'Pregunta por su mayor obstáculo (volumen personal, inscritos o piernas) y ayúdales con un plan simple.' : 'Ask about their main obstacle.'}</li>
        <li>${es ? 'Agenda una llamada corta o reunión de equipo antes del cierre.' : 'Schedule a short call before the close.'}</li></ul></div>
      <div class="box note">${es ? 'Criterios del reporte' : 'Criteria'}: ${rpEsc(crit)}. ${es ? 'Cifras del Target Report del mes en curso.' : ''}</div>
    </div>${rpFoot(rpClean(leader.name))}</div>${rpLeaderDetailPage(leader, members)}`;
}

function rpLeaderMessage(leader, count) {
  const first = actFirstName(rpClean(leader.name));
  return `Hola ${first} 👋 Te comparto el reporte de tu red de 4Life: hay ${count} persona${count === 1 ? '' : 's'} cerca de su siguiente rango. Ahí ves a quién motivar y qué les falta a cada uno 💪`;
}

// ───────────── Ventanas (modal) ─────────────
function rpModal(html) {
  rpCloseModal();
  const m = document.createElement('div');
  m.id = 'rpModal';
  m.style.cssText = 'position:fixed; inset:0; z-index:9000; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; padding:16px;';
  m.onclick = e => { if (e.target === m) rpCloseModal(); };
  m.innerHTML = `<div style="background:var(--bg-card,#fff); color:var(--text-primary,#111); width:100%; max-width:480px; border-radius:16px; padding:22px; box-shadow:0 20px 50px rgba(0,0,0,.4); max-height:92vh; overflow:auto;">${html}</div>`;
  document.body.appendChild(m);
}
function rpCloseModal() { const m = document.getElementById('rpModal'); if (m) m.remove(); }

function rpShareButtons(waAction, mailAction, pdfAction, hasPhone) {
  const es = rpEs();
  return `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:16px;">
    <button class="btn btn-primary" onclick="${pdfAction}">📄 ${es ? 'Descargar / imprimir PDF' : 'Download / print PDF'}</button>
    <button class="btn btn-secondary" onclick="${waAction}">💬 WhatsApp</button>
    <button class="btn btn-secondary" onclick="${mailAction}">✉️ ${es ? 'Correo' : 'Email'}</button></div>
    <p style="font-size:0.74rem; color:var(--text-muted); margin:10px 0 0;">${es ? '1) Genera el PDF y guárdalo. 2) Abre WhatsApp o el correo con el mensaje listo y adjunta el archivo.' : '1) Save the PDF. 2) Open WhatsApp/email with the message ready and attach it.'}${hasPhone ? '' : ` ${es ? 'No hay teléfono registrado: WhatsApp pedirá elegir el contacto.' : ''}`}</p>`;
}

function rpOpenAffiliate(id) {
  const a = store.affiliates.find(x => String(x.id) === String(id)); if (!a) return;
  const es = rpEs();
  rpModal(`<h3 style="margin:0 0 4px;">📄 ${es ? 'Reporte del afiliado' : 'Affiliate report'}</h3>
    <div style="color:var(--text-muted); font-size:0.85rem;">${rpEsc(rpClean(a.name))} · ${rpEsc(getRankName(a.rankId))}${a.inTargetReport ? ` · ${rpProgress(a)}%` : ''}</div>
    ${rpShareButtons(`rpWhatsApp('${a.id}')`, `rpEmail('${a.id}')`, `rpPrintAffiliate('${a.id}')`, !!normalizePhoneCO(a.phone))}
    <div style="text-align:right; margin-top:12px;"><button class="btn btn-ghost btn-sm" onclick="rpCloseModal()">${es ? 'Cerrar' : 'Close'}</button></div>`);
}
function rpPrintAffiliate(id) {
  const a = store.affiliates.find(x => String(x.id) === String(id)); if (!a) return;
  rpOpen(`Reporte ${rpClean(a.name)} - ${store.activeMonth}`, rpAffiliateHtml(a));
}
function rpWhatsApp(id) {
  const a = store.affiliates.find(x => String(x.id) === String(id)); if (!a) return;
  const ph = normalizePhoneCO(a.phone);
  window.open(`https://wa.me/${ph || ''}?text=${encodeURIComponent(rpAffiliateMessage(a))}`, '_blank', 'noopener');
}
function rpEmail(id) {
  const a = store.affiliates.find(x => String(x.id) === String(id)); if (!a) return;
  location.href = `mailto:?subject=${encodeURIComponent('Tu reporte de avance 4Life - ' + rpMonthLabel())}&body=${encodeURIComponent(rpAffiliateMessage(a) + '\n\n(Adjunta aquí el PDF descargado)')}`;
}

const RP_LEADER = { id: null, o: { minPct: 50, maxPct: null, onlyTarget: true, onlyActive: false, rank: 'all', excludeMax: true, sort: 'pct', limit: 40 } };

function rpOpenLeader(leaderId) {
  RP_LEADER.id = leaderId;
  rpRenderLeaderModal();
}
function rpLeaderObj() {
  const id = RP_LEADER.id;
  const found = store.getUniqueLeaders().find(l => String(l.id) === String(id));
  const affs = store.getLeaderAffiliates(id);
  return found || { id, name: (affs[0] && (affs[0].enrollerName || affs[0].leaderName)) || String(id), rank: (affs[0] && affs[0].leaderRank) || 'builder' };
}
function rpRenderLeaderModal() {
  const es = rpEs(); const o = RP_LEADER.o; const leader = rpLeaderObj();
  const all = store.getLeaderAffiliates(RP_LEADER.id);
  const sel = rpLeaderMembers(RP_LEADER.id, o);
  const ranks = [...new Set(all.map(a => a.rankId))].map(id => rpRank(id)).sort((x, y) => x.level - y.level);
  const lblStyle = 'font-size:0.8rem; display:flex; align-items:center; gap:7px; margin:7px 0;';
  rpModal(`<h3 style="margin:0 0 2px;">📄 ${es ? 'Reporte para motivar a la red' : 'Network report'}</h3>
    <div style="color:var(--text-muted); font-size:0.85rem; margin-bottom:12px;">${rpEsc(rpClean(leader.name))} · ${all.length} ${es ? 'afiliados' : 'affiliates'}</div>
    <label style="font-size:0.8rem;">${es ? 'Incluir afiliados con avance desde' : 'Include progress from'} <b id="rpPctVal">${o.minPct}%</b></label>
    <input type="range" min="0" max="95" step="5" value="${o.minPct}" style="width:100%;" oninput="RP_LEADER.o.minPct=+this.value; rpRefreshCount(); document.getElementById('rpPctVal').textContent=this.value+'%'">
    <label style="${lblStyle}"><input type="checkbox" ${o.onlyTarget ? 'checked' : ''} onchange="RP_LEADER.o.onlyTarget=this.checked; rpRefreshCount()"> ${es ? 'Solo con datos del mes en curso (Target)' : 'Only with current-month data'}</label>
    <label style="${lblStyle}"><input type="checkbox" ${o.onlyActive ? 'checked' : ''} onchange="RP_LEADER.o.onlyActive=this.checked; rpRefreshCount()"> ${es ? 'Solo activos (VP ≥ 100)' : 'Active only'}</label>
    <label style="${lblStyle}"><input type="checkbox" ${o.excludeMax ? 'checked' : ''} onchange="RP_LEADER.o.excludeMax=this.checked; rpRefreshCount()"> ${es ? 'Excluir rango máximo' : 'Exclude max rank'}</label>
    <div style="display:flex; gap:8px; margin-top:8px; flex-wrap:wrap;">
      <select class="form-control" style="flex:1; min-width:150px;" onchange="RP_LEADER.o.rank=this.value; rpRefreshCount()"><option value="all">${es ? 'Todos los rangos' : 'All ranks'}</option>${ranks.map(r => `<option value="${r.id}" ${o.rank === r.id ? 'selected' : ''}>${r.icon} ${rpEsc(getRankName(r.id))}</option>`).join('')}</select>
      <select class="form-control" style="flex:1; min-width:150px;" onchange="RP_LEADER.o.limit=+this.value; rpRefreshCount()">${[10, 20, 40, 80].map(n => `<option value="${n}" ${o.limit === n ? 'selected' : ''}>${es ? 'Máx.' : 'Max'} ${n}</option>`).join('')}</select></div>
    <div id="rpCount" style="margin-top:12px; padding:9px 12px; border-radius:10px; background:rgba(108,71,255,.1); font-size:0.85rem;"></div>
    ${rpShareButtons('rpLeaderWhatsApp()', 'rpLeaderEmail()', 'rpPrintLeader()', !!rpLeaderPhone())}
    <div style="text-align:right; margin-top:12px;"><button class="btn btn-ghost btn-sm" onclick="rpCloseModal()">${es ? 'Cerrar' : 'Close'}</button></div>`);
  rpRefreshCount();
}
function rpRefreshCount() {
  const n = rpLeaderMembers(RP_LEADER.id, RP_LEADER.o).length;
  const el = document.getElementById('rpCount');
  if (el) el.innerHTML = rpEs() ? `Se incluirán <b>${n}</b> afiliado${n === 1 ? '' : 's'} en el reporte.` : `<b>${n}</b> included.`;
}
function rpLeaderPhone() {
  const a = store.affiliates.find(x => String(x.id) === String(RP_LEADER.id));
  return a ? normalizePhoneCO(a.phone) : null;
}
function rpPrintLeader() {
  const leader = rpLeaderObj();
  const members = rpLeaderMembers(RP_LEADER.id, RP_LEADER.o);
  rpOpen(`Reporte red ${rpClean(leader.name)} - ${store.activeMonth}`, rpLeaderHtml(leader, members, RP_LEADER.o, store.getLeaderAffiliates(RP_LEADER.id)));
}
function rpLeaderWhatsApp() {
  const n = rpLeaderMembers(RP_LEADER.id, RP_LEADER.o).length;
  window.open(`https://wa.me/${rpLeaderPhone() || ''}?text=${encodeURIComponent(rpLeaderMessage(rpLeaderObj(), n))}`, '_blank', 'noopener');
}
function rpLeaderEmail() {
  const n = rpLeaderMembers(RP_LEADER.id, RP_LEADER.o).length;
  location.href = `mailto:?subject=${encodeURIComponent('Reporte de tu red 4Life - ' + rpMonthLabel())}&body=${encodeURIComponent(rpLeaderMessage(rpLeaderObj(), n) + '\n\n(Adjunta aquí el PDF descargado)')}`;
}
