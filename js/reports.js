// reports.js — Reportes PDF para afiliados y matriculadores (líderes).
// El PDF se genera con el motor de impresión del navegador (Imprimir → Guardar como PDF): sin librerías y con diseño propio.
// Para enviarlo: botón WhatsApp / Correo abre el mensaje listo y se adjunta el PDF descargado.

function rpEs() { return AppState.currentLang !== 'en'; }
function rpEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function rpNum(n) { return Math.round(Number(n) || 0).toLocaleString('es-CO'); }
function rpClean(name) { return String(name || '').replace(/\((CO|US|MX|PE|EC)\)\s*$/i, '').trim(); }
function rpRank(id) { return RANKS.find(r => r.id === id) || RANKS[0]; }
function rpProgress(a) { return Math.round(Math.max(0, Math.min(100, (a.nextRankProgress && a.nextRankProgress.overall) || 0))); }
function rpMonthLabel() { return typeof formatMonthLong === 'function' ? formatMonthLong(store.activeMonth) : (store.activeMonth || ''); }

// Sin alturas fijas ni tamaño de papel impuesto: el contenido fluye y las hojas las decide el navegador (Carta o A4).
// Así nunca queda una página vacía. El margen lo repiten las filas vacías de thead/tfoot en cada hoja.
const RP_CSS = `
  @page { margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html { background: #e9ebf3; }
  body { margin: 0; font-family: Inter, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1c2140; font-size: 11.5px; line-height: 1.45; }
  .sheet { width: 100%; max-width: 210mm; margin: 0 auto; border-collapse: collapse; background: #fff; }
  .sheet > thead > tr > td, .sheet > tfoot > tr > td { height: 11mm; padding: 0; }
  .sheet > tbody > tr > td { padding: 0 13mm; vertical-align: top; }
  .new-page { break-before: page; }
  .keep { break-inside: avoid; }
  svg { display: block; }
  .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4mm; font-size: 10.5px; color: #69708d; }
  .top .logo { display: flex; align-items: center; gap: 8px; font-weight: 700; color: #1c2140; font-size: 12px; }
  .top .logo i { width: 26px; height: 26px; border-radius: 8px; background: #5b3df5; color: #fff; font-style: normal; font-size: 11px; display: flex; align-items: center; justify-content: center; }
  .hero { display: flex; align-items: center; gap: 8mm; padding: 7mm 8mm; border-radius: 16px; color: #fff; background: linear-gradient(120deg, #23175f 0%, #4a2fd6 62%, #1590a0 100%); break-inside: avoid; }
  .hero .txt { flex: 1; min-width: 0; }
  .hero h1 { margin: 0 0 3px; font-size: 25px; line-height: 1.15; letter-spacing: -.4px; }
  .hero .who { font-size: 11.5px; opacity: .85; }
  .hero .msg { margin: 9px 0 0; font-size: 12.5px; line-height: 1.5; max-width: 118mm; }
  .path { display: flex; align-items: center; gap: 9px; margin-top: 11px; font-weight: 600; font-size: 12px; flex-wrap: wrap; }
  .rank-pin { display: inline-flex; vertical-align: middle; } .rank-pin img, .rank-pin-svg { width: 22px; height: 22px; }
  .path .rank-pin img, .path .rank-pin-svg { width: 34px; height: 34px; } .step .nm .rank-pin img { width: 28px; height: 28px; }
  .path > span { display: inline-flex; align-items: center; gap: 6px; background: rgba(255,255,255,.15); border-radius: 99px; padding: 4px 12px; }
  .path em { font-style: normal; opacity: .7; }
  .strip { display: flex; margin: 5mm 0 0; border: 1px solid #e3e6f0; border-radius: 14px; break-inside: avoid; }
  .strip > div { flex: 1; padding: 10px 14px; border-left: 1px solid #e3e6f0; }
  .strip > div:first-child { border-left: 0; }
  .strip small { display: block; color: #69708d; font-size: 10px; }
  .strip b { font-size: 19px; letter-spacing: -.3px; line-height: 1.3; }
  .strip b.sm { font-size: 13px; line-height: 1.95; }
  .strip u { text-decoration: none; display: block; color: #69708d; font-size: 9.5px; }
  h2 { font-size: 14px; margin: 6.5mm 0 2.5mm; letter-spacing: -.2px; break-after: avoid; }
  h2 small { font-weight: 400; font-size: 10.5px; color: #69708d; margin-left: 6px; letter-spacing: 0; }
  .cols { display: flex; gap: 8mm; align-items: flex-start; }
  .cols > div { flex: 1; min-width: 0; }
  .bar { height: 8px; background: #e9ebf5; border-radius: 99px; overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 99px; }
  .ok { background: #12a375; } .mid { background: #f0a020; } .low { background: #7a63f7; }
  .req { margin-bottom: 11px; break-inside: avoid; }
  .req .row { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 4px; font-weight: 600; }
  .req .row span:last-child { font-weight: 400; color: #4c5372; white-space: nowrap; }
  .req .meta { font-size: 10px; color: #69708d; margin-top: 3px; }
  .good { color: #0b8a62; font-weight: 700; } .miss { color: #b4540a; font-weight: 700; }
  .plan { list-style: none; margin: 0; padding: 0; counter-reset: p; }
  .plan li { counter-increment: p; position: relative; padding: 0 0 9px 29px; break-inside: avoid; }
  .plan li::before { content: counter(p); position: absolute; left: 0; top: -1px; width: 20px; height: 20px; border-radius: 50%; background: #ece8ff; color: #4a2fd6; font-weight: 700; font-size: 10.5px; line-height: 20px; text-align: center; }
  .prob { display: flex; align-items: center; gap: 10px; margin-bottom: 9px; }
  .prob span { width: 62px; color: #4c5372; } .prob .bar { flex: 1; } .prob b { width: 38px; text-align: right; }
  .note { margin-top: 6mm; padding-top: 3mm; border-top: 1px solid #e3e6f0; color: #69708d; font-size: 9.5px; break-inside: avoid; }
  .info { background: #f4f5fb; border-radius: 12px; padding: 11px 14px; color: #4c5372; margin-top: 5mm; break-inside: avoid; }
  .step { border: 1px solid #e3e6f0; border-radius: 14px; padding: 11px 14px; margin-bottom: 3.5mm; break-inside: avoid; }
  .step:last-child { margin-bottom: 0; }          /* su margen no debe abrir una hoja nueva */
  .step .sh { display: flex; align-items: center; gap: 12px; }
  .step .sh .nm { width: 47mm; font-size: 13px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
  .step .sh .bar { flex: 1; } .step .sh > b { width: 82px; text-align: right; white-space: nowrap; }
  .tag { vertical-align: middle; font-size: 9px; font-weight: 700; background: #ece8ff; color: #4a2fd6; border-radius: 99px; padding: 1px 7px; white-space: nowrap; }
  .facts { display: flex; margin: 8px 0 2px; }
  .facts div { flex: 1; font-weight: 700; } .facts small { display: block; font-weight: 400; color: #69708d; font-size: 9.5px; }
  table.t { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  table.t th { text-align: left; color: #69708d; font-weight: 600; font-size: 9.5px; padding: 5px 8px 5px 0; border-bottom: 1.5px solid #cfd4e6; }
  table.t td { padding: 7px 8px 7px 0; border-bottom: 1px solid #eceef6; vertical-align: middle; }
  table.t tr { break-inside: avoid; } table.t thead { display: table-header-group; }
  .step table.t td { padding: 4px 8px 4px 0; } .step table.t tr:last-child td { border-bottom: 0; }
  table.t small { color: #69708d; font-size: 9.5px; }
  .rk { vertical-align: middle; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
  .num { text-align: right !important; white-space: nowrap; }
  .pbar { display: flex; align-items: center; gap: 7px; } .pbar .bar { width: 58px; height: 6px; } .pbar b { width: 30px; }
  .split { display: flex; height: 12px; border-radius: 99px; overflow: hidden; background: #e9ebf5; }
  .split i { display: block; } .legend { display: flex; gap: 16px; margin-top: 6px; font-size: 10.5px; color: #4c5372; flex-wrap: wrap; }
  .legend i { display: inline-block; width: 9px; height: 9px; border-radius: 3px; margin-right: 5px; }
  .toolbar { position: fixed; top: 10px; right: 10px; background: #1c2140; color: #fff; padding: 8px 12px; border-radius: 10px; font-size: 12px; z-index: 9; }
  .toolbar button { background: #5b3df5; color: #fff; border: 0; border-radius: 7px; padding: 6px 12px; margin-left: 8px; cursor: pointer; font: inherit; }
  @media print { .toolbar { display: none; } html { background: #fff; } .sheet { max-width: none; } }
`;

function rpDoc(title, inner) {
  const es = rpEs();
  inner = inner.replace(/ loading="lazy"| onerror="[^"]*"/g, '').replace(/src="\/img\//g, `src="${location.origin}/img/`);
  return `<!DOCTYPE html><html lang="${es ? 'es' : 'en'}"><head><meta charset="utf-8"><title>${rpEsc(title)}</title><style>${RP_CSS}</style></head><body>
  <div class="toolbar">${es ? 'Elige "Guardar como PDF" como destino' : 'Choose "Save as PDF" as destination'}<button onclick="window.print()">${es ? 'Imprimir / Guardar PDF' : 'Print / Save PDF'}</button></div>
  <table class="sheet"><thead><tr><td></td></tr></thead><tbody><tr><td>${inner}</td></tr></tbody><tfoot><tr><td></td></tr></tfoot></table></body></html>`;
}

function rpOpen(title, inner) {
  const w = window.open('', '_blank');
  if (!w) { showToast(rpEs() ? 'El navegador bloqueó la ventana. Permite ventanas emergentes para este sitio.' : 'Pop-up blocked. Allow pop-ups for this site.', 'error'); return; }
  w.document.open(); w.document.write(rpDoc(title, inner)); w.document.close();
  w.document.title = title;
  // Imprime cuando ya cargaron los pines (máx. 4 s): si no, saldrían en blanco
  const pins = Promise.all([...w.document.images].map(i => i.decode().catch(() => null)));
  Promise.all([Promise.race([pins, new Promise(r => setTimeout(r, 4000))]), new Promise(r => setTimeout(r, 400))])
    .then(() => { try { w.focus(); w.print(); } catch (e) { /* el usuario puede usar el botón */ } });
}

function rpTop() {
  return `<div class="top"><div class="logo"><i>4L</i>4Life ${rpEsc(typeof ctName === 'function' ? ctName() : 'Colombia')}</div><div>${rpEsc(rpMonthLabel())}</div></div>`;
}
function rpNote(txt) {
  return `<div class="note">${txt} ${rpEs() ? 'Generado el' : 'Generated on'} ${new Date().toLocaleDateString(rpEs() ? 'es-CO' : 'en-US', { timeZone: 'America/Bogota', dateStyle: 'long' })} · 4Life Predict.</div>`;
}
function rpTone(p) { return p >= 80 ? 'ok' : p >= 50 ? 'mid' : 'low'; }
function rpBar(p) { return `<div class="bar"><i class="${rpTone(p)}" style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`; }
function rpRankTag(r) { return `<span class="rk">${r.icon} ${rpEsc(getRankName(r.id))}</span>`; }
function rpNext(a) { return (a.targetRankId && RANKS.find(r => r.id === a.targetRankId)) || RANKS.find(r => r.level === rpRank(a.rankId).level + 1); }
function rpFactorLabel(f) { return (typeof t === 'function' ? t(f.name) : f.name) + (f.key === 'legs' && f.legRank ? ` (${getRankName(f.legRank)})` : ''); }
function rpGap(f) { return Math.max(0, (f.required || 0) - (f.current || 0)); }

// Versión corta para tablas: "<b>3</b> Inscritos Frontales"
function rpMissing(f) { return `<b>${rpNum(rpGap(f))}</b> ${rpEsc(rpFactorLabel(f).replace(/\s*\((100\+ [VP]+|Volumen Principal|Principal Volume)\)/, ''))}`; }

function rpRing(pct, label) {
  const r = 42, c = 2 * Math.PI * r;
  return `<svg width="116" height="116" viewBox="0 0 108 108" style="flex:none"><circle cx="54" cy="54" r="${r}" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="10"/>
    ${pct > 0 ? `<circle cx="54" cy="54" r="${r}" fill="none" stroke="#5eead4" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 54 54)"/>` : ''}
    <text x="54" y="57" text-anchor="middle" font-size="23" font-weight="700" fill="#fff">${pct}%</text>
    <text x="54" y="71" text-anchor="middle" font-size="8.5" fill="#fff" opacity=".85">${rpEsc(label)}</text></svg>`;
}

// Evolución del LP de 3 niveles; la línea punteada es lo que pide el rango meta
function rpTrend(timeline, goal) {
  const pts = (timeline || []).slice(-6);
  if (pts.length < 2) return '';
  const top = Math.max(1, ...pts.map(p => p.lp3 || 0));
  const showGoal = goal > 0 && goal <= top * 2.5;                 // una meta lejísimos aplastaría las barras
  const max = Math.max(top, showGoal ? goal : 0);
  const w = 660, h = 132, base = h - 18, plot = base - 20, bw = 50, gap = (w - pts.length * bw) / pts.length;
  const y = v => base - Math.max(2, (v / max) * plot);
  const bars = pts.map((p, i) => {
    const x = gap / 2 + i * (bw + gap), v = p.lp3 || 0;
    return `<rect x="${x}" y="${y(v)}" width="${bw}" height="${base - y(v)}" rx="5" fill="${p.current ? '#4a2fd6' : '#c5bdf8'}"/>
      <text x="${x + bw / 2}" y="${y(v) - 5}" font-size="10" font-weight="${p.current ? 700 : 400}" text-anchor="middle" fill="#1c2140" stroke="#fff" stroke-width="3" paint-order="stroke">${rpNum(v)}</text>
      <text x="${x + bw / 2}" y="${h - 4}" font-size="10" text-anchor="middle" fill="#69708d">${rpEsc(typeof dbMonthShort === 'function' ? dbMonthShort(p.month) : p.month)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%"><line x1="0" x2="${w}" y1="${base}" y2="${base}" stroke="#cfd4e6"/>
    ${showGoal ? `<line x1="0" x2="${w}" y1="${y(goal)}" y2="${y(goal)}" stroke="#12a375" stroke-width="1.3" stroke-dasharray="5 4"/>` : ''}${bars}</svg>
    ${showGoal ? `<div class="legend"><span><i style="background:#12a375"></i>${rpEs() ? 'Lo que pide tu meta' : 'Required by your goal'}: ${rpNum(goal)}</span></div>` : ''}`;
}

// ───────────── Reporte individual ─────────────
// Una probabilidad baja no es imposible: 0,3% se muestra como "<1%", no como "0%"
function rpP(v) { return v == null ? '–' : v < 1 ? '&lt;1%' : Math.round(v) + '%'; }

// Una tarjeta por rango: cumplimiento, probabilidad, tiempo y requisitos uno a uno
function rpLadder(a) {
  const es = rpEs();
  const steps = a.inTargetReport && typeof ladderSteps === 'function' ? ladderSteps(a, true) : [];
  if (steps.length < 2) return '';                 // con un solo rango, la primera hoja ya lo dice todo
  const cards = steps.map(s => {
    const rows = s.factors.map(f => `<tr><td>${rpEsc(rpFactorLabel(f))}</td><td class="num">${rpNum(f.current)} / ${rpNum(f.required)}</td>
      <td class="num" style="width:32mm">${f.met ? `<span class="good">${es ? 'Cumplido' : 'Met'}</span>` : `<span class="miss">${es ? 'Faltan' : 'Missing'} ${rpNum(rpGap(f))}</span>`}</td></tr>`).join('');
    return `<div class="step"><div class="sh"><div class="nm">${rpRankTag(s.rank)}<span class="tag">+${s.ahead}</span></div>
        ${rpBar(s.progress)}<b>${s.met} ${es ? 'de' : 'of'} ${s.total} · ${s.progress}%</b></div>
      <div class="facts"><div><small>${es ? 'En 1 mes' : '1 month'}</small>${rpP(s.p['1'])}</div><div><small>${es ? 'En 3 meses' : '3 months'}</small>${rpP(s.p['3'])}</div>
        <div><small>${es ? 'En 6 meses' : '6 months'}</small>${rpP(s.p['6'])}</div><div><small>${es ? 'Tiempo estimado' : 'Estimated time'}</small>${rpEsc(s.etaLabel || '–')}</div>
        <div><small>${es ? 'Dificultad' : 'Difficulty'}</small>${rpEsc(s.complexityLabel || '–')}</div></div>
      ${rows ? `<table class="t"><tbody>${rows}</tbody></table>` : ''}</div>`;
  }).join('');
  return `<div class="new-page"><h2 style="margin-top:0">${es ? 'Tu camino de rangos' : 'Your rank path'}<small>${es ? 'qué pide cada rango y qué tan cerca estás' : 'what each rank requires and how close you are'}</small></h2>
    <p style="margin:0 0 4mm; color:#4c5372">${es ? 'Cada rango exige cumplir también los anteriores: por eso la probabilidad baja a medida que se sube.' : 'Each rank also requires the previous ones, so the probability drops as you go up.'}</p>${cards}</div>`;
}

function rpAffiliateHtml(a) {
  const es = rpEs();
  const rank = rpRank(a.rankId), next = rpNext(a);
  const name = rpClean(a.name), first = rpEsc(actFirstName(name)), goal = next ? rpEsc(getRankName(next.id)) : '';
  const inT = !!a.inTargetReport, measured = inT && !!next;
  const factors = a.predictionFactors || [];
  const fc = a.forecast && a.forecast.eligible ? a.forecast : null;
  const prog = rpProgress(a), left = actDaysLeft();
  const tl = store.getAffiliateTimeline(a.id).filter(h => !h.mirrored);
  const lp3 = factors.find(f => f.key === 'lp3');
  const allMet = factors.length > 0 && factors.every(f => f.met);

  const msg = !inT ? (es ? 'Este es el resumen de tu último mes cerrado.' : 'This is the summary of your last closed month.')
    : !next ? (es ? '¡Alcanzaste el rango máximo! Gracias por liderar con el ejemplo.' : 'You reached the maximum rank!')
    : allMet && a.advancementEval && a.advancementEval.hiddenGap ? (es ? `En tus cifras ya cumples los requisitos de ${goal}, pero el reporte todavía no lo refleja. Confírmalo cuanto antes con tu matriculador.` : `Your figures meet ${goal}, but the report does not show it yet. Check with your enroller.`)
    : allMet ? (es ? `Ya cumples los requisitos de ${goal}. Mantén tu volumen activo hasta el cierre para asegurarlo.` : `You already meet the requirements for ${goal}. Keep your volume active until the close.`)
    : prog >= 80 ? (es ? `Estás a un paso de ${goal}. Un último empujón y lo logras.` : `You are one step away from ${goal}.`)
    : prog >= 50 ? (es ? `Ya recorriste más de la mitad del camino hacia ${goal}. Sigue con constancia.` : `You are more than halfway to ${goal}. Keep going.`)
    : (es ? `Cada pedido y cada persona que inscribes te acerca a ${goal}. Empieza por lo que más te falta.` : `Every order and enrollment brings you closer to ${goal}.`);

  const reqs = factors.map(f => {
    const pct = Math.round(Math.min(f.progress || 0, 1) * 100);
    return `<div class="req"><div class="row"><span>${rpEsc(rpFactorLabel(f))}</span><span><b>${rpNum(f.current)}</b> / ${rpNum(f.required)}</span></div>
      <div class="bar"><i class="${f.met ? 'ok' : pct >= 70 ? 'mid' : 'low'}" style="width:${pct}%"></i></div>
      <div class="meta">${f.met ? `<span class="good">${es ? 'Cumplido' : 'Met'}</span>` : `${es ? 'Te faltan' : 'Missing'} <span class="miss">${rpNum(rpGap(f))}</span>`}</div></div>`;
  }).join('');

  const actions = [];
  if (measured) {
    const bn = fc && fc.bottleneck;
    if (bn && bn.gap > 0 && !allMet) actions.push(es ? `Enfócate primero en <b>${rpEsc(bn.label)}</b>: te faltan ${rpNum(bn.gap)}.` : `Focus first on <b>${rpEsc(bn.label)}</b>: ${rpNum(bn.gap)} missing.`);
    factors.filter(f => !f.met && !(bn && bn.key === f.key)).slice(0, 3).forEach(f => actions.push(es ? `Completa <b>${rpEsc(rpFactorLabel(f))}</b>: te faltan ${rpNum(rpGap(f))}.` : `Complete <b>${rpEsc(rpFactorLabel(f))}</b>: ${rpNum(rpGap(f))} missing.`));
    if (allMet) actions.push(es ? 'Confirma con tu matriculador que tus piernas y tu volumen cuentan para el cierre.' : 'Confirm with your enroller that your legs and volume count.');
    actions.push(left > 0 ? (es ? `Hazlo antes del cierre: ${left === 1 ? 'queda <b>1 día</b>' : `quedan <b>${left} días</b>`}.` : `Do it before the close: <b>${left}</b> day(s) left.`)
      : (es ? '<b>Hoy es el cierre</b> del mes.' : '<b>The month closes today.</b>'));
  }

  return `${rpTop()}
    <div class="hero"><div class="txt"><h1>${es ? 'Tu avance, ' : 'Your progress, '}${first}</h1><div class="who">${rpEsc(name)} · ID ${rpEsc(a.id)}</div>
      <p class="msg">${msg}</p>
      <div class="path"><span>${rank.icon} ${rpEsc(getRankName(rank.id))}</span>${next ? `<em>→</em><span>${next.icon} ${goal}</span>` : ''}</div></div>
      ${measured ? rpRing(prog, es ? 'de tu meta' : 'of your goal') : ''}</div>
    <div class="strip"><div><small>${es ? 'VP personal' : 'Personal PV'}</small><b>${rpNum(a.vp)}</b><u>${es ? 'mínimo 100' : 'minimum 100'}</u></div>
      <div><small>${es ? 'LP de 3 niveles' : '3-level LP'}</small><b>${rpNum(a.lp3)}</b></div>
      <div><small>${es ? 'Volumen de organización' : 'Organization volume'}</small><b>${rpNum(a.ov)}</b></div>
      ${inT ? `<div><small>${es ? 'Inscritos' : 'Enrolled'}</small><b>${rpNum(a.enrolled)}</b><u>${rpNum(a.frontlineEnrolled)} ${es ? 'frontales' : 'frontline'}</u></div>` : ''}</div>
    ${!inT ? `<div class="info">${es ? 'No aparece en el Target Report del mes en curso, así que no hay cifras de este mes para medir los requisitos. Se muestra el último mes cerrado.' : 'Not in the current Target Report: showing the last closed month.'}</div>` : ''}
    ${measured ? `<div class="cols"><div><h2>${es ? `Lo que pide ${goal}` : `What ${goal} requires`}</h2>${reqs}</div>
      <div><h2>${es ? 'Tu plan' : 'Your plan'}</h2><ol class="plan">${actions.map(x => `<li>${x}</li>`).join('')}</ol>
        ${fc ? `<h2>${es ? 'Probabilidad de lograrlo' : 'Likelihood'}</h2>${[['1', es ? '1 mes' : '1 month'], ['3', es ? '3 meses' : '3 months'], ['6', es ? '6 meses' : '6 months']]
          .map(([k, l]) => `<div class="prob"><span>${l}</span><div class="bar"><i style="width:${Math.max(1.5, fc.probability[k] || 0)}%; background:#4a2fd6"></i></div><b>${rpP(fc.probability[k])}</b></div>`).join('')}
          <div style="color:#4c5372">${es ? 'A tu ritmo' : 'At your pace'}: <b>${rpEsc(fc.etaLabel || '—')}</b></div>
          ${(fc.probability['3'] || 0) < 5 && !allMet ? `<div style="color:#4c5372; margin-top:4px">${es ? 'Se calcula con tu ritmo de los últimos meses. Sube cuando avanzas en tu plan.' : 'Based on your recent pace. It rises as you progress on your plan.'}</div>` : ''}` : ''}</div></div>` : ''}
    <div class="keep">${tl.length > 1 ? `<h2>${es ? 'Tu evolución' : 'Your trend'}<small>${es ? 'LP de 3 niveles por mes' : '3-level LP per month'}</small></h2>${rpTrend(tl, lp3 ? lp3.required : 0)}` : ''}
    ${rpNote(es ? 'Cifras del Target Report del mes en curso y de los meses cerrados. Las probabilidades son estimaciones, no garantías.' : 'Figures from the current Target Report and closed months. Probabilities are estimates, not guarantees.')}</div>
    ${rpLadder(a)}`;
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

// Detalle por rango de cada afiliado de la red (solo quien tiene más de un rango a la vista: el primero ya está en la tabla).
function rpLeaderDetail(members) {
  const es = rpEs();
  const blocks = members.map(a => {
    const steps = a.inTargetReport && typeof ladderSteps === 'function' ? ladderSteps(a, true) : [];
    if (steps.length < 2) return '';
    const rows = steps.map(s => `<tr><td style="width:40mm">${rpRankTag(s.rank)} <span class="tag">+${s.ahead}</span></td><td style="width:21mm">${s.met} ${es ? 'de' : 'of'} ${s.total} · ${s.progress}%</td>
      <td class="num" style="width:12mm">${rpP(s.p['1'])}</td><td class="num" style="width:12mm">${rpP(s.p['3'])}</td><td class="num" style="width:12mm; padding-right:14px">${rpP(s.p['6'])}</td>
      <td>${s.factors.filter(f => !f.met).slice(0, 3).map(rpMissing).join(' · ') || `<span class="good">${es ? 'Todo cumplido' : 'All met'}</span>`}</td></tr>`).join('');
    return `<div class="step"><b style="font-size:12.5px">${rpEsc(rpClean(a.name))}</b> <small style="color:#69708d">ID ${rpEsc(a.id)} · ${rpEsc(getRankName(a.rankId))}</small>
      <table class="t"><thead><tr><th>${es ? 'Rango' : 'Rank'}</th><th>${es ? 'Requisitos' : 'Requirements'}</th><th class="num">${es ? '1 mes' : '1 mo'}</th><th class="num">${es ? '3 meses' : '3 mo'}</th><th class="num" style="padding-right:14px">${es ? '6 meses' : '6 mo'}</th><th>${es ? 'Lo que falta' : 'Missing'}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }).join('');
  return blocks ? `<h2>${es ? 'Quiénes pueden subir más de un rango' : 'Who can climb more than one rank'}<small>${es ? 'requisitos y probabilidad de cada rango' : 'requirements and probability per rank'}</small></h2>${blocks}` : '';
}

function rpLeaderHtml(leader, members, o, all) {
  const es = rpEs();
  const lr = rpRank(leader.rank), name = rpClean(leader.name), first = rpEsc(actFirstName(name)), n = members.length;
  const inGroup = (lo, hi) => members.filter(a => rpProgress(a) >= lo && rpProgress(a) < hi).length;
  const groups = [[es ? 'Casi listos (80% o más)' : 'Almost there (80%+)', inGroup(80, 101), '#12a375'], [es ? 'En camino (50 a 79%)' : 'On the way (50–79%)', inGroup(50, 80), '#f0a020'],
    [es ? 'Empezando (menos de 50%)' : 'Starting (under 50%)', inGroup(0, 50), '#7a63f7']].filter(g => g[1]);
  const active = all.filter(a => a.active).length, left = actDaysLeft();
  const rows = members.map(a => {
    const next = rpNext(a), p = rpProgress(a), fc = a.forecast && a.forecast.eligible ? a.forecast : null;
    const miss = (a.predictionFactors || []).filter(f => !f.met).slice(0, 3).map(rpMissing).join('<br>');
    return `<tr><td><b>${rpEsc(rpClean(a.name))}</b><br><small>ID ${rpEsc(a.id)}</small></td>
      <td><small>${rpEsc(getRankName(a.rankId))}</small><br>${next ? `→ ${rpRankTag(next)}` : '—'}</td>
      <td><div class="pbar">${rpBar(p)}<b>${p}%</b></div></td><td class="num" style="padding-right:16px">${fc ? rpP(fc.probability['3']) : '–'}</td>
      <td>${!a.inTargetReport ? `<small>${es ? 'Sin datos del mes' : 'No current data'}</small>` : miss || `<span class="good">${es ? 'Todo cumplido' : 'All met'}</span>`}</td></tr>`;
  }).join('');
  const crit = [`${es ? 'avance desde' : 'progress from'} ${o.minPct}%`, o.onlyTarget ? (es ? 'con datos del mes' : 'with current data') : '', o.onlyActive ? (es ? 'solo activos' : 'active only') : '',
    o.rank && o.rank !== 'all' ? `${es ? 'rango' : 'rank'} ${getRankName(o.rank)}` : ''].filter(Boolean).join(', ');
  const people = es ? (n === 1 ? 'Hay <b>1 persona</b>' : `Hay <b>${n} personas</b>`) : `<b>${n}</b> people`;

  return `${rpTop()}
    <div class="hero"><div class="txt"><h1>${es ? `Tu red, ${first}` : `Your team, ${first}`}</h1><div class="who">${rpEsc(name)} · ID ${rpEsc(leader.id)}</div>
      <p class="msg">${n ? `${people} ${es ? 'de tu red en camino a su siguiente rango. Una llamada tuya esta semana puede ser lo que les falta.' : 'in your team are on the way to their next rank. A call from you this week can make the difference.'}`
        : (es ? 'Este mes acompaña a quienes más lo necesitan.' : 'Support those who need it most this month.')}</p>
      <div class="path"><span>${lr.icon} ${rpEsc(getRankName(leader.rank))}</span></div></div>
      ${all.length ? rpRing(Math.round(active / all.length * 100), es ? 'activos' : 'active') : ''}</div>
    <div class="strip"><div><small>${es ? 'Afiliados en tu red' : 'Network'}</small><b>${rpNum(all.length)}</b></div>
      <div><small>${es ? 'Activos' : 'Active'}</small><b>${rpNum(active)}</b><u>VP ≥ 100</u></div>
      <div><small>${es ? 'En este reporte' : 'In this report'}</small><b>${rpNum(n)}</b></div>
      <div><small>${es ? 'Cierre del mes' : 'Month close'}</small><b class="sm">${left > 0 ? (es ? `${left === 1 ? 'Queda 1 día' : `Quedan ${left} días`}` : `${left} days left`) : (es ? 'Es hoy' : 'Today')}</b></div></div>
    ${n ? `<div class="keep"><h2>${es ? 'Cómo va tu equipo' : 'How your team is doing'}</h2><div class="split">${groups.map(g => `<i style="width:${g[1] / n * 100}%; background:${g[2]}"></i>`).join('')}</div>
        <div class="legend">${groups.map(g => `<span><i style="background:${g[2]}"></i>${g[0]}: <b>${g[1]}</b></span>`).join('')}</div></div>
      <h2>${es ? 'A quién llamar y qué le falta' : 'Who to call and what they need'}<small>${es ? 'de mayor a menor avance' : 'highest progress first'}</small></h2>
      <table class="t"><thead><tr><th style="width:25%">${es ? 'Afiliado' : 'Affiliate'}</th><th style="width:22%">${es ? 'Rango y meta' : 'Rank and goal'}</th><th style="width:19%">${es ? 'Avance' : 'Progress'}</th><th class="num" style="width:12%; padding-right:16px">${es ? 'Prob. 3 meses' : '3-mo prob.'}</th><th>${es ? 'Lo que falta' : 'Missing'}</th></tr></thead><tbody>${rows}</tbody></table>`
      : `<div class="info">${es ? 'Ningún afiliado cumple los criterios elegidos. Baja el porcentaje de avance al generar el reporte.' : 'No one matches the criteria. Lower the progress filter.'}</div>`}
    <div class="keep">${n ? `<h2>${es ? 'Cómo ayudarles' : 'How to help'}</h2><ol class="plan">
      <li>${es ? 'Empieza por los de mayor avance: son los que más rápido lo logran.' : 'Start with the highest progress.'}</li>
      <li>${es ? 'Pregunta por lo que les falta y acuerden un paso concreto con fecha.' : 'Ask what is missing and agree on one step with a date.'}</li>
      <li>${es ? 'Haz seguimiento antes del cierre del mes.' : 'Follow up before the month closes.'}</li></ol>` : ''}
    ${rpNote(`${es ? 'Incluye' : 'Includes'}: ${rpEsc(crit)}. ${es ? 'Cifras del Target Report del mes en curso. Las probabilidades son estimaciones, no garantías.' : 'Current Target Report. Probabilities are estimates, not guarantees.'}`)}</div>
    ${rpLeaderDetail(members)}`;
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
    <div style="color:var(--text-muted); font-size:0.85rem;">${rpEsc(rpClean(a.name))} · ${rpEsc(getRankName(a.rankId))}${a.inTargetReport ? `<br>${rpEs() ? 'Avance en requisitos' : 'Requirements progress'}: <b>${rpProgress(a)}%</b>${a.forecast && a.forecast.eligible ? ` · ${rpEs() ? 'Probabilidad a 3 meses' : '3-month probability'}: <b>${rpP(a.forecast.probability['3'])}</b>` : ''}` : ''}</div>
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
