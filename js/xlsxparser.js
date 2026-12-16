/**
 * xlsxparser.js — 4Life Predict Intelligence Hub
 * Parser completo para los dos reportes 4Life Colombia:
 *   1. Distributor Performance (.xlsb / .xlsx) — datos históricos mensuales
 *   2. Target Report / Who is Close (.xls / .xlsx) — snapshot mes actual
 *
 * Requiere SheetJS (xlsx.full.min.js) cargado antes de este archivo.
 * Columnas confirmadas inspeccionando los archivos reales del usuario.
 */

'use strict';

/* ═══════════════════════════════════════════════════════════════════════════
   CONSTANTES Y MAPPINGS
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Convierte texto de rango 4Life → rankId interno del sistema.
 * Acepta variantes en inglés y español.
 */
const RANK_NAME_MAP = {
  // Inglés (como viene en los reportes)
  'affiliate':          'affiliate',
  'preferred customer': 'preferred_customer',
  'gold':               'gold',
  'gold elite':         'gold_elite',
  'platinum':           'platinum',
  'platinum elite':     'platinum_elite',
  'diamond':            'diamond',
  'diamond elite':      'diamond_elite',
  'presidential':       'presidential',
  'presidential elite': 'presidential_elite',
  'bronze':             'bronze',
  'bronze elite':       'bronze_elite',
  'silver':             'silver',
  'silver elite':       'silver_elite',
  // Español
  'afiliado':           'affiliate',
  'oro':                'gold',
  'oro elite':          'gold_elite',
  'platino':            'platinum',
  'platino elite':      'platinum_elite',
  'diamante':           'diamond',
  'diamante elite':     'diamond_elite',
  'presidencial':       'presidential',
  'presidencial elite': 'presidential_elite',
  'bronce':             'bronze',
  'bronce elite':       'bronze_elite',
  'plata':              'silver',
  'plata elite':        'silver_elite',
};

/**
 * Convierte serial de fecha Excel → "YYYY-MM"
 * Usa UTC para evitar desfase por timezone.
 * Excel: epoch = 30-dic-1899 (incluye el bug del año 1900 bisiesto).
 */
function excelSerialToMonthKey(serial) {
  if (!serial || isNaN(serial)) return null;
  const ms = Date.UTC(1899, 11, 30) + Math.floor(Number(serial)) * 86400000;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Convierte serial de fecha Excel → "YYYY-MM-DD"
 * Usa UTC para evitar desfase por timezone.
 */
function excelSerialToDate(serial) {
  if (!serial || isNaN(serial)) return null;
  const ms = Date.UTC(1899, 11, 30) + Math.floor(Number(serial)) * 86400000;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dy = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${dy}`;
}

/**
 * Normaliza texto de rango → rankId interno.
 */
function normalizeRankText(txt) {
  if (!txt) return 'affiliate';
  const key = String(txt).trim().toLowerCase();
  return RANK_NAME_MAP[key] || 'affiliate';
}

/**
 * Normaliza un ID de afiliado a string limpio.
 */
function normalizeId(val) {
  if (val === null || val === undefined || val === '') return null;
  // Viene como número flotante desde SheetJS (ej: 6407576.0)
  return String(Math.round(Number(val)));
}

/**
 * Número seguro (evita NaN).
 */
function safeNum(val) {
  const n = Number(val);
  return isNaN(n) ? 0 : n;
}

/* ═══════════════════════════════════════════════════════════════════════════
   DETECTOR DE TIPO DE REPORTE
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Dado un workbook SheetJS, detecta si es Distributor Performance o Target Report.
 * Retorna: 'distributor_performance' | 'target_report' | 'unknown'
 */
function detectReportType(workbook) {
  try {
    const sheetName = workbook.SheetNames[0];
    const ws = workbook.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

    // Buscar en las primeras 10 filas algún indicador clave
    for (let i = 0; i < Math.min(10, raw.length); i++) {
      const row = raw[i].map(v => String(v).trim().toLowerCase());
      const rowStr = row.join(' ');

      if (rowStr.includes('distributor performance')) return 'distributor_performance';
      if (rowStr.includes('who is close') || rowStr.includes('target report')) return 'target_report';

      // Por columnas clave únicas de cada reporte
      const hasDistId = row.some(v => v === 'distid');
      const hasLvl3GLP = row.some(v => v === 'lvl3glp');
      const hasPersonalVolume = row.some(v => v.includes('personal volume'));
      const hasEnrollerID = row.some(v => v === 'enroller id' || v === 'enrollerid');

      if (hasPersonalVolume && hasEnrollerID) return 'distributor_performance';
      if (hasDistId && hasLvl3GLP) return 'target_report';
    }
    return 'unknown';
  } catch (e) {
    console.error('[detectReportType]', e);
    return 'unknown';
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   PARSER: TARGET REPORT / WHO IS CLOSE
   ═══════════════════════════════════════════════════════════════════════════
   Estructura confirmada del archivo real:
   - 38 columnas totales
   - Fila 0: encabezados directos
   - 573 filas de datos
   - Fecha en columna LastUpdated (serial Excel)

   Columnas clave:
   Print, View, Drill, DistId, EnglishName, Name, IntlName,
   RankDescription, LastPARDescription, HighRankID, HighRankDescription,
   LP, AccumulatedPGLP, PCLP, FrontLineEnrolled, TotalEnrolled,
   Lvl3GLP, OrgLP, BuildEliteLegs, DiamLegs, DiamEliteLegs, PresLegs,
   BronzeLegs, BronzeEliteLegs, SilverLegs, SilverEliteLegs, GoldLegs,
   GoldEliteLegs, PlatLegs, PlatEliteLegs, Lvl, BillCountry, BillState,
   LastUpdated, Path, MobilePhone, IntlID, G4LDPID
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Parsea Target Report → array de objetos afiliado (snapshot actual).
 * @param {ArrayBuffer} arrayBuffer — contenido binario del archivo
 * @param {string} [forceMonthKey] — "YYYY-MM" a asignar si no se puede derivar de LastUpdated
 * @returns {{ monthKey: string, affiliates: Object[] }}
 */
function parseTargetReport(arrayBuffer, forceMonthKey) {
  const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];

  // sheet_to_json fila 0 = headers, resto = data
  const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  if (raw.length < 2) throw new Error('Target Report vacío o sin datos');

  // Mapear headers → índices
  const headers = raw[0].map(h => String(h).trim());
  const idx = {};
  headers.forEach((h, i) => { idx[h] = i; });

  // Derivar mes del reporte desde primera fila de datos
  let monthKey = forceMonthKey || null;
  if (!monthKey && raw.length > 1) {
    const firstDataRow = raw[1];
    const lastUpdatedVal = firstDataRow[idx['LastUpdated']];
    if (lastUpdatedVal) {
      // Puede venir como serial numérico o como string de fecha
      if (!isNaN(Number(lastUpdatedVal))) {
        monthKey = excelSerialToMonthKey(lastUpdatedVal);
      } else {
        // String tipo "2026-10-15" o "10/15/2026"
        const d = new Date(lastUpdatedVal);
        if (!isNaN(d)) {
          monthKey = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
        }
      }
    }
  }
  if (!monthKey) {
    // Usar mes actual como fallback
    const now = new Date();
    monthKey = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  }

  const affiliates = [];

  for (let r = 1; r < raw.length; r++) {
    const row = raw[r];
    const distId = normalizeId(row[idx['DistId']]);
    if (!distId || distId === '0') continue; // fila vacía/inválida

    const name = String(row[idx['EnglishName']] || row[idx['Name']] || '').trim();
    if (!name) continue;

    // Fecha de LastUpdated
    const lastUpdatedRaw = row[idx['LastUpdated']];
    let lastUpdatedDate = null;
    if (lastUpdatedRaw) {
      if (!isNaN(Number(lastUpdatedRaw))) {
        lastUpdatedDate = excelSerialToDate(lastUpdatedRaw);
      } else {
        const d = new Date(lastUpdatedRaw);
        if (!isNaN(d)) lastUpdatedDate = d.toISOString().split('T')[0];
      }
    }

    // Legs por rango (columnas confirmadas en el archivo real)
    const legsByRank = {
      diamond:          safeNum(row[idx['DiamLegs']]),
      diamond_elite:    safeNum(row[idx['DiamEliteLegs']]),
      presidential:     safeNum(row[idx['PresLegs']]),
      bronze:           safeNum(row[idx['BronzeLegs']]),
      bronze_elite:     safeNum(row[idx['BronzeEliteLegs']]),
      silver:           safeNum(row[idx['SilverLegs']]),
      silver_elite:     safeNum(row[idx['SilverEliteLegs']]),
      gold:             safeNum(row[idx['GoldLegs']]),
      gold_elite:       safeNum(row[idx['GoldEliteLegs']]),
      platinum:         safeNum(row[idx['PlatLegs']]),
      platinum_elite:   safeNum(row[idx['PlatEliteLegs']]),
      build_elite:      safeNum(row[idx['BuildEliteLegs']]),
    };

    // qualifiedLegs = el total de legs activos más relevante
    // Usamos DiamLegs como referencia base (piernas Diamond o más alto)
    const qualifiedLegs = legsByRank.diamond + legsByRank.diamond_elite +
      legsByRank.presidential + legsByRank.bronze + legsByRank.bronze_elite +
      legsByRank.silver + legsByRank.silver_elite + legsByRank.gold +
      legsByRank.gold_elite + legsByRank.platinum + legsByRank.platinum_elite;

    affiliates.push({
      // Identificación
      id: distId,
      name: name,
      department: String(row[idx['BillState']] || '').trim(),
      country: String(row[idx['BillCountry']] || 'COLOMBIA').trim(),
      phone: String(row[idx['MobilePhone']] || '').trim(),

      // Rangos
      rankId:       normalizeRankText(row[idx['RankDescription']]),
      lastPaidRank: normalizeRankText(row[idx['LastPARDescription']]),
      highestRank:  normalizeRankText(row[idx['HighRankDescription']]),

      // Volúmenes actuales del mes
      vp:       safeNum(row[idx['LP']]),            // LP = Life Points = VP personal
      lp3:      safeNum(row[idx['Lvl3GLP']]),       // 3 Level LP
      ov:       safeNum(row[idx['OrgLP']]),          // Organizational LP
      accGLP:   safeNum(row[idx['AccumulatedPGLP']]),
      pcLP:     safeNum(row[idx['PCLP']]),

      // Inscripciones
      enrolled:          safeNum(row[idx['TotalEnrolled']]),
      frontlineEnrolled: safeNum(row[idx['FrontLineEnrolled']]),

      // Legs
      qualifiedLegs: qualifiedLegs,
      legsByRank: legsByRank,

      // Nivel en la organización
      orgLevel: safeNum(row[idx['Lvl']]),

      // Metadata
      lastUpdated: lastUpdatedDate,
      monthKey: monthKey,
      dataSource: 'target_report',

      // Campos requeridos por el engine (se rellenan desde DistPerformance o por defecto)
      sponsorId: null,
      enrollerId: null,
      active: true,
    });
  }

  return { monthKey, affiliates };
}

/* ═══════════════════════════════════════════════════════════════════════════
   PARSER: DISTRIBUTOR PERFORMANCE (.xlsb)
   ═══════════════════════════════════════════════════════════════════════════
   Estructura confirmada del archivo real:
   - 75 columnas
   - Fila 0: título "Distributor Performance"
   - Fila 1: parámetros "COLOMBIA / 202610 / All Distributors"
   - Filas 2-3: vacías
   - Fila 4: secciones → col11:"When Rank Achieved", col23:"Personal Volume",
             col35:"3 Level LP", col47:"Group Volume", col59:"Paid As Rank"
   - Fila 5: encabezados de columna (con fechas como seriales Excel en cols 23-70)
   - Fila 6+: datos de afiliados

   Layout de columnas:
   col0: Distid
   col2: Name
   col6: Name1
   col7: Bill State
   col10: High Rank
   col11-22: When Rank Achieved (Diamond, Diamond Elite, Presidential, Pres Elite,
              Bronze, Bronze Elite, Silver, Silver Elite, Gold, Gold Elite, Platinum, Platinum Elite)
   col23-34: Personal Volume (12 meses, seriales Excel como header)
   col35-46: 3 Level LP (12 meses)
   col47-58: Group Volume (12 meses)
   col59-70: Paid As Rank (12 meses)
   col71: Enroller ID
   col72: Enroller Name
   col73: Sponsor ID
   col74: Sponsor Name
   ═══════════════════════════════════════════════════════════════════════════ */

// Columnas fijas de Distributor Performance
const DP_COL = {
  DIST_ID:          0,
  NAME:             2,
  NAME1:            6,
  BILL_STATE:       7,
  HIGH_RANK:        10,
  // Rank achieved dates: cols 11..22
  RANK_DATES_START: 11,
  RANK_DATES_END:   22,
  // Monthly sections (cols 23..70, 12 meses cada una)
  VP_START:         23,  // Personal Volume
  LP3_START:        35,  // 3 Level LP
  OV_START:         47,  // Group Volume
  PAR_START:        59,  // Paid As Rank
  MONTH_COUNT:      12,
  // Sponsor / Enroller
  ENROLLER_ID:      71,
  ENROLLER_NAME:    72,
  SPONSOR_ID:       73,
  SPONSOR_NAME:     74,
};

// Nombres de rango para columnas 11..22 (en orden)
const DP_RANK_DATE_NAMES = [
  'diamond', 'diamond_elite', 'presidential', 'presidential_elite',
  'bronze', 'bronze_elite', 'silver', 'silver_elite',
  'gold', 'gold_elite', 'platinum', 'platinum_elite'
];

/**
 * Parsea Distributor Performance → datos históricos mensuales por afiliado.
 * @param {ArrayBuffer} arrayBuffer
 * @returns {{ months: string[], affiliateHistory: Object[] }}
 *   affiliateHistory: array de afiliados, cada uno con campo `monthlyHistory` array de {monthKey, vp, lp3, ov, paidRank}
 */
function parseDistributorPerformance(arrayBuffer) {
  const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array', cellDates: false });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];

  // Obtener array crudo (sin parse de headers ya que el layout es complejo)
  const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

  // Encontrar fila de headers de columna (fila 5 en el archivo real, buscamos "Distid")
  let headerRow = -1;
  let dataStartRow = -1;
  for (let i = 0; i < Math.min(15, raw.length); i++) {
    const row = raw[i];
    if (!row) continue;
    const val = String(row[DP_COL.DIST_ID] || '').trim().toLowerCase();
    if (val === 'distid') {
      headerRow = i;
      dataStartRow = i + 1;
      break;
    }
  }

  if (headerRow === -1) {
    throw new Error('No se encontró la fila de encabezados en Distributor Performance (buscando "Distid" en columna 0)');
  }

  // Extraer las fechas de los 12 meses (están en la fila de encabezado, cols 23..34, como seriales Excel)
  const headerRowData = raw[headerRow];
  const months = [];
  for (let c = DP_COL.VP_START; c < DP_COL.VP_START + DP_COL.MONTH_COUNT; c++) {
    const serial = headerRowData[c];
    const mk = excelSerialToMonthKey(serial);
    months.push(mk || `mes_${c - DP_COL.VP_START + 1}`);
  }

  // Fila de secciones (fila 4 en el archivo, headerRow - 1)
  // months ya están derivados de la fila 5

  const affiliateHistory = [];

  for (let r = dataStartRow; r < raw.length; r++) {
    const row = raw[r];
    if (!row) continue;
    const distId = normalizeId(row[DP_COL.DIST_ID]);
    if (!distId || distId === '0') continue;

    const name = String(row[DP_COL.NAME] || row[DP_COL.NAME1] || '').trim();
    if (!name) continue;

    // Fechas en que alcanzó cada rango (seriales Excel → fechas ISO)
    const rankAchievedDates = {};
    for (let ri = 0; ri < DP_RANK_DATE_NAMES.length; ri++) {
      const col = DP_COL.RANK_DATES_START + ri;
      const serial = row[col];
      if (serial && !isNaN(Number(serial))) {
        rankAchievedDates[DP_RANK_DATE_NAMES[ri]] = excelSerialToDate(serial);
      }
    }

    // Historial mensual (VP, LP3, OV, PaidRank) × 12 meses
    const monthlyHistory = [];
    for (let m = 0; m < DP_COL.MONTH_COUNT; m++) {
      const vpVal  = row[DP_COL.VP_START  + m];
      const lp3Val = row[DP_COL.LP3_START + m];
      const ovVal  = row[DP_COL.OV_START  + m];
      const parVal = row[DP_COL.PAR_START + m];

      // Incluir mes solo si tiene algún dato
      const vp  = safeNum(vpVal);
      const lp3 = safeNum(lp3Val);
      const ov  = safeNum(ovVal);
      const paidRank = parVal ? normalizeRankText(parVal) : null;

      if (vp > 0 || lp3 > 0 || ov > 0 || paidRank) {
        monthlyHistory.push({
          monthKey: months[m],
          vp,
          lp3,
          ov,
          paidRank,
        });
      }
    }

    affiliateHistory.push({
      id: distId,
      name: name,
      department: String(row[DP_COL.BILL_STATE] || '').trim(),
      highestRank: normalizeRankText(row[DP_COL.HIGH_RANK]),
      rankAchievedDates,
      enrollerId: normalizeId(row[DP_COL.ENROLLER_ID]),
      enrollerName: String(row[DP_COL.ENROLLER_NAME] || '').trim(),
      sponsorId: normalizeId(row[DP_COL.SPONSOR_ID]),
      sponsorName: String(row[DP_COL.SPONSOR_NAME] || '').trim(),
      monthlyHistory,
      dataSource: 'distributor_performance',
    });
  }

  return { months, affiliateHistory };
}

/* ═══════════════════════════════════════════════════════════════════════════
   IMPORTADOR AL DataStore
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Importa Target Report al DataStore.
 * Actualiza affiliates[] y monthlyData[monthKey] con datos reales.
 */
function importTargetReportToStore(store, arrayBuffer, forceMonthKey) {
  const { monthKey, affiliates } = parseTargetReport(arrayBuffer, forceMonthKey);

  // Merge con afiliados existentes (preservar campos que solo están en DistPerformance)
  const existingMap = {};
  store.affiliates.forEach(a => { existingMap[a.id] = a; });

  affiliates.forEach(a => {
    const existing = existingMap[a.id];
    if (existing) {
      // Actualizar campos del Target Report en el afiliado existente
      Object.assign(existing, {
        name:              a.name || existing.name,
        department:        a.department || existing.department,
        country:           a.country || existing.country,
        phone:             a.phone || existing.phone,
        rankId:            a.rankId,
        lastPaidRank:      a.lastPaidRank,
        highestRank:       a.highestRank || existing.highestRank,
        vp:                a.vp,
        lp3:               a.lp3,
        ov:                a.ov,
        enrolled:          a.enrolled,
        frontlineEnrolled: a.frontlineEnrolled,
        qualifiedLegs:     a.qualifiedLegs,
        legsByRank:        a.legsByRank,
        orgLevel:          a.orgLevel,
        active:            a.vp > 0 || a.lp3 > 0,
        lastUpdated:       a.lastUpdated,
      });
    } else {
      // Nuevo afiliado
      store.affiliates.push({
        ...a,
        active: a.vp > 0 || a.lp3 > 0,
        createdAt: new Date().toISOString(),
      });
    }
  });

  // Guardar snapshot en monthlyData
  if (!store.monthlyData) store.monthlyData = {};
  store.monthlyData[monthKey] = {
    source: 'target_report',
    importedAt: new Date().toISOString(),
    affiliateCount: affiliates.length,
    affiliates: affiliates.map(a => ({
      id: a.id,
      rankId: a.rankId,
      lastPaidRank: a.lastPaidRank,
      vp: a.vp,
      lp3: a.lp3,
      ov: a.ov,
      enrolled: a.enrolled,
      qualifiedLegs: a.qualifiedLegs,
      legsByRank: a.legsByRank,
    })),
  };

  store.save();
  return { monthKey, count: affiliates.length };
}

/**
 * Importa Distributor Performance al DataStore.
 * Enriquece affiliates[] con historial mensual, sponsorId y enrollerId.
 */
function importDistributorPerformanceToStore(store, arrayBuffer) {
  const { months, affiliateHistory } = parseDistributorPerformance(arrayBuffer);

  const existingMap = {};
  store.affiliates.forEach(a => { existingMap[a.id] = a; });

  let newCount = 0;
  let updatedCount = 0;

  affiliateHistory.forEach(hist => {
    let aff = existingMap[hist.id];

    if (!aff) {
      // Crear afiliado nuevo desde datos históricos
      aff = {
        id: hist.id,
        name: hist.name,
        department: hist.department,
        country: 'COLOMBIA',
        highestRank: hist.highestRank,
        rankId: hist.highestRank, // mejor estimación disponible
        lastPaidRank: hist.highestRank,
        vp: 0, lp3: 0, ov: 0,
        enrolled: 0,
        frontlineEnrolled: 0,
        qualifiedLegs: 0,
        legsByRank: {},
        active: false,
        sponsorId: hist.sponsorId,
        enrollerId: hist.enrollerId,
        rankAchievedDates: hist.rankAchievedDates,
        createdAt: new Date().toISOString(),
        dataSource: 'distributor_performance',
      };
      store.affiliates.push(aff);
      existingMap[aff.id] = aff;
      newCount++;
    } else {
      // Enriquecer afiliado existente
      if (hist.sponsorId && !aff.sponsorId) aff.sponsorId = hist.sponsorId;
      if (hist.enrollerId && !aff.enrollerId) aff.enrollerId = hist.enrollerId;
      if (!aff.rankAchievedDates) aff.rankAchievedDates = {};
      Object.assign(aff.rankAchievedDates, hist.rankAchievedDates);
      if (hist.highestRank && hist.highestRank !== 'affiliate') {
        aff.highestRank = hist.highestRank;
      }
      updatedCount++;
    }

    // Guardar historial mensual en monthlyData
    if (!store.monthlyData) store.monthlyData = {};
    hist.monthlyHistory.forEach(mh => {
      if (!store.monthlyData[mh.monthKey]) {
        store.monthlyData[mh.monthKey] = {
          source: 'distributor_performance',
          importedAt: new Date().toISOString(),
          affiliates: [],
        };
      }
      // Actualizar o agregar registro del afiliado en ese mes
      const monthSnap = store.monthlyData[mh.monthKey];
      let existing = (monthSnap.affiliates || []).find(x => x.id === hist.id);
      if (existing) {
        Object.assign(existing, { vp: mh.vp, lp3: mh.lp3, ov: mh.ov, paidRank: mh.paidRank });
      } else {
        if (!monthSnap.affiliates) monthSnap.affiliates = [];
        monthSnap.affiliates.push({
          id: hist.id,
          vp: mh.vp,
          lp3: mh.lp3,
          ov: mh.ov,
          paidRank: mh.paidRank,
        });
      }
    });
  });

  store.save();
  return { months, newCount, updatedCount, totalProcessed: affiliateHistory.length };
}

/* ═══════════════════════════════════════════════════════════════════════════
   ENTRADA PRINCIPAL: Leer archivo y detectar tipo automáticamente
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Lee un archivo Excel (FileList item o File) y lo importa al DataStore.
 * Detecta automáticamente el tipo de reporte.
 * @param {File} file
 * @param {DataStore} store
 * @param {function} onProgress (message, type) — callback de progreso
 * @returns {Promise<{type: string, result: Object}>}
 */
async function importExcelFile(file, store, onProgress) {
  onProgress = onProgress || (() => {});

  onProgress(`📂 Leyendo archivo: ${file.name}…`, 'info');

  const arrayBuffer = await file.arrayBuffer();

  onProgress('🔍 Detectando tipo de reporte…', 'info');

  // Leer workbook solo para detectar tipo (sin procesar todos los datos)
  let detectedType;
  try {
    const wbForDetect = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array', sheetRows: 10 });
    detectedType = detectReportType(wbForDetect);
  } catch (e) {
    throw new Error(`No se pudo leer el archivo Excel: ${e.message}`);
  }

  if (detectedType === 'unknown') {
    // Intentar detectar por nombre de archivo
    const fname = file.name.toLowerCase();
    if (fname.includes('distributor') || fname.includes('performance') || fname.includes('.xlsb')) {
      detectedType = 'distributor_performance';
    } else if (fname.includes('target') || fname.includes('close')) {
      detectedType = 'target_report';
    } else {
      throw new Error(
        'No se pudo detectar el tipo de reporte automáticamente. ' +
        'Asegúrate de cargar "Distributor Performance" o "Target Report / Who is Close".'
      );
    }
  }

  let result;

  if (detectedType === 'target_report') {
    onProgress('🎯 Procesando Target Report / Who is Close…', 'info');
    result = importTargetReportToStore(store, arrayBuffer);
    onProgress(`✅ Target Report importado: ${result.count} afiliados para ${result.monthKey}`, 'success');
  } else {
    onProgress('📊 Procesando Distributor Performance (puede tomar unos segundos)…', 'info');
    result = importDistributorPerformanceToStore(store, arrayBuffer);
    onProgress(
      `✅ Distributor Performance importado: ${result.totalProcessed} afiliados, ` +
      `${result.newCount} nuevos, ${result.updatedCount} actualizados`, 'success'
    );
  }

  return { type: detectedType, result };
}

/* ═══════════════════════════════════════════════════════════════════════════
   HELPERS DE ANÁLISIS MENSUAL (usados en gráficas)
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Dado un afiliado y el monthlyData del store, construye su serie histórica.
 * Retorna array de {monthKey, vp, lp3, ov, paidRank} ordenado cronológicamente.
 */
function buildAffiliateTrendSeries(affiliateId, monthlyData) {
  const series = [];
  if (!monthlyData) return series;

  const sortedMonths = Object.keys(monthlyData).sort();
  sortedMonths.forEach(mk => {
    const snap = monthlyData[mk];
    if (!snap || !snap.affiliates) return;
    const rec = snap.affiliates.find(a => a.id === affiliateId);
    if (rec) {
      series.push({
        monthKey: mk,
        vp: rec.vp || 0,
        lp3: rec.lp3 || 0,
        ov: rec.ov || 0,
        paidRank: rec.paidRank || null,
      });
    }
  });

  return series;
}

/**
 * Calcula tendencia lineal (pendiente) de una serie de números.
 * Positivo = crecimiento, negativo = caída.
 */
function calcTrend(values) {
  const n = values.length;
  if (n < 2) return 0;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((s, v) => s + v, 0) / n;
  let num = 0, den = 0;
  values.forEach((v, i) => {
    num += (i - meanX) * (v - meanY);
    den += (i - meanX) ** 2;
  });
  return den === 0 ? 0 : num / den;
}

/**
 * Calcula promedio de los últimos N meses de una serie.
 */
function avgLastN(series, n, field) {
  const slice = series.slice(-n);
  if (!slice.length) return 0;
  return slice.reduce((s, m) => s + (m[field] || 0), 0) / slice.length;
}

// Exportar al scope global (vanilla JS, sin módulos)
window.XLSXParser = {
  detectReportType,
  parseTargetReport,
  parseDistributorPerformance,
  importTargetReportToStore,
  importDistributorPerformanceToStore,
  importExcelFile,
  buildAffiliateTrendSeries,
  calcTrend,
  avgLastN,
  excelSerialToMonthKey,
  excelSerialToDate,
  normalizeRankText,
};
