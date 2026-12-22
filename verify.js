// verify.js — Automated Verification Script
const fs = require('fs');
const vm = require('vm');

console.log('🧪 Iniciando verificación completa 4Life Predict...');

// 1. Simular entorno DOM básico para Node
const window = {
  innerWidth: 1200,
  addEventListener: () => {},
  location: { search: '', reload: () => {} },
  fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }),
  navigator: { language: 'es-ES' },
  localStorage: {
    _data: {},
    getItem(k) { return this._data[k] || null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; }
  }
};

const document = {
  addEventListener: () => {},
  getElementById: (id) => ({
    innerHTML: '',
    style: {},
    classList: { add: () => {}, remove: () => {}, toggle: () => {} },
    appendChild: () => {},
    querySelectorAll: () => []
  }),
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({ className: '', innerHTML: '', textContent: '', style: {}, appendChild: () => {}, remove: () => {}, classList: { add: () => {}, remove: () => {}, toggle: () => {} } }),
  documentElement: { classList: { _s: new Set(), add(c){this._s.add(c);}, remove(c){this._s.delete(c);}, toggle(c,f){ f ? this._s.add(c) : this._s.delete(c); }, contains(c){ return this._s.has(c); } }, setAttribute() {} },
  body: { style: {}, appendChild: () => {} }
};

const globalContext = {
  window,
  document,
  console,
  setTimeout: (fn) => fn(),
  clearTimeout: () => {},
  fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
  navigator: window.navigator,
  localStorage: window.localStorage,
  location: window.location,
  URLSearchParams,
  Image: function () {},
  XLSX: null
};

vm.createContext(globalContext);

// 2. Cargar countries.js, icons.js y engine.js
console.log('  📜 Cargando js/countries.js, js/icons.js y js/engine.js...');
vm.runInContext(fs.readFileSync('js/countries.js', 'utf8'), globalContext);
vm.runInContext(fs.readFileSync('js/icons.js', 'utf8'), globalContext);
const engineCode = fs.readFileSync('js/engine.js', 'utf8');
vm.runInContext(engineCode, globalContext);

// 3. Verificar RANKS
const ranks = vm.runInContext('RANKS', globalContext);
console.log(`     ✅ ${ranks.length} rangos definidos (Nivel 0 a 15).`);
if (ranks.length !== 16) throw new Error(`Se esperaban 16 rangos (0-15), se encontraron ${ranks.length}`);
console.log(`     ✅ Rango 1: ${ranks[1].name.es} (LP: ${ranks[1].requirements.vp})`);
console.log(`     ✅ Rango 4: ${ranks[4].name.es} (LP: ${ranks[4].requirements.vp}, GLP: ${ranks[4].requirements.lp3})`);
console.log(`     ✅ Rango 15: ${ranks[15].name.es} (LP: ${ranks[15].requirements.vp}, OV: ${ranks[15].requirements.ov})`);

// 4. Cargar app y módulos de vista (orden de index.html)
console.log('  📜 Cargando módulos frontend...');
vm.runInContext(fs.readFileSync('js/pins.js', 'utf8'), globalContext);
vm.runInContext(fs.readFileSync('js/ladder.js', 'utf8'), globalContext);
const appCode = fs.readFileSync('js/app.js', 'utf8');
vm.runInContext(appCode, globalContext);
vm.runInContext(fs.readFileSync('js/actions.js', 'utf8'), globalContext);
vm.runInContext(fs.readFileSync('js/dashboard.js', 'utf8'), globalContext);
vm.runInContext(fs.readFileSync('js/reports.js', 'utf8'), globalContext);
vm.runInContext(fs.readFileSync('js/analysis.js', 'utf8'), globalContext);

// 5. Cargar dataset oficial generado por processor.py (v6 o compacto v7)
console.log('  📥 Leyendo data/dataset.json...');
const datasetJson = JSON.parse(fs.readFileSync('data/dataset.json', 'utf8'));
const store = vm.runInContext('store', globalContext);
const tHydrate = Date.now();
store.applyServerPayload(datasetJson);
const dtHydrate = Date.now() - tHydrate;
console.log(`     ✅ Dataset leído (v${datasetJson.version || 6}) e hidratado en ${dtHydrate} ms: ${store.affiliates.length} afiliados, Mes: ${datasetJson.activeMonth}`);
console.log(`     📊 Stats:`, datasetJson.stats);
store.getRankDistribution();

// 6. Verificar Regla de Oro HighRank en calculatePrediction
console.log('  🧠 Verificando regla HighRank en calculatePrediction()...');
// Caso A: Afiliado con HighRank Bronze (order 8), pero califica actualmente como Asociado (order 1)
const affiliateA = {
  id: 'test_a',
  name: 'Test Affiliate Lower Than HighRank',
  rankId: 'associate',
  highestRank: 'bronze',
  vp: 120,
  lp3: 500,
  enrolled: 2,
  ov: 1000
};

const predA = store.calculatePrediction(affiliateA, [], 3);
console.log(`     Caso A (High: Bronce, Actual: Asociado) -> Status: ${predA.status}, isPotential: ${predA.isPotential}, Action: ${predA.actionPlan.es}`);
if (predA.isPotential !== false || predA.status !== 'below_highrank') {
  throw new Error('FALLO: El afiliado con desempeño menor a su HighRank NO debe ser potencial.');
}

// Caso B: Afiliado con HighRank Constructor Élite (order 3), califica a Diamante (order 4)
const affiliateB = {
  id: 'test_b',
  name: 'Test Affiliate Advancing',
  rankId: 'builder_elite',
  highestRank: 'builder_elite',
  vp: 160,
  lp3: 3100,
  enrolled: 6,
  frontlineEnrolled: 3,
  ov: 3100,
  qualifiedLegs: 0
};
const predB = store.calculatePrediction(affiliateB, [], 3);
console.log(`     Caso B (High: Constructor Élite, Meta: Diamante) -> Score: ${predB.score}%, Status: ${predB.status}`);

// 7. Verificar Renderizado de Páginas
console.log('  🖥️ Verificando renderizado de vistas...');
const t0 = Date.now();
const htmlPreds = vm.runInContext('renderPredictionsPage()', globalContext);
const t1 = Date.now();
console.log(`     ✅ renderPredictionsPage() completado en ${t1 - t0} ms (${htmlPreds.length} chars)`);

const t2 = Date.now();
const htmlAffs = vm.runInContext('renderAffiliatesPage()', globalContext);
const t3 = Date.now();
console.log(`     ✅ renderAffiliatesPage() completado en ${t3 - t2} ms (${htmlAffs.length} chars)`);

const t4 = Date.now();
const htmlOrg = vm.runInContext('renderOrganizationPage()', globalContext);
const t5 = Date.now();
console.log(`     ✅ renderOrganizationPage() completado en ${t5 - t4} ms (${htmlOrg.length} chars)`);

const t6 = Date.now();
const htmlDash = vm.runInContext('renderDashboard()', globalContext);
const t7 = Date.now();
console.log(`     ✅ renderDashboard() completado en ${t7 - t6} ms (${htmlDash.length} chars)`);

const t8 = Date.now();
const htmlEmails = vm.runInContext('renderEmailGeneratorPage()', globalContext);
const t9 = Date.now();
console.log(`     ✅ renderEmailGeneratorPage() completado en ${t9 - t8} ms (${htmlEmails.length} chars)`);

const t10 = Date.now();
const htmlLeaders = vm.runInContext('renderLeadersPage()', globalContext);
const t11 = Date.now();
console.log(`     ✅ renderLeadersPage() completado en ${t11 - t10} ms (${htmlLeaders.length} chars)`);

// 8. Verificar Builder Bonus y Enrollers en Dataset
console.log('  🎁 Verificando Builder Bonus (COP) y Matriculadores en Dataset...');
const sampleWithEnroller = store.affiliates.find(a => a.enrollerName);
if (sampleWithEnroller) {
  console.log(`     ✅ Matriculador detectado: ${sampleWithEnroller.enrollerName} (EnrollerId: ${sampleWithEnroller.enrollerId})`);
} else {
  throw new Error('FALLO: No se encontraron afiliados con enrollerName en el dataset.');
}

const uniqueLeaders = store.getUniqueLeaders();
console.log(`     ✅ Total Matriculadores únicos detectados: ${uniqueLeaders.length}`);
if (uniqueLeaders.length === 0) {
  throw new Error('FALLO: No se detectaron matriculadores únicos.');
}
console.log(`     ✅ Top 1 Matriculador: ${uniqueLeaders[0].name} (ID: ${uniqueLeaders[0].id}, ${uniqueLeaders[0].affiliateCount} afiliados, ${uniqueLeaders[0].opportunities} listos)`);

const detailHtml = vm.runInContext(`renderLeaderDetail('${uniqueLeaders[0].id}')`, globalContext);
console.log(`     ✅ renderLeaderDetail() para ${uniqueLeaders[0].name}: ${detailHtml.length} chars`);


// 9. Pronóstico calibrado del servidor, panel "Qué hacer hoy", WhatsApp y exportación
console.log('  🔮 Verificando pronóstico calibrado + acciones diarias...');
const eq = (a, b, msg) => { if (a !== b) throw new Error(`FALLO: ${msg} (esperado ${b}, obtenido ${a})`); };

// runPredictions NO debe pisar el score calibrado calculado por Python
store.isServerDataset = true;
store.forecastModel = datasetJson.forecastModel;
const expected = new Map(store.affiliates.filter(a => a.forecast && a.forecast.eligible).map(a => [a.id, a.predictionScore]));
store.runPredictions();
let mism = 0;
for (const a of store.affiliates) { if (expected.has(a.id) && a.predictionScore !== expected.get(a.id)) mism++; }
eq(mism, 0, 'scores calibrados preservados tras runPredictions');
console.log(`     ✅ ${expected.size} pronósticos calibrados preservados por el motor JS`);

const actionsCode = fs.readFileSync('js/actions.js', 'utf8');
vm.runInContext(actionsCode, globalContext);
eq(vm.runInContext("normalizePhoneCO('+573164690836')", globalContext), '573164690836', 'teléfono +57');
eq(vm.runInContext("normalizePhoneCO('3164690836')", globalContext), '573164690836', 'teléfono 10 dígitos');
eq(vm.runInContext("normalizePhoneCO('123')", globalContext), null, 'teléfono inválido');

vm.runInContext('store.activeMonth = ' + JSON.stringify(datasetJson.activeMonth), globalContext);
const tasks = vm.runInContext('computeTodayTasks()', globalContext);
if (!Array.isArray(tasks) || tasks.length === 0) throw new Error('FALLO: computeTodayTasks() sin resultados');
for (let i = 1; i < tasks.length; i++) { if (tasks[i - 1].score < tasks[i].score) throw new Error('FALLO: tareas no ordenadas por prioridad'); }
console.log(`     ✅ computeTodayTasks(): ${tasks.length} tareas ordenadas (top: ${tasks[0].aff.name} → ${tasks[0].type})`);
const todayHtml = vm.runInContext('renderTodayPage()', globalContext);
if (!todayHtml.includes('Qué hacer hoy')) throw new Error('FALLO: renderTodayPage()');
const withPhone = store.affiliates.find(a => a.phone && a.forecast && a.forecast.eligible);
const wa = vm.runInContext(`waLinkFor(store.affiliates.find(a => a.id === '${withPhone.id}'), 'close')`, globalContext);
if (!wa || !wa.startsWith('https://wa.me/57')) throw new Error('FALLO: enlace de WhatsApp');
console.log('     ✅ WhatsApp: ' + wa.slice(0, 60) + '…');
const row = vm.runInContext(`affiliateExportRow(store.affiliates[0])`, globalContext);
if (!('Prob. 3 meses %' in row)) throw new Error('FALLO: fila de exportación sin probabilidad');
const cardHtml = vm.runInContext('renderForecastModelCard(true)', globalContext);
if (!cardHtml.includes('Precisión real')) throw new Error('FALLO: tarjeta de precisión real');
console.log('     ✅ Exportación y tarjeta de precisión real OK');

// 10. Dashboard analítico (series de red + pronóstico)
console.log('  📊 Verificando dashboard analítico...');
store.network = datasetJson.network;
if (!store.network || store.network.months.length !== 12) throw new Error('FALLO: el dataset no trae la serie de red de 12 meses');
const dashHtml = vm.runInContext('renderDashboard()', globalContext);
for (const needle of ['Afiliados activos', 'Cierran rango este mes', 'Probabilidad de avanzar', 'Rotación mensual', 'Rangos de los afiliados activos']) {
  if (!dashHtml.includes(needle)) throw new Error(`FALLO: dashboard sin "${needle}"`);
}
if (dashHtml.includes('Madurez Mensual') || dashHtml.includes('Cumplimiento VP por Rango')) throw new Error('FALLO: quedaron gráficas antiguas en el dashboard');
if (/NaN|undefined/.test(dashHtml)) throw new Error('FALLO: el dashboard contiene NaN/undefined');
for (const m of ['active', 'vp', 'advances', 'retention']) {
  vm.runInContext(`DB.metric = '${m}'`, globalContext);
  const svg = vm.runInContext('dbTrendSvg()', globalContext);
  if (!svg.includes('<svg') || /NaN/.test(svg)) throw new Error(`FALLO: gráfica ${m}`);
}
console.log(`     ✅ Dashboard renderizado (${dashHtml.length} chars), 4 métricas de tendencia OK`);

// 11. Configuración + toggle de textos explicativos
const settingsHtml = vm.runInContext('renderSettingsPage()', globalContext);
if (!settingsHtml.includes('Configuración') || !settingsHtml.includes('toggleStatExplanations')) throw new Error('FALLO: renderSettingsPage()');
vm.runInContext('toggleStatExplanations(false)', globalContext);
if (!document.documentElement.classList.contains('hide-stat-explanations')) throw new Error('FALLO: hide-stat-explanations no activado');
if (vm.runInContext("dbSrc('kpis')", globalContext) !== '') throw new Error('FALLO: dbSrc debe ocultar el texto cuando showStatExplanations=false');
vm.runInContext('toggleStatExplanations(true)', globalContext);
if (document.documentElement.classList.contains('hide-stat-explanations')) throw new Error('FALLO: hide-stat-explanations no desactivado');
if (!vm.runInContext("dbSrc('kpis')", globalContext).includes('db-src')) throw new Error('FALLO: dbSrc no volvió a mostrarse');
console.log('     ✅ Configuración + toggle de explicaciones OK');

// 12. Índice rápido _q, retención temprana (0 VP con racha) y grid lateral de Importar
const indexedSample = store.affiliates.slice(0, 20).every(a => typeof a._q === 'string' && a._q.includes(String(a.id).toLowerCase()));
if (!indexedSample) throw new Error('FALLO: falta índice de búsqueda _q precalculado en store.affiliates');

// Retención temprana: inTargetReport && vp === 0 && streak >= 3
const hasZeroVpTask = vm.runInContext(`(() => {
  const sample = store.affiliates.find(a => a.inTargetReport && (a.vp || 0) === 0 && a.churn && a.churn.streak >= 3);
  if (sample) return computeTodayTasks().some(t => t.type === 'early_retention' && t.aff.id === sample.id);
  const mock = { id: 'T_ZERO_VP', name: 'Test Streak', rankId: 'builder', highestRank: 'builder', vp: 0, lp3: 500, ov: 500, inTargetReport: true, history: [{ month: '2026-11', vp: 120 }], churn: { risk: 55, avgVP3: 150, streak: 4, secured: false }, advancementEval: { eligible: false }, forecast: { eligible: false } };
  store.affiliates.unshift(mock);
  const ok = computeTodayTasks().some(t => t.type === 'early_retention' && t.aff.id === 'T_ZERO_VP');
  store.affiliates.shift();
  return ok;
})()`, globalContext);
if (!hasZeroVpTask) throw new Error('FALLO: no se detectó tarea early_retention para afiliado 0 VP con racha >= 3');

const importHtml = vm.runInContext('renderImportPage()', globalContext);
if (!importHtml.includes('import-hero-grid') || !importHtml.includes('iaDrop') || !importHtml.includes('serverProcessStatus')) {
  throw new Error('FALLO: falta grid lateral de importación y progreso');
}
console.log('     ✅ Índice rápido _q + retención temprana 0 VP + Import grid OK');

console.log('\n✨ ¡TODAS LAS PRUEBAS PASARON EXITOSAMENTE!');
