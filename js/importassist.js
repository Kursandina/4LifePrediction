// importassist.js — Importación asistida.
//  • Aviso global cuando los datos están vencidos o hay reportes nuevos en el equipo.
//  • Subir/arrastrar los reportes al servidor local (se reconocen solos por su contenido).
//  • Procesamiento en segundo plano con barra de progreso real y avisos de coherencia entre reportes.

const IA = { status: null, lastCheck: 0, polling: false };

function iaL(es, en) { return AppState.currentLang === 'es' ? es : en; }
function iaEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function iaNowKey() { return bogToday().slice(0, 7); }
function iaMonthName(m) { try { return formatMonthLong(m); } catch (e) { return m; } }

async function iaFetchStatus(force) {
  if (!force && IA.status && Date.now() - IA.lastCheck < 20000) return IA.status;
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    if (!r.ok) return IA.status;
    IA.status = await r.json();
    IA.lastCheck = Date.now();
  } catch (e) { /* servidor no disponible: sin aviso */ }
  return IA.status;
}

// ───────────── Barra de progreso (se pinta donde se le diga) ─────────────
function iaPaint(host, html, tone) {
  const el = typeof host === 'string' ? document.getElementById(host) : host;
  if (!el) return;
  const tones = {
    info: ['var(--bg-subtle)', 'var(--border)'], ok: ['rgba(22,163,74,.10)', 'var(--success)'],
    warn: ['rgba(245,158,11,.12)', 'var(--amber)'], err: ['rgba(239,68,68,.10)', 'var(--danger)'],
  };
  const [bg, bd] = tones[tone || 'info'];
  el.style.display = 'block';
  el.style.background = bg;
  el.style.border = `1px solid ${bd}`;
  el.style.borderRadius = 'var(--radius-md)';
  el.style.padding = '12px 14px';
  el.innerHTML = html;
}

function iaBar(stage, pct) {
  return `<div style="font-weight:700; font-size:0.85rem; margin-bottom:6px;">⚡ ${iaEsc(stage)} · ${Math.round(pct)}%</div>
    <div style="height:8px; background:var(--track-bg); border-radius:99px; overflow:hidden;">
      <div style="height:100%; width:${Math.max(2, pct)}%; background:linear-gradient(90deg,#6C47FF,#06D6B8); border-radius:99px; transition:width .5s ease;"></div>
    </div>`;
}

// Mensaje claro según el código HTTP y el texto que devolvió el servidor (Vercel responde texto plano, no JSON,
// cuando la función se cae: "An error occurred…", "Request Entity Too Large", "FUNCTION_INVOCATION_TIMEOUT"…)
function iaHttpError(status, txt) {
  const t = String(txt || '').slice(0, 300);
  if (status === 504 || status === 408 || /timeout|timed out|FUNCTION_INVOCATION_TIMEOUT/i.test(t)) {
    return iaL('⏱️ El servidor tardó demasiado y cortó el proceso (límite de tiempo de la nube). Los reportes son muy grandes: procésalos desde la versión local (python server.py), sube los reportes en .csv.gz (carga más rápido que Excel) o sube el plan de Vercel para ampliar el límite.',
      '⏱️ The server took too long and stopped (cloud time limit). The reports are too large: process them with the local version (python server.py), upload .csv.gz files (faster than Excel) or upgrade the Vercel plan to raise the limit.');
  }
  if (status === 413 || /too large|payload|entity/i.test(t)) {
    return iaL('📦 El archivo es demasiado grande para subirlo así. Comprímelo a .csv.gz o súbelo desde la versión local.',
      '📦 The file is too large to upload this way. Compress it to .csv.gz or upload it from the local version.');
  }
  if (status === 401 || status === 403) {
    return iaL('🔒 Tu sesión venció o no tienes permiso. Vuelve a iniciar sesión.', '🔒 Your session expired or you lack permission. Sign in again.');
  }
  if (status >= 500 || /^\s*An error o/i.test(t) || /out of memory|MemoryError|FUNCTION_INVOCATION_FAILED/i.test(t)) {
    return iaL('💥 El servidor se cayó al procesar (casi siempre por falta de memoria con reportes grandes). Prueba con .csv.gz, procésalos desde la versión local (python server.py) o reintenta en unos minutos.',
      '💥 The server crashed while processing (usually out of memory with large reports). Try .csv.gz, process from the local version (python server.py) or retry in a few minutes.');
  }
  return iaL('Respuesta inesperada del servidor (' + status + '). Reintenta o revisa los logs.', 'Unexpected server response (' + status + '). Retry or check the logs.');
}

// Lee la respuesta como JSON; si el servidor devolvió texto/HTML lanza un mensaje claro en vez de "Unexpected token…"
async function iaJson(r) {
  const txt = await r.text();
  try { return JSON.parse(txt); } catch (e) { /* no era JSON */ }
  throw new Error(iaHttpError(r.status, txt));
}

function iaExportUrl() { return '/api/dataset/export' + (typeof CT !== 'undefined' && CT.code ? '?country=' + encodeURIComponent(CT.code) : ''); }

// ───────────── Validación previa (changes.review en el servidor) ─────────────
function iaCheckHtml(c) {
  if (!c) return '';
  const n = v => Number(v || 0).toLocaleString('es-CO'), p = c.prev;
  const row = (label, now, before) => `<tr><td style="padding:3px 14px 3px 0; color:var(--text-muted);">${label}</td>
    <td style="padding:3px 14px 3px 0; font-weight:700;">${now}</td>${p ? `<td style="padding:3px 0; color:var(--text-secondary);">${before}</td>` : ''}</tr>`;
  return `<table style="font-size:0.78rem; margin-top:8px; border-collapse:collapse;">
    <tr style="text-align:left; font-size:0.72rem; color:var(--text-muted);"><th></th><th style="padding-right:14px;">${iaL('Este reporte', 'This report')}</th>${p ? `<th>${iaL('Carga anterior', 'Previous upload')}</th>` : ''}</tr>
    ${row(iaL('Mes', 'Month'), iaEsc(iaMonthName(c.month)), p ? iaEsc(iaMonthName(p.month)) : '')}
    ${row(iaL('Personas en el Target', 'People in Target'), n(c.people), p ? n(p.people) : '')}
    ${row(iaL('VP total', 'Total PV'), n(c.vp), p ? n(p.vp) : '')}
    ${row(iaL('Con 100 VP o más', 'With 100+ PV'), n(c.active), p ? n(p.active) : '')}
    ${c.skipped ? row(iaL('Filas descartadas', 'Discarded rows'), `${n(c.skipped)} / ${n(c.rows)}`, '') : ''}</table>`;
}

// Datos sospechosos: no se procesa nada hasta que el usuario lo confirme
function iaPaintConfirm(host, check, retry) {
  iaPaint(host, `<div style="font-weight:800; color:var(--amber);">⚠️ ${iaL('Revisa el reporte antes de procesarlo', 'Review the report before processing')}</div>
    <ul style="margin:6px 0 0; padding-left:18px; font-size:0.82rem;">${check.alerts.map(a => `<li>${iaEsc(a)}</li>`).join('')}</ul>
    ${iaCheckHtml(check)}
    <div style="font-size:0.75rem; color:var(--text-muted); margin-top:6px;">${iaL('Tus datos actuales no se han tocado.', 'Your current data has not been touched.')}</div>
    <div style="display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;"><button class="btn btn-secondary btn-sm" onclick="${retry}">${iaL('Procesar de todos modos', 'Process anyway')}</button>
      <button class="btn btn-ghost btn-sm" onclick="iaCancel('${host}')">${iaL('Cancelar', 'Cancel')}</button></div>`, 'warn');
}
function iaCancel(host) {
  IA.prepared = null;
  iaPaint(host, iaL('Carga cancelada: se conservan los datos anteriores.', 'Upload cancelled: previous data kept.'));
}

// ───────────── Procesar (en segundo plano en local, síncrono en Vercel serverless) ─────────────
async function iaProcess(force, host) {
  host = host || 'serverProcessStatus';
  if (!force) return iaPreview(host);            // primero se muestra qué trae; se procesa al confirmar
  return iaRun(true, host);
}

// ───────────── Vista previa: qué traen los reportes antes de procesarlos ─────────────
function iaPreviewHtml(p) {
  const n = v => Number(v || 0).toLocaleString('es-CO');
  const cell = (k, v) => `<div style="min-width:120px;"><div style="font-size:0.7rem; color:var(--text-muted);">${k}</div><div style="font-weight:800;">${v}</div></div>`;
  const grid = cells => `<div style="display:flex; flex-wrap:wrap; gap:10px 18px; margin-top:6px;">${cells.join('')}</div>`;
  const sample = rows => `<details style="margin-top:6px;"><summary style="cursor:pointer; font-size:0.75rem;">${iaL('Ver las primeras filas', 'First rows')}</summary>
    <div class="table-scroll"><table class="data-table" style="font-size:0.74rem;"><thead><tr><th>ID</th><th>${iaL('Nombre', 'Name')}</th><th>${iaL('Rango', 'Rank')}</th><th>VP</th><th>LP3</th><th>OV</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${iaEsc(r.id)}</td><td>${iaEsc(r.name)}</td><td>${iaEsc(getRankName(r.rankId))}</td><td>${n(r.vp)}</td><td>${n(r.lp3)}</td><td>${n(r.ov)}</td></tr>`).join('')}</tbody></table></div></details>`;
  const block = (title, file, body) => `<div style="margin-top:10px; padding-top:8px; border-top:1px solid var(--border);">
    <div style="font-weight:700; font-size:0.85rem;">${title}</div><div style="font-size:0.72rem; color:var(--text-muted);">${iaEsc(file)}</div>${body}</div>`;
  const rowsInfo = r => [cell(iaL('Filas leídas', 'Rows read'), n(r.rows)), cell(iaL('Personas válidas', 'Valid people'), n(r.loaded)),
    cell(iaL('Descartadas', 'Discarded'), n(r.skipped)), cell(iaL('ID repetidos', 'Duplicate IDs'), n(r.duplicates))];
  const t = p.target, d = p.performance, prev = p.previous;
  let html = '';
  if (t) html += block(`🎯 Target Report · ${iaEsc(iaMonthName(t.month))}`, t.file, grid([...rowsInfo(t),
    cell(iaL('VP total', 'Total PV'), n(t.vp)), cell(iaL('Con 100 VP o más', 'With 100+ PV'), n(t.active)),
    cell(iaL('OV total', 'Total OV'), n(t.ov)), cell(iaL('Con teléfono', 'With phone'), n(t.withPhone))])
    + (prev ? `<div style="font-size:0.75rem; color:var(--text-muted); margin-top:6px;">${iaL('Carga anterior', 'Previous upload')} (${iaEsc(iaMonthName(prev.month))}): ${n(prev.people)} ${iaL('personas', 'people')} · VP ${n(prev.vp)} · ${n(prev.active)} ${iaL('con 100 VP o más', 'with 100+ PV')}</div>` : '') + sample(t.sample));
  else html += `<div style="margin-top:8px; font-size:0.8rem; color:var(--amber);">${iaL('Falta el Target Report.', 'Target Report missing.')}</div>`;
  if (d) html += block(`📊 Distributor Performance${d.cached ? ` · ${iaL('ya cargado antes', 'already loaded')}` : ''}`, d.file, grid([...rowsInfo(d),
    cell(iaL('Meses', 'Months'), d.months ? `${n(d.months)} (${iaEsc(d.firstMonth)} a ${iaEsc(d.lastMonth)})` : '0'),
    cell(iaL('Activos último cierre', 'Active last close'), n(d.active)), cell(iaL('VP último cierre', 'PV last close'), n(d.vp))]) + sample(d.sample));
  else html += `<div style="margin-top:8px; font-size:0.8rem; color:var(--amber);">${iaL('Falta el Distributor Performance.', 'Distributor Performance missing.')}</div>`;
  return html;
}

// confirmJs: lo que ejecuta el botón de confirmar ('' = todavía no se puede procesar)
function iaPaintPreview(host, p, confirmJs, okLabel) {
  const warn = p.alerts.length > 0;
  iaPaint(host, `<div style="font-weight:800;">🔎 ${iaL('Revisa los datos antes de procesar', 'Check the data before processing')}</div>
    <div style="font-size:0.75rem; color:var(--text-muted);">${iaL('Todavía no se ha procesado ni cambiado nada.', 'Nothing has been processed or changed yet.')}</div>
    ${warn ? `<ul style="margin:8px 0 0; padding-left:18px; font-size:0.82rem; color:var(--amber); font-weight:600;">${p.alerts.map(a => `<li>${iaEsc(a)}</li>`).join('')}</ul>`
      : `<div style="margin-top:6px; font-size:0.8rem; color:var(--success);">✅ ${iaL('No se detectaron problemas. Compara las cifras con tu backoffice.', 'No problems found. Compare the figures with your back office.')}</div>`}
    ${iaPreviewHtml(p)}
    <div style="display:flex; gap:8px; margin-top:12px; flex-wrap:wrap;">
      ${confirmJs ? `<button class="btn btn-primary btn-sm" onclick="${confirmJs}">${okLabel || (warn ? iaL('Procesar de todos modos', 'Process anyway') : iaL('Confirmar y procesar', 'Confirm and process'))}</button>` : ''}
      <button class="btn btn-ghost btn-sm" onclick="iaCancel('${host}')">${iaL('Cancelar', 'Cancel')}</button></div>`, warn ? 'warn' : 'info');
}

async function iaPreview(host) {
  host = host || 'serverProcessStatus';
  iaPaint(host, iaBar(iaL('Contando los datos de los reportes…', 'Counting report data…'), 40));
  try {
    const r = await fetch('/api/preview', { method: 'POST', credentials: 'same-origin' });
    const d = await iaJson(r);
    if (!r.ok || !d.success) throw new Error(d.message || d.error || 'No se pudo leer el reporte');
    const p = d.preview;
    const ready = p.target && p.target.loaded && p.performance && p.performance.loaded;
    // La persona ya vio las alertas: al confirmar se procesa sin volver a preguntar
    iaPaintPreview(host, p, ready ? `iaRun(${p.alerts.length > 0},'${host}')` : '');
  } catch (e) { iaPaint(host, `❌ ${iaEsc(e.message)}`, 'err'); }
  return true;
}

async function iaRun(force, host) {
  host = host || 'serverProcessStatus';
  const btn = document.getElementById('btnProcessServer');
  if (btn) { btn.disabled = true; }
  const isServerless = typeof AUTH !== 'undefined' && AUTH.cfg && AUTH.cfg.serverless;
  iaPaint(host, iaBar(iaL(isServerless ? 'Procesando en la nube (15-45s)…' : 'Iniciando…', isServerless ? 'Processing in cloud (15-45s)…' : 'Starting…'), isServerless ? 35 : 1));
  try {
    let res = {};
    let warning = null;
    if (isServerless) {
      const r = await fetch('/api/process' + (force ? '?force=1' : ''), { method: 'POST', credentials: 'same-origin' });
      const d = await iaJson(r);
      if (d.check && !d.success) {
        iaPaintConfirm(host, d.check, `iaProcess(true,'${host}')`);
        if (btn) btn.disabled = false;
        return false;
      }
      if (!r.ok || !d.success) {
        const msg = d.error || d.message || 'No se pudo procesar';
        const canForce = /forzar/i.test(msg);
        iaPaint(host, `❌ ${iaEsc(msg)}${canForce ? ` <button class="btn btn-secondary btn-sm" style="margin-left:8px;" onclick="iaProcess(true,'${host}')">${iaL('Procesar de todos modos', 'Process anyway')}</button>` : ''}`, 'err');
        if (btn) btn.disabled = false;
        return false;
      }
      res = { activeMonth: d.activeMonth, seconds: d.seconds || d.executionTimeSeconds, targetFile: d.targetFile, dpFile: d.dpFile, exportFile: d.exportFile, check: d.check };
      warning = d.warning || null;
    } else {
      const r = await fetch('/api/process?async=1' + (force ? '&force=1' : ''), { method: 'POST', credentials: 'same-origin' });
      const d = await iaJson(r);
      if (!d.started && !d.running) {
        iaPaint(host, `❌ ${iaEsc(d.message || d.error || 'No se pudo iniciar el procesamiento')}`, 'err');
        if (btn) btn.disabled = false;
        return false;
      }
      // sondeo del avance
      let st;
      do {
        await new Promise(resWait => setTimeout(resWait, 700));
        const sr = await fetch('/api/process/status', { cache: 'no-store', credentials: 'same-origin' });
        st = await iaJson(sr);
        if (st.running) iaPaint(host, iaBar(st.stage, st.pct));
      } while (st.running);

      if (st.error && st.check) {
        iaPaintConfirm(host, st.check, `iaProcess(true,'${host}')`);
        if (btn) btn.disabled = false;
        return false;
      }
      if (st.error) {
        const canForce = /forzar/i.test(st.error);
        iaPaint(host, `❌ ${iaEsc(st.error)}${canForce ? ` <button class="btn btn-secondary btn-sm" style="margin-left:8px;" onclick="iaProcess(true,'${host}')">${iaL('Procesar de todos modos', 'Process anyway')}</button>` : ''}`, 'err');
        if (btn) btn.disabled = false;
        return false;
      }
      res = st.result || {};
      warning = st.warning || null;
    }
    await iaDone(res, warning, host, btn);
    return true;
  } catch (e) {
    const net = e instanceof SyntaxError ? iaHttpError(500, '') : e instanceof TypeError ? iaL('No se pudo conectar con el servidor. Revisa tu internet y reintenta.', 'Could not reach the server. Check your connection and retry.') : e.message;
    iaPaint(host, `❌ ${iaEsc(net)}`, 'err');
    if (btn) btn.disabled = false;
    return false;
  }
}

// Carga el dataset recién calculado y pinta el resultado
async function iaDone(res, warning, host, btn) {
  await store.loadFromServerDataset(true);
  iaRefreshCoverage();
  IA.status = null;
  const nChanges = typeof dbChangeKeys === 'function' ? dbChangeKeys().reduce((s, k) => s + store.changes.counts[k], 0) : 0;
  iaPaint(host, `<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <div><div style="font-weight:800; color:var(--success);">✅ ${iaL('Listo en', 'Done in')} ${res.seconds}s · ${iaL('mes', 'month')} <strong>${iaEsc(iaMonthName(res.activeMonth))}</strong></div>
        <div style="font-size:0.78rem; color:var(--text-secondary); margin-top:2px;">${store.affiliates.length.toLocaleString('es-CO')} ${iaL('afiliados cargados', 'affiliates loaded')} · ${iaEsc(res.targetFile)} + ${iaEsc(res.dpFile)}</div>
        ${iaCheckHtml(res.check)}
        ${nChanges ? `<div style="margin-top:6px; font-size:0.8rem;">🔄 ${nChanges.toLocaleString('es-CO')} ${iaL('cambios desde la carga anterior: míralos en el Dashboard.', 'changes since the previous upload: see them on the Dashboard.')}</div>` : ''}
        ${warning ? `<div style="margin-top:6px; font-size:0.78rem; color:var(--amber); font-weight:600;">⚠️ ${iaEsc(warning)}</div>` : ''}
        ${res.exportFile ? `<div style="margin-top:8px; font-size:0.8rem;">📦 ${iaL('Archivo para subir a la nube', 'File to upload to the cloud')}: <strong>${iaEsc(res.exportFile)}</strong>
          · <a href="${iaExportUrl()}" download="${iaEsc(res.exportFile)}">${iaL('Descargar', 'Download')}</a>
          <span style="color:var(--text-muted);">(${iaL('también quedó en la carpeta exports/', 'also saved in the exports/ folder')})</span></div>` : ''}</div>
      <div style="display:flex; gap:8px;"><button class="btn btn-primary btn-sm" onclick="navigateTo('dashboard')">📊 ${iaL('Ver Dashboard', 'Dashboard')}</button>
        <button class="btn btn-secondary btn-sm" onclick="navigateTo('today')">✅ ${iaL('Qué hacer hoy', 'Today')}</button></div></div>`, warning ? 'warn' : 'ok');
  if (btn) { btn.disabled = false; btn.innerHTML = `⚡ ${iaL('Procesar de nuevo', 'Process again')}`; }
  renderSidebar(); renderHeader();
  if (typeof pollServerStatus === 'function') pollServerStatus();
  if (typeof showToast === 'function') showToast(iaL('Datos actualizados', 'Data updated'), 'success');
}

// Reemplaza al procesamiento síncrono anterior (el botón "Procesar Archivos del Mes")
async function triggerServerProcess() { return iaProcess(false, 'serverProcessStatus'); }

// ───────────── Subida de reportes ─────────────
// Con MongoDB el servidor no acepta cuerpos grandes: el archivo se envía en partes de 3,5 MB
const IA_CHUNK = 3500000;
async function iaUploadChunked(file, onProgress) {
  const total = Math.max(1, Math.ceil(file.size / IA_CHUNK));
  let last = {};
  for (let i = 0; i < total; i++) {
    const blob = file.slice(i * IA_CHUNK, (i + 1) * IA_CHUNK);
    const url = `/api/upload?name=${encodeURIComponent(file.name)}&idx=${i}&total=${total}&size=${file.size}`;
    let r = null;
    for (let attempt = 0; attempt < 3; attempt++) {           // reintenta una parte si la red falla
      try { r = await fetch(url, { method: 'POST', body: blob, credentials: 'same-origin' }); break; }
      catch (e) { if (attempt === 2) throw new Error('No se pudo conectar con el servidor'); }
    }
    const raw = await r.text();
    let d = null;
    try { d = JSON.parse(raw); } catch (e) { /* respuesta no JSON */ }
    if (!r.ok || !d) throw new Error((d && d.message) || iaHttpError(r.status, raw));
    last = d;
    onProgress((i + 1) / total);
  }
  return last;
}

async function prepararArchivoParaSubida(file) {
  if (!file || /\.gz$/i.test(file.name) || /\.json$/i.test(file.name)) return file;
  const nombre = file.name.toLowerCase();
  // CSV / TXT: comprimir directo por flujo (preserva encoding original para Python y reduce ~90%)
  if (nombre.endsWith('.csv') || nombre.endsWith('.txt')) {
    if (typeof CompressionStream === 'undefined') return file;
    try {
      const gzBlob = await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob();
      if (gzBlob && gzBlob.size > 0 && gzBlob.size < file.size * 0.95) {
        return new File([gzBlob], file.name + '.gz', { type: 'application/gzip' });
      }
    } catch (e) { /* respaldo: subir sin comprimir */ }
    return file;
  }
  // Excel (.xls, .xlsx, .xlsb): convertir a CSV en el navegador y comprimir a .csv.gz
  if (/\.(xlsb|xlsx|xls)$/i.test(nombre) && typeof XLSX !== 'undefined' && typeof CompressionStream !== 'undefined') {
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const primeraHoja = workbook.Sheets[workbook.SheetNames[0]];
      if (primeraHoja) {
        const csvTexto = XLSX.utils.sheet_to_csv(primeraHoja, { FS: ';', rawNumbers: true });
        if (csvTexto && csvTexto.trim()) {
          const stream = new Blob([csvTexto]).stream().pipeThrough(new CompressionStream('gzip'));
          const blobGz = await new Response(stream).blob();
          if (blobGz && blobGz.size > 0) {
            const nuevoNombre = file.name.replace(/\.(xlsb|xlsx|xls)$/i, '') + '.csv.gz';
            return new File([blobGz], nuevoNombre, { type: 'application/gzip' });
          }
        }
      }
    } catch (e) {
      console.warn('No se pudo convertir Excel a .csv.gz en el navegador, usando respaldo gzip:', e);
    }
  }
  return iaMaybeGzip(file);
}

async function iaMaybeGzip(file) {
  if (!file || typeof CompressionStream === 'undefined' || /\.(gz|json)$/i.test(file.name)) return file;
  try {
    const gzBlob = await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob();
    if (gzBlob && gzBlob.size > 0 && gzBlob.size < file.size * 0.95) {
      return new File([gzBlob], file.name + '.gz', { type: 'application/gzip' });
    }
  } catch (e) { /* respaldo: subir sin comprimir */ }
  return file;
}

async function iaUploadOne(file, onProgress, onStage) {
  const isExcel = /\.(xlsb|xlsx|xls)$/i.test(file.name);
  if (onStage) onStage(iaL(isExcel ? 'Convirtiendo y comprimiendo' : 'Comprimiendo', isExcel ? 'Converting & compressing' : 'Compressing') + ' ' + file.name);
  const uploadFile = await prepararArchivoParaSubida(file);
  if (onStage) {
    const ratio = uploadFile !== file ? ` (${(uploadFile.size / 1e6).toFixed(1)} MB)` : '';
    onStage(iaL('Subiendo', 'Uploading') + ' ' + uploadFile.name + ratio);
  }
  if (typeof AUTH !== 'undefined' && AUTH.cfg && AUTH.cfg.chunkedUpload) return iaUploadChunked(uploadFile, onProgress);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload?name=' + encodeURIComponent(uploadFile.name) + (typeof CT !== 'undefined' && CT.code ? '&country=' + encodeURIComponent(CT.code) : ''));
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      let d = null;
      try { d = JSON.parse(xhr.responseText); } catch (e) { /* respuesta no JSON */ }
      xhr.status === 200 && d ? resolve(d) : reject(new Error((d && d.message) || iaHttpError(xhr.status, xhr.responseText)));
    };
    xhr.onerror = () => reject(new Error('No se pudo conectar con el servidor local'));
    xhr.send(uploadFile);
  });
}

// ───────────── Importación directa en la nube: el navegador limpia y comprime, el servidor solo calcula ─────────────
function iaDirectEnabled() {
  const cfg = typeof AUTH !== 'undefined' && AUTH.cfg;
  return Boolean(cfg && (cfg.serverless || cfg.chunkedUpload)) && typeof Worker !== 'undefined'
    && typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
}

function iaPrepareInWorker(files, onStage) {
  return new Promise((resolve, reject) => {
    const w = new Worker('js/csvworker.js?v=2');
    const end = (fn, v) => { w.terminate(); fn(v); };
    w.onmessage = ev => {
      const m = ev.data;
      if (m.type === 'stage') onStage(m);
      else if (m.type === 'done') end(resolve, m);
      else end(reject, new Error(m.message));
    };
    w.onerror = e => end(reject, new Error(e.message || 'No se pudo iniciar el lector de CSV'));
    w.postMessage({ files });
  });
}

// Devuelve la respuesta final del servidor. Los lotes intermedios se reintentan si falla la red.
async function iaSendBatches(batches, force, onProgress, preview) {
  const id = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2, 12));
  for (let i = 0; i < batches.length; i++) {
    const last = i === batches.length - 1;
    onProgress(i, last);
    const url = `/api/import/direct?upload_id=${id}&batch_index=${i}&total_batches=${batches.length}${force ? '&force=1' : ''}${preview ? '&preview=1' : ''}`;
    for (let attempt = 0; ; attempt++) {
      let r;
      try {
        r = await fetch(url, { method: 'POST', body: batches[i], credentials: 'same-origin', headers: { 'Content-Type': 'application/gzip' } });
      } catch (e) {
        if (last || attempt === 2) throw new Error(iaL('Se perdió la conexión con el servidor. Reintenta.', 'Connection to the server was lost. Retry.'));
        continue;
      }
      const d = await iaJson(r);
      if (!r.ok || !d.success) throw Object.assign(new Error(d.message || d.error || iaHttpError(r.status, '')), { check: d.check });
      if (last) return d;
      break;
    }
  }
}

async function iaSendDirect(force, host) {
  const { batches, rows } = IA.prepared;
  const mb = (batches.reduce((s, b) => s + b.byteLength, 0) / 1e6).toFixed(1);
  const n = rows.toLocaleString('es-CO');
  try {
    const res = await iaSendBatches(batches, force, (i, last) => iaPaint(host, iaBar(
      last ? `${iaL('Calculando en la nube', 'Computing in the cloud')} · ${n} ${iaL('filas', 'rows')} (${mb} MB)`
        : `${iaL('Enviando lote', 'Sending batch')} ${i + 1}/${batches.length} · ${n} ${iaL('filas', 'rows')}`,
      last ? 70 : 30 + 40 * i / batches.length)));
    IA.prepared = null;
    if (res.kind !== 'dp') await iaDone(res, res.warning || null, host, document.getElementById('btnProcessServer'));
    return res;
  } catch (e) {
    if (e.check) iaPaintConfirm(host, e.check, `iaSendDirect(true,'${host}')`);
    else iaPaint(host, `❌ ${iaEsc(e.message)}`, 'err');
    return null;
  }
}

// true = ya se atendió; 'dp' = Performance guardado, falta el Target; false = usar la subida de archivos de siempre
async function iaUploadDirect(files, host) {
  if (!iaDirectEnabled() || files.some(f => /\.json(\.gz)?$/i.test(f.name))) return false;
  let prep;
  try {
    const ready = [];
    for (const f of files) {
      if (/\.(xlsb|xlsx|xls)$/i.test(f.name)) iaPaint(host, iaBar(iaL('Convirtiendo', 'Converting') + ' ' + f.name, 5));
      const c = /\.(csv|txt)(\.gz)?$/i.test(f.name) ? f : await prepararArchivoParaSubida(f);
      if (!/\.(csv|txt)(\.gz)?$/i.test(c.name)) return false;
      ready.push(c);
    }
    prep = await iaPrepareInWorker(ready, m => iaPaint(host, iaBar(
      m.stage === 'gzip' ? iaL('Comprimiendo datos limpios', 'Compressing clean data') : iaL('Leyendo y limpiando', 'Reading and cleaning') + ' ' + m.name,
      m.stage === 'gzip' ? 25 : 12)));
    if (!prep.kinds.includes('dp')) {          // solo Target: hace falta un Performance ya guardado en la nube
      const st = await iaFetchStatus(true);
      if (!(st && st.dpCache && st.dpCache.exists)) return false;
    }
  } catch (e) {
    console.warn('Importación directa no disponible, se sube el archivo completo:', e);
    return false;
  }
  IA.prepared = prep;
  await iaPreviewDirect(host);
  return true;
}

async function iaPreviewDirect(host) {
  try {
    const res = await iaSendBatches(IA.prepared.batches, false, () => iaPaint(host, iaBar(iaL('Contando los datos…', 'Counting data…'), 45)), true);
    const p = res.preview, hasTarget = IA.prepared.kinds.includes('target');
    const dpOnly = !hasTarget && p.performance && !p.performance.cached;
    iaPaintPreview(host, p, (dpOnly || (p.target && p.performance)) ? `iaConfirmDirect(${p.alerts.length > 0},'${host}')` : '',
      dpOnly ? iaL('Guardar este Performance', 'Save this Performance') : '');
  } catch (e) { iaPaint(host, `❌ ${iaEsc(e.message)}`, 'err'); }
}

async function iaConfirmDirect(force, host) {
  const res = await iaSendDirect(force, host);
  if (res && res.kind === 'dp') {
    iaPaint(host, `✅ ${iaL('Distributor Performance guardado. Sube el Target Report para procesar.', 'Distributor Performance saved. Upload the Target Report to process.')}`, 'ok');
    IA.status = null;
    if (typeof pollServerStatus === 'function') pollServerStatus();
  }
}

// Reentrenamiento completo (backtest de 12 meses): opcional, las cargas normales usan los coeficientes guardados
async function iaRetrain(btn) {
  const host = 'serverProcessStatus';
  if (btn) btn.disabled = true;
  iaPaint(host, iaBar(iaL('Reentrenando modelos con 12 meses de historial', 'Retraining models with 12 months of history'), 50));
  try {
    const r = await fetch('/api/models/retrain', { method: 'POST', credentials: 'same-origin' });
    const d = await iaJson(r);
    if (!r.ok || !d.success) throw new Error(d.message || 'Error');
    iaPaint(host, `✅ ${iaL('Modelos reentrenados en', 'Models retrained in')} ${d.seconds}s · AUC ${iaEsc(d.auc == null ? '—' : d.auc)}. ${iaL('Se aplican desde la próxima carga de reportes.', 'They apply from the next report upload.')}`, 'ok');
  } catch (e) { iaPaint(host, `❌ ${iaEsc(e.message)}`, 'err'); }
  if (btn) btn.disabled = false;
}

async function iaUploadFiles(fileList, host) {
  host = host || 'serverProcessStatus';
  const files = [...fileList];
  if (!files.length) return;
  const got = {};
  if (await iaUploadDirect(files, host)) return;
  for (const f of files) {
    try {
      let label = iaL('Subiendo', 'Uploading') + ' ' + f.name;
      iaPaint(host, iaBar(label, 5));
      const d = await iaUploadOne(
        f,
        p => iaPaint(host, iaBar(label, p * 100)),
        msg => { label = msg; iaPaint(host, iaBar(label, 5)); }
      );
      got[d.kind] = d.saved;
    } catch (e) {
      iaPaint(host, `❌ ${iaEsc(f.name)}: ${iaEsc(e.message)}`, 'err');
      return;
    }
  }
  IA.status = null;
  if (got.dataset) {                       // dataset ya procesado en local: no hay nada que procesar en la nube
    const ok = await store.loadFromServerDataset(true);
    iaRefreshCoverage();
    iaPaint(host, `<div style="font-weight:800; color:var(--success);">✅ ${iaL('Dataset instalado', 'Dataset installed')}: ${iaEsc(got.dataset)}</div>
      <div style="font-size:0.78rem; color:var(--text-secondary); margin-top:2px;">${iaL('Se cargó sin procesar nada en la nube.', 'Loaded without processing anything in the cloud.')}</div>
      <div style="margin-top:8px;"><button class="btn btn-primary btn-sm" onclick="navigateTo('dashboard')">📊 ${iaL('Ver Dashboard', 'Dashboard')}</button></div>`, ok ? 'ok' : 'warn');
    renderSidebar(); renderHeader();
    if (typeof pollServerStatus === 'function') pollServerStatus();
    return;
  }
  let hasBoth = Boolean(got.target && got.dp);
  if (!hasBoth) {
    try {
      const st = await iaFetchStatus(true);
      const df = (st && st.detectedFiles) || {};
      const dpReady = Boolean(df.distributorPerformance || (st && st.dpCache && st.dpCache.exists));
      if (df.targetReport && dpReady) hasBoth = true;
    } catch (e) { /* seguir con el mensaje parcial */ }
  }
  if (hasBoth) {
    await iaProcess(false, host);
  } else {
    const have = got.target ? 'Target Report' : 'Distributor Performance';
    const miss = got.target ? 'Distributor Performance' : 'Target Report';
    const hint = got.target
      ? iaL('Aún no hay un Distributor Performance cargado. Súbelo una vez (es mensual): luego, cada Target Report se procesa solo, reutilizándolo.',
            'No Distributor Performance loaded yet. Upload it once (it is monthly): after that each Target Report is processed on its own, reusing it.')
      : iaL('Falta el Target Report del mismo corte; súbelo y se procesa solo.', 'The Target Report from the same cut is missing; upload it and it will process automatically.');
    iaPaint(host, `✅ ${iaL('Recibí el', 'Received')} <strong>${have}</strong>. ${hint}
      <button class="btn btn-secondary btn-sm" style="margin-left:8px;" onclick="iaPreview('${host}')">${iaL('Ver datos del archivo', 'Check file data')}</button>`, 'warn');
  }
  if (typeof pollServerStatus === 'function') pollServerStatus();
  iaInject();
}

function iaPickFiles() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.multiple = true; inp.accept = '.csv,.txt,.xls,.xlsx,.xlsb,.json,.gz';
  inp.onchange = () => iaUploadFiles(inp.files, document.getElementById('iaBanner') ? 'iaBannerStatus' : 'serverProcessStatus');
  inp.click();
}

// ───────────── Aviso global ─────────────
function iaDismissKey(kind) { return `ia_dismiss_${kind}_${store.activeMonth || ''}`; }

async function iaInject() {
  const content = document.getElementById('contentArea');
  if (!content || !store.affiliates.length || AppState.currentPage === 'import') {
    const old = document.getElementById('iaBanner'); if (old) old.remove();
    return;
  }
  const st = await iaFetchStatus();
  const info = st && st.detectedInfo;
  const dataMonth = store.activeMonth;
  const stale = dataMonth && dataMonth < iaNowKey();
  const newer = info && info.anyNewer;
  const kind = newer ? 'newer' : (stale ? 'stale' : null);
  let old = document.getElementById('iaBanner');
  let dismissed = false;
  try { dismissed = kind && sessionStorage.getItem(iaDismissKey(kind)) === '1'; } catch (e) { /* sin almacenamiento */ }
  if (!kind || dismissed) { if (old) old.remove(); return; }
  if (old) old.remove();

  const names = info ? [info.target && info.target.name, info.dp && info.dp.name].filter(Boolean).join(' + ') : '';
  const html = newer
    ? `<div><strong>📥 ${iaL('Hay reportes más nuevos que tus datos', 'Newer reports than your data')}</strong>
         <div style="font-size:0.8rem; color:var(--text-secondary); margin-top:2px;">${iaEsc(names)} · ${iaL('datos actuales:', 'current data:')} ${iaEsc(iaMonthName(dataMonth))}</div></div>
       <div style="display:flex; gap:8px; flex-wrap:wrap;"><button class="btn btn-primary btn-sm" onclick="iaProcess(false,'iaBannerStatus')">⚡ ${iaL('Procesar ahora', 'Process now')}</button>
         <button class="btn btn-ghost btn-sm" onclick="iaDismiss('newer')">${iaL('Después', 'Later')}</button></div>`
    : `<div><strong>📅 ${iaL('Tus datos son de', 'Your data is from')} ${iaEsc(iaMonthName(dataMonth))}</strong>
         <div style="font-size:0.8rem; color:var(--text-secondary); margin-top:2px;">${iaL('Ya estamos en', 'It is now')} ${iaEsc(iaMonthName(iaNowKey()))}: ${iaL('los días al cierre y las prioridades se calculan con la fecha de hoy. Descarga el Target Report y el Distributor Performance del backoffice y suéltalos aquí.', 'priorities use today\'s date. Download the new reports and drop them here.')}</div></div>
       <div style="display:flex; gap:8px; flex-wrap:wrap;"><button class="btn btn-primary btn-sm" onclick="iaPickFiles()">📤 ${iaL('Subir reportes', 'Upload reports')}</button>
         <button class="btn btn-secondary btn-sm" onclick="navigateTo('import')">${iaL('Ir a Importar', 'Go to Import')}</button>
         <button class="btn btn-ghost btn-sm" onclick="iaDismiss('stale')">${iaL('Ocultar', 'Hide')}</button></div>`;
  const div = document.createElement('div');
  div.id = 'iaBanner';
  div.style.cssText = 'margin-bottom:16px; padding:12px 16px; border-radius:var(--radius-md); background:rgba(245,158,11,.12); border:1px solid rgba(245,158,11,.4); border-left:4px solid var(--amber);';
  div.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">${html}</div><div id="iaBannerStatus" style="display:none; margin-top:10px;"></div>`;
  div.ondragover = e => { e.preventDefault(); div.style.outline = '2px dashed var(--primary)'; };
  div.ondragleave = () => { div.style.outline = ''; };
  div.ondrop = e => { e.preventDefault(); div.style.outline = ''; iaUploadFiles(e.dataTransfer.files, 'iaBannerStatus'); };
  content.insertBefore(div, content.firstChild);
}

function iaDismiss(kind) {
  try { sessionStorage.setItem(iaDismissKey(kind), '1'); } catch (e) { /* sin almacenamiento */ }
  const el = document.getElementById('iaBanner'); if (el) el.remove();
}

// El banner se reinyecta tras cada cambio de página
(function () {
  const baseNavigate = navigateTo;
  window.navigateTo = function () {
    const r = baseNavigate.apply(this, arguments);
    setTimeout(iaInject, 0);
    return r;
  };
  setTimeout(iaInject, 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { IA.status = null; iaInject(); } });
})();


// ───────────── Cobertura: cuántos datos traían los archivos y cuáles se usan ─────────────
function iaRefreshCoverage() {
  const el = document.getElementById('iaCoverage');
  if (el) el.innerHTML = renderCoverageCard();
}

function renderCoverageCard() {
  const c = store.coverage;
  if (!c) return '';
  const f = n => Math.round(n || 0).toLocaleString('es-CO');
  const t = c.target || {}, p = c.performance || {}, a = c.inApp || {}, n = c.notListed || {};
  const perfTotal = (p.loaded || 0);
  const seg = (label, value, color, hint) => ({ label, value, color, hint });
  const segs = [
    seg(iaL('También en el Target', 'Also in the Target'), a.fromTarget, '#6C47FF', iaL('Tienen datos del mes en curso: se pronostican.', 'Have current-month data: forecast.')),
    seg(iaL('Activos el último mes (VP ≥ 100)', 'Active last month (PV ≥ 100)'), a.activeLastClosed, '#06D6B8', iaL('Se listan con su historial; sin datos del mes en curso.', 'Listed with history; no current-month data.')),
    seg(iaL('Líderes y patrocinadores', 'Leaders and sponsors'), (a.leaders || 0) + (a.sponsors || 0), '#FF8A34', iaL('Diamante+ con volumen reciente o patrocinadores de activos.', 'Diamond+ with recent volume, or sponsors.')),
    seg(iaL('Inactivos con historial', 'Inactive with history'), n.inactiveWithHistory, '#94A3B8', iaL('Tuvieron volumen en algún mes pero no están activos: cuentan en las gráficas, no en la lista.', 'Counted in charts, not listed.')),
    seg(iaL('Sin volumen en 12 meses', 'No volume in 12 months'), n.noVolume12m, '#CBD5E1', iaL('Registrados sin actividad: cuentan en el total de la red.', 'Registered without activity.')),
  ];
  const sum = segs.reduce((s, x) => s + (x.value || 0), 0) || 1;
  const bar = segs.map(x => `<div title="${iaEsc(x.label)}: ${f(x.value)}" style="width:${Math.max(0.4, 100 * (x.value || 0) / sum).toFixed(2)}%; background:${x.color};"></div>`).join('');
  const legend = segs.map(x => `
    <div style="display:flex; gap:8px; align-items:flex-start; font-size:0.8rem;">
      <span style="width:11px; height:11px; border-radius:3px; background:${x.color}; margin-top:3px; flex:none;"></span>
      <div style="flex:1;"><strong>${f(x.value)}</strong> · ${iaEsc(x.label)}<div style="color:var(--text-muted); font-size:0.72rem;">${iaEsc(x.hint)}</div></div>
    </div>`).join('');
  const listed = a.total || 0;
  const mir = store.network && store.network.current && store.network.current.volumeMirror;
  const mirWarn = mir && mir.likelyNotStarted ? `<div style="margin-bottom:14px; padding:10px 14px; border-radius:var(--radius-md); background:rgba(245,158,11,.12); border:1px solid rgba(245,158,11,.45); font-size:0.8rem;">⚠️ <strong>${iaL('Control de frescura del Target:', 'Target freshness check:')}</strong> ${f(mir.identical)} ${iaL('de', 'of')} ${f(mir.comparable)} ${iaL('afiliados tienen VP, LP 3 Niveles y OV idénticos a su último mes cerrado. El reporte aún no trae volumen del mes nuevo.', 'affiliates have PV, 3-Level LP and OV identical to the last closed month. No new-month volume yet.')}</div>` : '';
  return `
    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div>
          <div class="card-title">📊 ${iaL('Qué traían los archivos y qué se usa', 'What the files had and what is used')}</div>
          <div class="card-subtitle">${iaL('Nada se descarta en silencio: aquí está el desglose del último procesamiento.', 'Nothing is silently dropped: breakdown of the last run.')}</div>
        </div>
      </div>
      ${mirWarn}
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:12px; margin-bottom:14px;">
        <div class="stat-mini"><div class="stat-label">Target Report · ${iaEsc(iaMonthName(t.month))}</div><div class="stat-value">${f(t.loaded)}<small style="font-size:0.8rem; color:var(--text-muted);"> / ${f(t.rows)} ${iaL('filas', 'rows')}</small></div></div>
        <div class="stat-mini"><div class="stat-label">Distributor Performance · ${iaL('hasta', 'up to')} ${iaEsc(iaMonthName(p.lastClosedMonth))}</div><div class="stat-value">${f(p.loaded)}<small style="font-size:0.8rem; color:var(--text-muted);"> / ${f(p.rows)} ${iaL('filas', 'rows')}</small></div></div>
        <div class="stat-mini"><div class="stat-label">${iaL('Afiliados en la lista de la app', 'Affiliates listed in the app')}</div><div class="stat-value">${f(listed)}</div></div>
        <div class="stat-mini"><div class="stat-label">${iaL('Usados en gráficas y modelos', 'Used in charts and models')}</div><div class="stat-value">${f(c.usedForAnalytics)}</div></div>
      </div>
      <div style="font-size:0.78rem; color:var(--text-muted); margin-bottom:6px;">${iaL('Distributor Performance: ', 'Distributor Performance: ')}${f(perfTotal)} ${iaL('afiliados, por qué se listan o no', 'affiliates, why listed or not')}</div>
      <div style="display:flex; height:22px; border-radius:11px; overflow:hidden; background:var(--track-bg); margin-bottom:14px;">${bar}</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:10px 18px;">${legend}</div>
      <div style="margin-top:14px; font-size:0.76rem; color:var(--text-muted); line-height:1.5;">
        ${iaL('Python no tiene ningún límite de filas: leyó', 'Python has no row limit: it read')} <strong>${f(p.rows)}</strong> ${iaL('filas del Performance', 'Performance rows')}${p.skipped ? ` (${f(p.skipped)} ${iaL('descartada(s) por no ser un afiliado, p. ej. totales o pie de página', 'discarded as non-affiliate rows, e.g. totals/footer')})` : ''}${t.skipped ? `, ${f(t.skipped)} ${iaL('del Target', 'from the Target')}` : ''}.
        ${iaL('Los', 'The')} ${f(c.usedForAnalytics)} ${iaL('afiliados alimentan las gráficas de red, la retención y los modelos; la lista solo incluye a quienes tienen algo accionable.', 'affiliates feed network charts, retention and models; the list only includes actionable ones.')}
      </div>
    </div>`;
}
