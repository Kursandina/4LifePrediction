// csvworker.js — Lee, limpia y comprime los reportes CSV en segundo plano (la interfaz nunca se congela).
//
// Corre completo dentro de un Web Worker: descomprime .gz, detecta la codificación, parsea con PapaParse, descarta
// metadatos/filas sin ID, conserva solo las columnas que usa Python, convierte los números y arma lotes gzip.
// (La opción worker:true de PapaParse solo saca del hilo principal el parseo: la limpieza y el gzip seguirían en la página.)
//
// Las reglas de limpieza son las mismas de processor.py (clean_num, clean_id, process_target_report,
// process_distributor_performance). Rangos y fechas viajan como texto original: Python los normaliza.
'use strict';

const MAX_BATCH_ROWS = 40000;
const MAX_BATCH_BYTES = 3500000;        // Vercel corta en 4,5 MB por petición

const TARGET_LEGS = ['BuildEliteLegs', 'DiamLegs', 'DiamEliteLegs', 'PresLegs', 'BronzeLegs', 'BronzeEliteLegs', 'SilverLegs',
  'SilverEliteLegs', 'GoldLegs', 'GoldEliteLegs', 'PlatLegs', 'PlatEliteLegs'];
const FLOAT_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

const THOUSANDS_RE = /^[+-]?[1-9]\d{0,2}(?:(?:,\d{3})+|(?:\.\d{3}){2,})$/;   // 1,234 · 1,234,567 · 1.234.567

const txt = v => (v == null ? '' : String(v)).trim();

function cleanNum(v) {
  if (v === undefined || v === '' || v === '0') return 0;
  let s = v.trim();
  if (THOUSANDS_RE.test(s)) s = s.replace(/[.,]/g, '');
  else if (s.includes(',')) {
    if (s.includes('.')) {
      s = s.lastIndexOf('.') > s.lastIndexOf(',') ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(/,/g, '.');
    } else s = s.replace(/,/g, '.');
  }
  return FLOAT_RE.test(s) ? Number(s) : 0;
}

function cleanId(v) {
  const s = txt(v);
  if (!s || s.toLowerCase() === 'none') return null;
  if (!FLOAT_RE.test(s)) return s;
  const f = Number(s);
  return Number.isFinite(f) ? BigInt(Math.trunc(f)).toString() : s;
}

// Tabla de textos repetidos: cada valor distinto se envía una sola vez
function interner() {
  const map = new Map(), list = [];
  return {
    list,
    idx(key, value) {
      let i = map.get(key);
      if (i === undefined) { i = list.length; map.set(key, i); list.push(value === undefined ? key : value); }
      return i;
    },
  };
}

function guessDelimiter(text) {
  let end = 0;
  for (let i = 0; i < 25 && end !== -1; i++) end = text.indexOf('\n', end + (i ? 1 : 0));
  const head = end === -1 ? text : text.slice(0, end);
  return head.split(';').length > head.split(',').length ? ';' : ',';
}

function eachRow(text, onRow) {
  Papa.parse(text, { delimiter: guessDelimiter(text), step: r => onRow(r.data) });
}

const hasDistId = row => row.join(' ').toLowerCase().includes('distid');

function cleanTarget(text) {
  const ranks = interner(), dates = interner(), rows = [];
  let col = null, seen = 0, total = 0, skipped = 0;
  eachRow(text, r => {
    if (!r.some(Boolean)) return;
    if (!col) {
      if (++seen > 15) return;
      if (hasDistId(r)) { col = {}; r.forEach((h, i) => { col[txt(h)] = i; }); }
      return;
    }
    const get = name => { const i = col[name]; return i === undefined || r[i] === undefined ? '' : r[i]; };
    total++;
    const id = cleanId(get('DistId'));
    const name = txt(get('EnglishName') || get('Name'));
    if (!id || id === '0' || !name) { skipped++; return; }
    if (dates.list.length < 50 && get('LastUpdated')) dates.idx(txt(get('LastUpdated')));
    const legs = TARGET_LEGS.map(k => cleanNum(get(k)));
    rows.push([id, name, txt(get('BillState')), txt(get('BillCountry')), txt(get('MobilePhone')),
      ranks.idx(txt(get('RankDescription'))), ranks.idx(txt(get('LastPARDescription'))), ranks.idx(txt(get('HighRankDescription'))),
      cleanNum(get('LP')), cleanNum(get('Lvl3GLP')), cleanNum(get('OrgLP')),
      Math.trunc(cleanNum(get('TotalEnrolled'))), Math.trunc(cleanNum(get('FrontLineEnrolled'))),
      legs.some(Boolean) ? legs : 0, Math.trunc(cleanNum(get('Lvl')))]);
  });
  if (!col) throw new Error("No se encontró la columna 'DistId' en el Target Report.");
  return { ranks: ranks.list, lastUpdated: dates.list, stats: { rows: total, skipped }, rows };
}

function cleanPerformance(text) {
  const ranks = interner(), dates = interner(), people = interner(), rows = [];
  let months = null, total = 0, skipped = 0;
  const series = (r, from) => {
    const out = new Array(12);
    let any = false;
    for (let i = 0; i < 12; i++) if ((out[i] = cleanNum(r[from + i])) !== 0) any = true;
    return any ? out : 0;
  };
  const person = (id, name) => { id = cleanId(id) || ''; name = txt(name); return people.idx(id + '\n' + name, [id, name]); };
  eachRow(text, r => {
    if (!months) {
      if (hasDistId(r)) months = Array.from({ length: 12 }, (_, i) => txt(r[23 + i]));
      return;
    }
    if (r.length === 1 && !r[0]) return;
    total++;
    const id = cleanId(r[0]);
    const name = txt(r[2] || r[6]);
    if (!id || id === '0' || !name) { skipped++; return; }
    const achieved = [];
    for (let k = 0; k < 12; k++) if (r[11 + k]) achieved.push([k, dates.idx(txt(r[11 + k]))]);
    const paid = Array.from({ length: 12 }, (_, i) => ranks.idx(txt(r[59 + i])));
    rows.push([id, name, txt(r[7]), ranks.idx(txt(r[10])), achieved.length ? achieved : 0,
      series(r, 23), series(r, 35), series(r, 47), paid.every(p => p === paid[0]) ? paid[0] : paid,
      person(r[71], r[72]), person(r[73], r[74])]);
  });
  if (!months) throw new Error("No se encontró la fila con 'Distid' en Distributor Performance.");
  return { months, ranks: ranks.list, dates: dates.list, people: people.list, stats: { rows: total, skipped }, rows };
}

// Porción autosuficiente de un reporte (con sus tablas; de "people" solo quien aparece en ella)
function slicePart(part, from, to) {
  if (from === 0 && to >= part.rows.length) return part;
  const out = { ...part, rows: part.rows.slice(from, to), stats: from === 0 ? part.stats : { rows: 0, skipped: 0 } };
  if (part.people) {
    const used = interner();
    const map = i => used.idx(i, part.people[i]);
    out.rows = out.rows.map(r => { const c = r.slice(); c[9] = map(r[9]); c[10] = map(r[10]); return c; });
    out.people = used.list;
  }
  return out;
}

async function gzipJson(obj) {
  const stream = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

// Un solo envío si cabe; si no, lotes de máx. maxRows filas y maxBytes bytes cada uno
async function makeBatches(parts, meta, maxRows = MAX_BATCH_ROWS, maxBytes = MAX_BATCH_BYTES) {
  const whole = await gzipJson({ v: 1, meta, ...parts });
  if (whole.byteLength <= maxBytes) return [whole];
  const build = pieces => {
    const o = { v: 1, meta };
    for (const p of pieces) o[p.kind] = slicePart(parts[p.kind], p.from, p.to);
    return o;
  };
  const groups = [[]];
  let room = maxRows;
  for (const kind of Object.keys(parts)) {
    for (let from = 0; from < parts[kind].rows.length;) {
      if (!room) { groups.push([]); room = maxRows; }
      const to = Math.min(parts[kind].rows.length, from + room);
      groups[groups.length - 1].push({ kind, from, to });
      room -= to - from;
      from = to;
    }
  }
  const out = [];
  while (groups.length) {
    const g = groups.shift();
    const gz = await gzipJson(build(g));
    if (gz.byteLength <= maxBytes) { out.push(gz); continue; }
    // demasiado pesado: se parte en dos
    if (g.length > 1) { groups.unshift(g.slice(0, 1), g.slice(1)); continue; }
    const { kind, from, to } = g[0], mid = (from + to) >> 1;
    if (mid === from) throw new Error('Una fila del reporte es demasiado grande.');
    groups.unshift([{ kind, from, to: mid }], [{ kind, from: mid, to }]);
  }
  return out;
}

async function readText(file) {
  let buf = await file.arrayBuffer();
  const sig = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (sig[0] === 0x1f && sig[1] === 0x8b) {
    buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); }
}

// Mismo criterio que server.classify_report
function classify(name, text) {
  const n = name.toLowerCase(), h = text.slice(0, 8192).toLowerCase();
  if (n.includes('target') || (n.includes('who') && n.includes('close'))) return 'target';
  if (n.includes('distributor') && n.includes('performance')) return 'dp';
  if (h.includes('frontlineenrolled') && h.includes('distid')) return 'target';
  if (h.includes('distributor performance') || (h.includes('distid') && h.includes('parameters'))) return 'dp';
  return null;
}

async function prepare(files, onStage) {
  const parts = {}, meta = {};
  for (const f of files) {
    onStage('read', f.name);
    const text = await readText(f);
    const kind = classify(f.name, text);
    if (!kind) throw new Error(`No reconozco "${f.name}" como Target Report ni Distributor Performance.`);
    parts[kind] = kind === 'target' ? cleanTarget(text) : cleanPerformance(text);
    if (!parts[kind].rows.length) throw new Error(`"${f.name}" no trae afiliados válidos.`);
    meta[kind] = { name: f.name, size: f.size };
  }
  onStage('gzip', '');
  const rows = Object.values(parts).reduce((s, p) => s + p.rows.length, 0);
  return { kinds: Object.keys(parts), rows, batches: await makeBatches(parts, meta) };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  importScripts('vendor/papaparse.min.js');
  self.onmessage = async ev => {
    try {
      const res = await prepare(ev.data.files, (stage, name) => self.postMessage({ type: 'stage', stage, name }));
      self.postMessage({ type: 'done', ...res }, res.batches);
    } catch (e) {
      self.postMessage({ type: 'error', message: e.message });
    }
  };
}
