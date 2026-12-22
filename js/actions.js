/* ============================================
   4Life Predict — Acciones diarias
   · Panel "Qué hacer hoy" (priorización)
   · WhatsApp (mensajes listos + enlaces wa.me, sin automatizar envíos)
   · Exportación a Excel (.xlsx con SheetJS; CSV como respaldo)
   · Precisión real del modelo (snapshots mensuales)
   ============================================ */

AppState.todayFilter = AppState.todayFilter || 'all';

// ───────────── Utilidades ─────────────
function actEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function actDaysLeft(now = bogNow()) {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return last - now.getDate();
}

function actMonthKey() {
  return (store.activeMonth || bogToday().slice(0, 7));
}

function normalizePhoneCO(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.length === 12 && d.startsWith('57')) return d;
  if (d.length === 10 && d.startsWith('3')) return '57' + d;
  if (d.length >= 11 && d.length <= 15) return d; // otro país
  return null;
}

function actFirstName(name) {
  const p = String(name || 'afiliado').trim().split(/\s+/)[0] || 'afiliado';
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
}

function actCopy(text, okMsg) {
  const done = () => showToast(okMsg || 'Copiado', 'success');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => showToast('No se pudo copiar', 'error'));
  } else {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { showToast('No se pudo copiar', 'error'); }
    ta.remove();
  }
}

// VP actual vs. mes anterior. Quien no está en el Target Report tiene como "actual" history[0].
function vpPair(a) {
  const h = a.history || [];
  if (a.inTargetReport) return { cur: a.vp || 0, prev: h[0] ? (h[0].vp || 0) : 0 };
  // Fuera del Target no se conoce el VP del mes en curso: cur = null, prev = último mes cerrado
  return { cur: null, prev: h[0] ? (h[0].vp || 0) : (a.vp || 0) };
}

// ───────────── Mensajes de WhatsApp ─────────────
function buildWhatsAppText(a, type) {
  const name = actFirstName(a.name);
  const ae = a.advancementEval || {};
  const fc = (a.forecast && a.forecast.eligible) ? a.forecast : null;
  const target = a.targetRank || ae.targetRank || 'el siguiente rango';
  const left = actDaysLeft();
  const when = left <= 0 ? 'hoy es el cierre' : `faltan ${left} día${left === 1 ? '' : 's'} para el cierre`;
  const bn = fc && fc.bottleneck ? fc.bottleneck : null;
  const bnTxt = bn ? `${bn.label.toLowerCase()} (faltan ${Math.round(bn.gap).toLocaleString('es-CO')})` : '';

  if (type === 'early_retention') {
    const st = (a.churn && a.churn.streak) ? a.churn.streak : 3;
    const avg = (a.churn && a.churn.avgVP3) ? Math.round(a.churn.avgVP3) : 100;
    return `Hola ${name} 👋 Llevas ${st} meses seguidos calificando (promedio ${avg} VP) y este mes aún apareces en 0 VP. ${when}. ¿Te ayudo a programar tu pedido de 100 VP para no perder tu racha ni rango?`;
  }
  if (type === 'retention') {
    const { cur, prev } = vpPair(a);
    if (cur == null) return `Hola ${name} 👋 El mes pasado cerraste en ${Math.round(prev)} VP y ${when}. Para mantener tu calificación este mes necesitas 100 VP. ¿Te ayudo con tu pedido?`;
    return `Hola ${name} 👋 Vi que este mes llevas ${Math.round(cur)} VP (el mes pasado cerraste en ${Math.round(prev)}) y ${when}. Para mantener tu calificación necesitas 100 VP. ¿Te ayudo con tu pedido?`;
  }
  if (type === 'churn') {
    return `Hola ${name} 👋 ¿Cómo vas con tu pedido de este mes? Para mantener tu calificación necesitas llegar a 100 VP y ${when}. ¿Te ayudo a armarlo?`;
  }
  // cierre / avance
  const eta = fc ? fc.etaLabel.toLowerCase() : '';
  return `Hola ${name} 👋 Vas muy bien camino a ${target}. ${bnTxt ? `Lo que más pesa ahora: ${bnTxt}. ` : ''}${eta ? `A tu ritmo: ${eta}. ` : ''}${when[0].toUpperCase() + when.slice(1)}. ¿Coordinamos cómo cerrarlo?`;
}

function waLinkFor(a, type) {
  const phone = normalizePhoneCO(a.phone);
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(buildWhatsAppText(a, type))}`;
}

// ───────────── Priorización "Qué hacer hoy" ─────────────
// Afiliado que vale la pena cuidar: ha sido Constructor o más, tiene equipo o volumen de organización
function actIsValuable(a) {
  const hr = RANKS.find(r => r.id === a.highestRank) || RANKS[0];
  return (hr.level || 0) >= 2 || (a.enrolled || 0) >= 3 || (a.ov || 0) >= 1000;
}

function computeTodayTasks() {
  const daysLeft = actDaysLeft();
  const urgency = daysLeft <= 3 ? 25 : daysLeft <= 7 ? 15 : 0;
  const tasks = [];

  for (const a of store.affiliates) {
    if (a.rankId === 'preferred_customer') continue;
    const fc = (a.forecast && a.forecast.eligible) ? a.forecast : null;
    const ae = a.advancementEval || {};
    const cands = [];

    // 1. Cierre de rango
    if (fc && ae.status !== 'below_highrank') {
      const p1 = fc.probability['1'] || 0, p3 = fc.probability['3'] || 0, p0 = fc.probability['0'] || 0;
      if (ae.isReady || p0 >= 90) {
        const jump = (a.ranksAhead || 1) >= 2 ? ` (+${a.ranksAhead} rangos)` : '';
        cands.push({ type: 'close', score: 100 + urgency, title: `Asegurar ${a.targetRank}${jump}`, reason: 'Ya cumple todos los requisitos: confirmar que mantenga VP y volumen hasta el cierre.', action: 'Confirmar y felicitar' });
      } else if (p1 >= 20 || p3 >= 45) {
        const bn = fc.bottleneck;
        const jump = (a.ranksAhead || 1) >= 2 ? ` (+${a.ranksAhead} rangos)` : '';
        cands.push({ type: 'close', score: 40 + p1 * 0.9 + p3 * 0.3 + urgency, title: `Empujar a ${a.targetRank}${jump}`,
          reason: bn ? `Cuello de botella: ${bn.label} (faltan ${Math.round(bn.gap).toLocaleString('es-CO')}). ${fc.etaLabel}.` : fc.etaLabel,
          action: 'Llamar para cerrar el requisito clave' });
      }
    }

    // 2. Retención (cayó el VP)
    // 2. Retención temprana (racha activa >= 3 meses con 0 VP en el mes actual) y retención de VP
    const ch = a.churn;
    const { cur: curVp, prev: prevVp } = vpPair(a);
    if (a.inTargetReport && (a.vp || 0) === 0 && ch && ch.streak >= 3) {
      const streakBonus = ch.streak >= 6 ? 12 : 0;
      const avgTxt = ch.avgVP3 ? `${Math.round(ch.avgVP3)} VP prom.` : '';
      cands.push({
        type: 'early_retention',
        score: 52 + streakBonus + Math.min(22, ch.streak * 2.5) + Math.min(24, (ch.avgVP3 || 0) / 20) + urgency,
        title: `Retención temprana · 0 VP (racha ${ch.streak}m)`,
        reason: `Lleva ${ch.streak} meses seguidos activo (${avgTxt}) y sigue en 0 VP en el reporte actual.`,
        action: 'Activar pedido temprano (proteger racha)'
      });
    } else if (curVp != null && prevVp >= 100 && curVp < 80) {
      cands.push({ type: 'retention', score: 45 + Math.min(30, (prevVp - curVp) / 4) + urgency, title: 'Recuperar VP',
        reason: `Bajó de ${Math.round(prevVp)} a ${Math.round(curVp)} VP respecto al mes pasado.`, action: 'Contactar antes del cierre' });
    }

    // 3. Riesgo de caída: activo el mes pasado y con alta probabilidad de no llegar a 100 VP este mes
    if (ch && !ch.secured && ch.risk >= 40 && actIsValuable(a)) {
      const hr = RANKS.find(r => r.id === a.highestRank) || RANKS[0];
      cands.push({ type: 'churn', score: 28 + ch.risk * 0.35 + Math.min(18, ch.avgVP3 / 25) + Math.min(14, (hr.level || 0) * 1.4) + urgency * 0.6,
        title: 'Riesgo de no calificar este mes',
        reason: `${Math.round(ch.risk)}% de probabilidad de quedar bajo 100 VP (el mes pasado llevó ${ch.lastVP} VP; promedio de 3 meses: ${ch.avgVP3}; racha activa: ${ch.streak} mes${ch.streak === 1 ? '' : 'es'}).`,
        action: 'Recordarle su pedido antes del cierre' });
    }

    if (cands.length) {
      cands.sort((x, y) => y.score - x.score);
      tasks.push({ aff: a, ...cands[0], extra: cands.length - 1 });
    }
  }
  tasks.sort((x, y) => y.score - x.score);
  return tasks;
}

function todayDoneKey(t) { return `${actMonthKey()}:${t.aff.id}:${t.type}`; }

function todayLoadDone() {
  try { return new Set(JSON.parse(localStorage.getItem('4life_today_done') || '[]')); } catch (e) { return new Set(); }
}
function todaySaveDone(set) {
  try { localStorage.setItem('4life_today_done', JSON.stringify([...set].slice(-2000))); } catch (e) { /* sin almacenamiento */ }
}
// ───────────── Seguimiento compartido (/api/followups): lo que marca una persona lo ve todo el equipo ─────────────
var FU_STATUS = {
  contacted: { label: 'Contactado', color: 'var(--primary)', done: true },
  committed: { label: 'Se comprometió', color: 'var(--success)', done: true },
  no_answer: { label: 'No respondió', color: 'var(--amber)', done: false },
  declined: { label: 'No le interesa', color: 'var(--danger)', done: true },
};
var FU = { scope: null, at: 0, items: {} };

function fuScope() { return `${typeof CT !== 'undefined' ? CT.code : ''}:${actMonthKey()}`; }
function fuShared() { return Boolean(store.isServerDataset); }           // el demo no se comparte
function fuGet(id, type) {
  const r = FU.scope === fuScope() ? FU.items[`${id}:${type}`] : null;
  return r && FU_STATUS[r.status] ? r : null;
}
function fuWho(by) { return !by || by === 'local' ? 'equipo local' : String(by).split('@')[0]; }
function fuWhen(at) { return bogFormat(at, 'es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
function fuHistory(r) {
  return (r.log || []).map(l => `${fuWhen(l.at)} · ${fuWho(l.by)}: ${(FU_STATUS[l.status] || { label: 'Marca quitada' }).label}${l.note ? ` — ${l.note}` : ''}`).join('\n');
}
// Vuelve a pintar la página sin perder el lugar donde iba el usuario
function todayRefresh() {
  if (AppState.currentPage !== 'today') return;
  const c = document.getElementById('contentArea'), y = c.scrollTop, w = window.scrollY;
  navigateTo('today');
  c.scrollTop = y;
  window.scrollTo(0, w);
}
async function fuLoad() {
  const scope = fuScope();
  if (!fuShared() || (FU.scope === scope && Date.now() - FU.at < 15000)) return;
  if (FU.scope !== scope) FU.items = {};
  FU.scope = scope; FU.at = Date.now();
  try {
    const r = await fetch(`/api/followups?month=${actMonthKey()}`, { cache: 'no-store', credentials: 'same-origin' });
    if (!r.ok) throw new Error(r.status);
    const items = (await r.json()).items || {};
    if (FU.scope !== scope || JSON.stringify(items) === JSON.stringify(FU.items)) return;
    FU.items = items;
    todayRefresh();
  } catch (e) { console.warn('No se pudo leer el seguimiento del equipo:', e); }
}
async function fuSave(id, type, status, note) {
  const scope = fuScope();
  try {
    const r = await fetch('/api/followups', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ month: actMonthKey(), id: String(id), type, status, note: note || '' }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.message || 'No se pudo guardar');
    if (FU.scope === scope) FU.items[d.key] = d.item;
    const s = todayLoadDone();                             // marca antigua, solo de este navegador: ya la reemplaza la compartida
    if (s.delete(`${actMonthKey()}:${id}:${type}`)) todaySaveDone(s);
  } catch (e) {
    showToast(`No se guardó el seguimiento: ${e instanceof TypeError ? 'sin conexión con el servidor' : e.message}`, 'error');
  }
  todayRefresh();
}
function fuPick(el) {
  const { id, type } = el.dataset, cur = fuGet(id, type);
  fuSave(id, type, el.value || 'pending', el.value && cur ? cur.note : '');
}
function fuNote(el) {
  const { id, type } = el.dataset, cur = fuGet(id, type);
  const note = prompt('Nota para el equipo (qué dijo, cuándo volver a llamar…):', cur ? cur.note : '');
  if (note !== null) fuSave(id, type, cur ? cur.status : 'contacted', note);
}
function todayIsDone(t, legacy) {
  const r = fuGet(t.aff.id, t.type);
  return r ? FU_STATUS[r.status].done : legacy.has(todayDoneKey(t));
}
function fuCell(id, type, legacyDone) {
  const r = fuGet(id, type), data = `data-id="${actEsc(id)}" data-type="${type}"`;
  return `<div style="display:flex; gap:4px; align-items:center;">
      <select class="fu-select" ${data} onchange="fuPick(this)" aria-label="Resultado del contacto" style="${r ? `color:${FU_STATUS[r.status].color}; font-weight:700;` : ''}">
        <option value="">${!r && legacyDone ? 'Hecho (solo en este equipo)' : 'Sin contactar'}</option>
        ${Object.keys(FU_STATUS).map(k => `<option value="${k}" ${r && r.status === k ? 'selected' : ''}>${FU_STATUS[k].label}</option>`).join('')}
      </select>
      <button class="btn btn-xs btn-ghost" ${data} onclick="fuNote(this)" title="${r && r.note ? 'Editar nota' : 'Agregar nota'}">📝</button>
    </div>
    ${r ? `<div title="${actEsc(fuHistory(r))}" style="font-size:0.7rem; color:var(--text-muted); margin-top:3px; white-space:normal; max-width:230px;">${actEsc(fuWho(r.by))} · ${actEsc(fuWhen(r.at))}${r.note ? `<div style="color:var(--text-secondary);">“${actEsc(r.note)}”</div>` : ''}</div>` : ''}`;
}
// Todo lo registrado en el mes, aunque la persona ya no necesite atención (p. ej. porque ya hizo su pedido)
function fuTable(typeMeta) {
  const byId = new Map(store.affiliates.map(a => [String(a.id), a]));
  const recs = Object.entries(FU.items).filter(([, r]) => FU_STATUS[r.status]).sort((x, y) => (y[1].at || '').localeCompare(x[1].at || ''));
  const rows = recs.slice(0, 300).map(([key, r]) => {
    const [id, type] = key.split(':'), a = byId.get(id);
    return `<tr><td><div class="user-name">${actEsc(a ? a.name : 'Fuera de los reportes actuales')}</div><div class="user-id">ID ${actEsc(id)}</div></td>
      <td>${typeMeta[type] ? typeMeta[type].label : actEsc(type)}</td><td>${a && a.inTargetReport ? `${Math.round(a.vp || 0)} VP` : '—'}</td>
      <td>${fuCell(id, type, false)}</td></tr>`;
  }).join('');
  return `<table class="data-table" style="min-width:680px;"><thead><tr><th>Afiliado</th><th>Motivo</th><th>VP del mes</th><th>Seguimiento</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4" style="text-align:center; padding:32px; color:var(--text-muted);">Aún no hay contactos registrados este mes</td></tr>'}</tbody></table>`;
}

function todayToggleDone(key) {
  const s = todayLoadDone();
  if (s.has(key)) s.delete(key); else s.add(key);
  todaySaveDone(s);
  navigateTo('today');
}
function todaySetFilter(f) { AppState.todayFilter = f; navigateTo('today'); }

function todayCopyMsg(id, type) {
  const a = store.affiliates.find(x => String(x.id) === String(id));
  if (a) actCopy(buildWhatsAppText(a, type), 'Mensaje copiado');
}

function todayCopyAll() {
  const done = todayLoadDone();
  const list = computeTodayTasks().filter(t => !todayIsDone(t, done)).slice(0, 40);
  const txt = list.map(t => `${t.aff.name} (${t.aff.phone || 'sin teléfono'})\n${buildWhatsAppText(t.aff, t.type)}`).join('\n\n---\n\n');
  actCopy(txt, `${list.length} mensajes copiados`);
}

function renderTodayPage() {
  if (!store.affiliates.length) {
    return `<div class="page-header"><div><h1 class="page-title-icon">${uiIcon('today', 24)} Qué hacer hoy</h1></div></div>
      <div class="empty-state"><div class="empty-icon">${uiIcon('today', 38)}</div><h3>${t('noData')}</h3><p>${t('noDataDesc')}</p>
      <button class="btn btn-primary" onclick="navigateTo('import')">${uiIcon('import', 16)} ${t('importData')}</button></div>`;
  }
  fuLoad();
  const done = todayLoadDone();
  const all = computeTodayTasks();
  const isDone = new Map(all.map(t => [t, todayIsDone(t, done)]));
  const counts = { close: 0, early_retention: 0, retention: 0, churn: 0 };
  all.forEach(t => { counts[t.type]++; });
  const f = AppState.todayFilter;
  const list = all.filter(t => f === 'all' || t.type === f).sort((x, y) => isDone.get(x) - isDone.get(y)).slice(0, 60);
  const daysLeft = actDaysLeft();
  const pending = all.filter(t => !isDone.get(t)).length;
  const nContacts = FU.scope === fuScope() ? Object.values(FU.items).filter(r => FU_STATUS[r.status]).length : 0;
  const typeMeta = {
    close: { icon: uiIcon('trendUp', 13), label: 'Cierre de rango', color: 'var(--success)' },
    early_retention: { icon: uiIcon('clock', 13), label: '0 VP con racha', color: 'var(--amber)' },
    retention: { icon: uiIcon('shield', 13), label: 'Retención', color: 'var(--amber)' },
    churn: { icon: uiIcon('alert', 13), label: 'Riesgo de caída', color: 'var(--danger)' },
  };

  const rows = list.map((tk, i) => {
    const a = tk.aff, m = typeMeta[tk.type], key = todayDoneKey(tk), tkDone = isDone.get(tk);
    const wa = waLinkFor(a, tk.type);
    return `<tr style="${tkDone ? 'opacity:.45;' : ''}">
      <td style="font-weight:700; color:var(--text-muted);">${i + 1}</td>
      <td style="min-width:190px;">
        <div class="user-name">${actEsc(a.name)}</div>
        <div class="user-id">ID ${actEsc(a.id)} ${a.department ? '· ' + actEsc(a.department) : ''} ${a.enrollerName ? '· Matric.: ' + actEsc(a.enrollerName) : ''}</div>
      </td>
      <td><span class="badge" style="background:${m.color}22; color:${m.color}; font-weight:700;">${m.icon} ${m.label}</span>
        ${tk.extra ? `<div style="font-size:0.68rem; color:var(--text-muted); margin-top:3px;">+${tk.extra} alerta${tk.extra > 1 ? 's' : ''} más</div>` : ''}</td>
      <td style="max-width:340px;"><div style="font-weight:700; font-size:0.84rem;">${actEsc(tk.title)}</div>
        <div style="font-size:0.76rem; color:var(--text-muted); margin-top:2px;">${actEsc(tk.reason)}</div>
        <div style="font-size:0.76rem; margin-top:3px; color:var(--text-secondary);">${actEsc(tk.action)}</div></td>
      <td style="white-space:nowrap;">
        ${wa ? `<a class="btn btn-xs btn-primary" href="${wa}" target="_blank" rel="noopener noreferrer">${uiIcon('message', 13)} WhatsApp</a>`
             : `<button class="btn btn-xs btn-secondary" disabled title="Sin teléfono en los reportes">${uiIcon('message', 13)} Sin tel.</button>`}
        <button class="btn btn-xs btn-ghost" onclick="todayCopyMsg('${actEsc(a.id)}','${tk.type}')" title="Copiar mensaje">${uiIcon('copy', 14)}</button>
        <button class="btn btn-xs btn-ghost" onclick="navigateTo('affiliate-detail','${actEsc(a.id)}')" title="Ver perfil">${uiIcon('user', 14)}</button>
      </td>
      <td>${fuShared() ? fuCell(a.id, tk.type, tkDone)
        : `<button class="btn btn-xs ${tkDone ? 'btn-secondary' : 'btn-ghost'}" onclick="todayToggleDone('${actEsc(key)}')" title="Marcar como hecho">${uiIcon(tkDone ? 'undo' : 'check', 14)}</button>`}</td></tr>`;
  }).join('');

  const chip = (k, label, n) => `<button class="btn btn-xs ${f === k ? 'btn-primary' : 'btn-secondary'}" onclick="todaySetFilter('${k}')">${label} (${n})</button>`;
  const dataMonth = actMonthKey();
  const nowKey = bogToday().slice(0, 7);
  const stale = dataMonth < nowKey
    ? `<div class="card" style="padding:12px 18px; margin-bottom:14px; border-left:4px solid var(--amber); font-size:0.84rem;">⚠️ Estos datos son de <strong>${dataMonth}</strong> y ya estamos en ${nowKey}. Importa los reportes del mes actual para que las prioridades y los días al cierre sean correctos.</div>` : '';
  return `
    ${stale}
    <div class="page-header">
      <div>
        <h1 class="page-title-icon">${uiIcon('today', 24)} Qué hacer hoy</h1>
        <p>Lista priorizada de contactos según probabilidad real, días al cierre (<strong>${daysLeft}</strong>) y cuello de botella. ${pending} pendientes.</p>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" onclick="todayCopyAll()">📋 Copiar mensajes</button>
        <button class="btn btn-secondary btn-sm" onclick="exportTodayXlsx()">📊 Excel</button>
      </div>
    </div>
    <div class="card" style="padding:14px 20px; margin-bottom:16px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
      ${chip('all', 'Todas', all.length)} ${chip('close', '🚀 Cierre de rango', counts.close)} ${chip('early_retention', '⏱️ 0 VP con racha', counts.early_retention)} ${chip('retention', '🛡️ Retención', counts.retention)} ${chip('churn', '⚠️ Riesgo de caída', counts.churn)} ${fuShared() ? chip('contacts', '📞 Contactos del equipo', nContacts) : ''}
      <span style="font-size:0.75rem; color:var(--text-muted); margin-left:auto;">Los teléfonos solo vienen en el Target Report; para el resto copia el mensaje y envíalo por el medio que uses.</span>
    </div>
    <div class="card" style="padding:0;">
      <div class="table-scroll">${f === 'contacts' && fuShared() ? fuTable(typeMeta) : `<table class="data-table">
        <thead><tr><th>#</th><th>Afiliado</th><th>Tipo</th><th>Motivo y acción</th><th>Contactar</th><th>Seguimiento</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="6" style="text-align:center; padding:32px; color:var(--text-muted);">Nada urgente por ahora 🎉</td></tr>`}</tbody>
      </table>`}</div>
    </div>`;
}

// ───────────── Exportación a Excel ─────────────
function downloadRows(rows, sheetName, baseName) {
  if (!rows.length) { showToast('No hay datos para exportar', 'info'); return; }
  const stamp = bogToday();
  if (window.XLSX && XLSX.utils) {
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = Object.keys(rows[0]).map(k => ({ wch: Math.min(40, Math.max(10, k.length + 2)) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    XLSX.writeFile(wb, `${baseName}_${stamp}.xlsx`);
    showToast(`${rows.length} filas exportadas a Excel`, 'success');
    return;
  }
  // Respaldo sin conexión (la librería viene de CDN): CSV con BOM, abre bien en Excel
  const cols = Object.keys(rows[0]);
  const q = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const csv = '﻿' + cols.map(q).join(';') + '\n' + rows.map(r => cols.map(c => q(r[c])).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${baseName}_${stamp}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  showToast(`${rows.length} filas exportadas (CSV; sin conexión no hay .xlsx)`, 'info');
}

function affiliateExportRow(a) {
  const fc = (a.forecast && a.forecast.eligible) ? a.forecast : null;
  const ae = a.advancementEval || {};
  return {
    'ID': a.id, 'Nombre': a.name, 'Departamento': a.department || '', 'Teléfono': a.phone || '',
    'Matriculador': a.enrollerName || '', 'ID Matriculador': a.enrollerId || '',
    'Rango actual (HighRank)': (RANKS.find(r => r.id === a.rankId) || {}).name ? RANKS.find(r => r.id === a.rankId).name.es : a.rankId, 'Califica hoy como': ae.currentRank || '', 'Meta': a.targetRank || '', 'Salto de rangos': a.ranksAhead || 1,
    'Metas multi-rango': (a.multiRankTargets || []).map(m => `${m.rankName} (${Math.round(m.progress)}%)`).join(' | '),
    'Estado': a.status || '',
    'Prob. 1 mes %': fc ? fc.probability['1'] : '', 'Prob. 3 meses %': fc ? fc.probability['3'] : '', 'Prob. 6 meses %': fc ? fc.probability['6'] : '', 'Riesgo de caída %': (a.churn && !a.churn.secured) ? a.churn.risk : '',
    'ETA': fc ? fc.etaLabel : '', 'Complejidad (1-5)': fc ? fc.complexity : '',
    'Cuello de botella': fc && fc.bottleneck ? fc.bottleneck.label : '',
    'Requisitos cumplidos %': Math.round(ae.progress || 0),
    'Faltantes': (ae.missingRequirements || []).join(' | '),
    'VP': a.vp, 'LP 3N': a.lp3, 'OV': a.ov, 'Inscritos': a.enrolled, 'Piernas': a.qualifiedLegs,
    'Confianza': fc ? fc.confidence : '',
  };
}

function exportTodayXlsx() {
  const rows = computeTodayTasks().map((tk, i) => {
    const r = fuGet(tk.aff.id, tk.type);
    return {
      'Prioridad': i + 1, 'Tipo': tk.type, 'Motivo': tk.reason, 'Acción': tk.action,
      'Seguimiento': r ? FU_STATUS[r.status].label : '', 'Nota': r ? r.note : '', 'Contactó': r ? `${fuWho(r.by)} · ${fuWhen(r.at)}` : '',
      'Mensaje WhatsApp': buildWhatsAppText(tk.aff, tk.type), ...affiliateExportRow(tk.aff),
    };
  });
  downloadRows(rows, 'Que hacer hoy', '4life_que_hacer_hoy');
}

function exportPredictionsXlsx() {
  const list = AppState._predExportList || [];
  downloadRows(list.map(affiliateExportRow), 'Predicciones', '4life_predicciones');
}

// ───────────── Precisión real (snapshots) ─────────────
function exportAccuracyLogCsv() {
  const la = store.forecastModel && store.forecastModel.liveAccuracy;
  const log = (la && (la.historyLog || la.byMonth)) || [];
  if (!log.length) return;
  const esc = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const headers = ['Cierre Evaluado', 'Snapshot Origen', 'Meses Despues', 'Comparados', 'Avanzaron Real',
    'Pred >=50%', 'Aciertos >=50%', 'Tasa Acierto %', 'Sorpresas (<20%)', 'AUC', 'Brier', 'Top Aciertos', 'Top Sorpresas'];
  const lines = [headers.map(esc).join(',')];
  log.forEach(m => {
    const hits = (m.hitNames || []).map(x => `${x.name} (${x.p}% -> ${x.newRank || ''})`).join(' | ');
    const surp = (m.surpriseNames || []).map(x => `${x.name} (${x.p}% -> ${x.newRank || ''})`).join(' | ');
    lines.push([
      m.evaluatedMonth || store.activeMonth || '', m.snapshot || '', m.monthsAhead ?? '',
      m.compared ?? '', m.advanced ?? '', m.predHigh ?? '', m.predHighHits ?? '',
      m.hitRate ?? '', m.surprises ?? '', m.auc ?? '', m.brier ?? '', hits, surp
    ].map(esc).join(','));
  });
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `4life_bitacora_precision_${store.activeMonth || 'log'}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 100);
}

function renderLiveAccuracy(es) {
  const la = store.forecastModel && store.forecastModel.liveAccuracy;
  if (!la) return '';
  if (!la.available) {
    return `<h4 style="margin:18px 0 6px; font-size:0.9rem;">🎯 ${es ? 'Precisión real (predicho vs. lo que pasó)' : 'Real accuracy'}</h4>
      <p style="font-size:0.8rem; color:var(--text-muted);">${actEsc(la.message || '')} (${la.snapshots} snapshot${la.snapshots === 1 ? '' : 's'} guardado${la.snapshots === 1 ? '' : 's'}).</p>`;
  }
  const bins = (la.reliability || []).map(b => `<tr><td>${b.range}</td><td>${b.n}</td><td>${b.predicted}%</td><td><strong>${b.observed}%</strong></td></tr>`).join('');
  const logRowsSource = (la.historyLog && la.historyLog.length) ? la.historyLog : (la.byMonth || []);
  const fmtList = list => (list || []).slice(0, 3).map(x => `<span class="badge" style="margin:1px 3px 1px 0; font-size:0.68rem;">${actEsc(x.name)} (${x.p}%)</span>`).join('') || '—';
  const months = logRowsSource.map(m => `<tr>
      <td><strong>${actEsc(m.evaluatedMonth || store.activeMonth || '')}</strong></td>
      <td>${actEsc(m.snapshot)}</td>
      <td>+${m.monthsAhead}</td>
      <td>${m.compared}</td>
      <td><strong>${m.advanced}</strong></td>
      <td>${m.predHigh ?? '—'} / <span style="color:var(--success); font-weight:700;">${m.predHighHits ?? '—'}</span>${m.hitRate != null ? ` (${m.hitRate}%)` : ''}</td>
      <td><span style="color:var(--amber); font-weight:700;">${m.surprises ?? 0}</span></td>
      <td style="max-width:220px;">${fmtList(m.hitNames)}</td>
      <td style="max-width:220px;">${fmtList(m.surpriseNames)}</td>
    </tr>`).join('');
  return `<h4 style="margin:18px 0 6px; font-size:0.9rem;">🎯 ${es ? 'Precisión real (predicho vs. lo que pasó)' : 'Real accuracy'}</h4>
    <p style="font-size:0.8rem; color:var(--text-muted); margin:0 0 8px;">${la.n.toLocaleString()} ${es ? 'pronósticos comparados · avanzaron' : 'forecasts · advanced'} ${la.advanced} (${la.baseRate}%) · AUC <strong>${la.auc}</strong> · Brier ${la.brier} (${es ? 'ingenuo' : 'naive'} ${la.brierNaive}) · Top 10% ${es ? 'captura' : 'captures'} ${la.top10pctCapturesAdvances}%</p>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>${es ? 'Prob. predicha' : 'Predicted'}</th><th>n</th><th>${es ? 'Predicho' : 'Predicted'}</th><th>${es ? 'Real' : 'Actual'}</th></tr></thead><tbody>${bins}</tbody></table></div>
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin:14px 0 6px; flex-wrap:wrap;">
      <strong style="font-size:0.85rem;">📒 ${es ? 'Bitácora histórica mes vs. mes (Aciertos ≥50% vs. Sorpresas <20%)' : 'Month-over-month accuracy log (Hits vs. Surprises)'}</strong>
      <button class="btn btn-secondary btn-xs" onclick="exportAccuracyLogCsv()">📥 ${es ? 'Descargar Bitácora CSV' : 'Download Log CSV'}</button>
    </div>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>${es ? 'Cierre' : 'Closed'}</th><th>Snapshot</th><th>${es ? 'Meses' : 'Mo'}</th><th>${es ? 'Comp.' : 'Comp.'}</th><th>${es ? 'Avanzaron' : 'Advanced'}</th><th>${es ? 'Pred ≥50% / Aciertos' : 'Pred ≥50% / Hits'}</th><th>${es ? 'Sorpresas <20%' : 'Surprises <20%'}</th><th>${es ? 'Principales aciertos' : 'Top hits'}</th><th>${es ? 'Sorpresas' : 'Surprises'}</th></tr></thead><tbody>${months}</tbody></table></div>`;
}
