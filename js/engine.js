/* ============================================
   4Life Prediction Engine
   Data Models, Analytics & ML Predictions
   ============================================ */

// ============= TRANSLATIONS =============
const i18n = {
  es: {
    // Navigation
    dashboard: 'Dashboard',
    affiliates: 'Afiliados',
    leaders: 'Matriculadores',
    predictions: 'Predicciones',
    importData: 'Importar Datos',
    settings: 'Configuración',
    emailGenerator: 'Generador de Emails',

    // Dashboard
    greeting: 'Buenos días',
    greetingAfternoon: 'Buenas tardes',
    greetingEvening: 'Buenas noches',
    dashboardSubtitle: 'Monitorea el comportamiento mensual en 4Life (Tu Proyecto de Vida) y detecta quién está listo para avanzar.',
    totalAffiliates: 'Total Afiliados',
    readyToAdvance: 'Listos para Avanzar',
    closeToProm: 'Cerca de Promoción',
    activeThisMonth: 'Activos este Mes',
    vsLastMonth: 'vs mes anterior',
    increased: 'Aumentó',
    decreased: 'Disminuyó',
    growthTrend: 'Tendencia de Crecimiento',
    growthTrendSub: 'Evolución mensual de la red (LP 3 Niveles y activos)',
    rankProgression: 'Distribución por Rango',
    rankProgressionSub: 'Rangos vigentes 4Life',
    readinessChart: 'Madurez Mensual de Red',
    readinessChartSub: 'Segmentación de afiliados por probabilidad de avance',
    topOpportunities: 'Afiliados en Seguimiento',
    topOpportunitiesSub: 'Tendencia 3 Niveles (LP) y probabilidad IA',
    avgLpMetric: 'LP Prom. (3N)',
    activeMetric: 'Activos VP',
    readyMetric: 'Listos',

    // Table Headers & Metrics (Real 4Life Colombia / Life Rewards Plan)
    name: 'Nombre',
    currentRank: 'Rango Actual',
    nextRank: 'Próximo Rango',
    progress: 'Progreso',
    predictionScore: 'Probabilidad',
    trend: 'Tendencia',
    leader: 'Matriculador',
    enroller: 'Matriculador',
    enrollerName: 'Matriculador',
    status: 'Estado',
    action: 'Acción',
    vp: 'VP',
    vpFull: 'VP (Volumen Principal)',
    lp3: 'LP (3 Niveles)',
    lp3Short: 'LP 3N',
    ov: 'OV',
    ovFull: 'OV (Vol. Organizacional)',
    enrolled: 'Inscritos',
    enrolledFull: 'Inscritos Totales (100+ VP)',
    legs: 'Piernas',
    legsFull: 'Piernas Calificadas',

    // Status
    onTrack: 'En camino',
    atRisk: 'En riesgo',
    stalled: 'Estancado',
    promoted: 'Listo / Califica',
    newAffiliate: 'Nuevo',

    // Predictions
    aiInsightTitle: 'Insight Predictivo IA · Plan Tu Proyecto de Vida',
    aiInsightDesc: 'Con {months} meses de historial analizado, la IA detectó {count} afiliados listos para calificar al siguiente rango y {closeCount} muy cerca de lograrlo.',
    predictionConfidence: 'Confianza del modelo',
    confLevel_high: 'ALTA',
    confLevel_medium: 'MEDIA',
    confLevel_low: 'BAJA',
    confLevel_none: 'INICIAL',
    lowConfidence: 'El motor necesita más datos históricos (3+ meses) para afinar su precisión.',
    medConfidence: 'Precisión moderada. Con 6+ meses la IA alcanza su máxima exactitud.',
    highConfidence: 'Alta confianza. Patrones consistentes de VP, LP 3 Niveles y duplicación detectados.',
    highProb: 'Alta Probabilidad',
    medProb: 'Probabilidad Media',
    lowProb: 'En Seguimiento / Baja',

    // Import
    importTitle: 'Importar Datos Mensuales',
    importSubtitle: 'Sube tu archivo mensual de 4Life (VP, LP 3 Niveles, OV, Inscritos, Piernas) para actualizar predicciones.',
    dragDrop: 'Arrastra y suelta tu archivo aquí',
    orClickBrowse: 'o haz clic para seleccionar',
    supportedFormats: 'Formatos soportados: .csv (delimitado por comas o punto y coma)',
    downloadTemplate: 'Descargar Plantilla',
    templateDesc: 'Descarga la plantilla CSV compatible con Excel con las columnas oficiales del plan 4Life.',
    importHistory: 'Historial de Importaciones',

    // Detail View
    viewProfile: 'Ver Perfil',
    affiliateDetail: 'Detalle del Afiliado',
    monthlyProgress: 'Evolución Mensual',
    rankRequirements: 'Requisitos para Próximo Rango',
    activityHistory: 'Historial de Actividad',
    met: 'Cumplido',
    notMet: 'Pendiente',
    close: 'Cerca',

    // 4Life Programs & Bonuses
    builderBonusTitle: 'Bono Constructor ("Yo y Mis 3/9/27")',
    builderBonusQualified: 'Calificado — ≥100 VP · 3 inscritos frontales · ≥600 LP 3N',
    builderBonusClose: 'Cerca del bono base: requiere 100 VP, 3 inscritos y 600 LP 3N',
    rapidRewardsNote: 'Recompensas Rápidas: 25% en primera orden de nuevos Clientes Preferentes',
    loyaltyActive: 'Activo (≥100 VP)',
    loyaltyInactive: 'Inactivo (<100 VP)',
    rankGuideTitle: 'Guía Oficial de Rangos 4Life (Tu Proyecto de Vida)',
    rankGuideSub: 'Requisitos mensuales oficiales: VP (Volumen Principal), Inscritos activos, LP en 3 Niveles, OV (Volumen Organizacional) y Piernas.',

    // Leaders & Organization Tree
    leaderNetwork: 'Red del Matriculador',
    affiliatesInNetwork: 'afiliados en la red',
    opportunitiesDetected: 'oportunidades detectadas',
    networkOverview: 'Vista general de la red',
    copyReport: 'Copiar Reporte para Matriculador',
    reportCopied: 'Reporte copiado al portapapeles para enviar al matriculador',
    organization: 'Organización',
    orgTitle: 'Estructura de Red 4Life',
    orgSubtitle: 'Visualiza tu línea ascendente, frontalidad, piernas, volumen de 3 niveles (N1–N3) y cumplimiento en tiempo real.',
    focusOn: 'Enfocar vista como (TÚ)',
    upline: 'Línea Ascendente',
    sponsor: 'Patrocinador',
    youBadge: 'TÚ',
    frontline: 'Inscritos Frontales (100+ VP)',
    legLabel: 'Pierna',
    threeLevelVol: 'Volumen de Tres Niveles',
    downline: 'Línea Descendente',
    levelPrefix: 'Nivel',
    deepLevelsLabel: 'Nivel 4+ · Profundidad Organizacional (OV)',
    compliant: 'Cumple (≥100 VP)',
    nonCompliant: 'No cumple (<100 VP)',
    viewOrgChart: 'Ver Organigrama',
    focusHere: 'Enfocar como TÚ',
    viewProfileShort: 'Ficha',
    membersComplying: 'cumplen VP',
    highestRankInLeg: 'Rango máx.',
    legVolume: 'OV Pierna',
    threeLevelTeamSum: 'Volumen 3 Niveles (Red)',
    noDownlineYet: 'Este afiliado aún no tiene línea descendente registrada. Haz clic en su patrocinador arriba para subir en la red.',
    estimatedPlacementNote: 'Nota: Algunos nodos solo tenían nivel sin patrocinador directo; agrega la columna sponsor_id en tu CSV para ubicación exacta por pierna.',
    filterAll: 'Todos',
    filterComplying: 'Cumplen VP ≥ 100',
    filterNotComplying: 'Faltantes / Riesgo',
    filterAtRisk: 'Faltantes / Riesgo',
    filterReady: 'Listos para Avanzar',

    // Advanced Analytics & Predictions
    healthScore: 'Salud Integral de Red',
    healthScoreSub: 'Índice ponderado de cumplimiento, retención y avance IA',
    retentionRate: 'Retención de Lealtad (2+ meses)',
    avgVP: 'VP Promedio Activos',
    duplicationRate: 'Duplicación Frontal',
    etaTitle: 'Tiempo Estimado (ETA)',
    etaThisMonth: '¡Califica este mes!',
    etaOneMonth: 'En ~1 mes',
    etaTwoMonths: 'En ~2 meses',
    etaThreeMonths: 'En 3+ meses',
    actionPlan: 'Plan de Acción Prescriptivo IA',
    churnRiskTitle: 'Radares de Alerta y Retención',
    churnRiskDesc: 'Afiliados con baja en volumen que requieren llamada estratégica',
    strategicInsights: 'Recomendaciones Estratégicas de la IA',
    builderBonusPool: 'Fondo Bono Constructor Proyectado (COP)',
    tier1: 'Nivel 1 — Yo y mis 3 ($120.000 COP)',
    tier2: 'Nivel 2 — Yo y mis 9 ($480.000 COP)',
    tier3: 'Nivel 3 — Yo y mis 27 ($1.920.000 COP)',
    complianceByRank: 'Cumplimiento VP por Rango',
    complianceByRankSub: 'Afiliados con 100+ VP vs pendientes por nivel',
    legBalance: 'Equilibrio de Piernas (OV)',
    viewActionPlan: 'Ver Plan de Acción IA',
    hideActionPlan: 'Ocultar Plan',
    priorityCall: 'Llamada Prioritaria',
    bonusOpportunity: 'Bono en Juego',

    // General
    search: 'Buscar afiliados, ID o matriculador...',
    filter: 'Filtrar',
    export: 'Exportar CSV',
    all: 'Todos',
    close_btn: 'Cerrar',
    save: 'Guardar',
    cancel: 'Cancelar',
    noData: 'Sin Datos Cargados',
    noDataDesc: 'Importa tu archivo mensual o carga los datos demo actualizados para explorar el dashboard.',
    months: 'meses',
    lastUpdated: 'Última actualización',
    of: 'de',
    required: 'requerido',
    current: 'actual',
    lightMode: 'Modo Claro',
    darkMode: 'Modo Oscuro',
    clickToSwitch: 'Clic para cambiar',
    viewAll: 'Ver todos →',

    // Months
    jan: 'Ene', feb: 'Feb', mar: 'Mar', apr: 'Abr',
    may: 'May', jun: 'Jun', jul: 'Jul', aug: 'Ago',
    sep: 'Sep', oct: 'Oct', nov: 'Nov', dec: 'Dic',
  },
  en: {
    dashboard: 'Dashboard',
    affiliates: 'Affiliates',
    leaders: 'Enrollers',
    predictions: 'Predictions',
    importData: 'Import Data',
    settings: 'Settings',
    emailGenerator: 'Email Generator',

    greeting: 'Good morning',
    greetingAfternoon: 'Good afternoon',
    greetingEvening: 'Good evening',
    dashboardSubtitle: 'Monitor monthly 4Life Life Rewards Plan behavior and spot who is ready to advance.',
    totalAffiliates: 'Total Affiliates',
    readyToAdvance: 'Ready to Advance',
    closeToProm: 'Close to Promotion',
    activeThisMonth: 'Active This Month',
    vsLastMonth: 'vs last month',
    increased: 'Increased',
    decreased: 'Decreased',
    growthTrend: 'Growth Trend',
    growthTrendSub: 'Monthly network evolution (3-Level LP & active affiliates)',
    rankProgression: 'Rank Distribution',
    rankProgressionSub: 'Current 4Life career ranks',
    readinessChart: 'Monthly Network Readiness',
    readinessChartSub: 'Affiliate segmentation by advancement probability',
    topOpportunities: 'Affiliates on Radar',
    topOpportunitiesSub: '3-Level LP trend & AI probability',
    avgLpMetric: 'Avg 3-Level LP',
    activeMetric: 'Active PV',
    readyMetric: 'Ready',

    name: 'Name',
    currentRank: 'Current Rank',
    nextRank: 'Next Rank',
    progress: 'Progress',
    predictionScore: 'Probability',
    trend: 'Trend',
    leader: 'Enroller',
    enroller: 'Enroller',
    enrollerName: 'Enroller',
    status: 'Status',
    action: 'Action',
    vp: 'PV',
    vpFull: 'PV (Principal Volume)',
    lp3: '3-Level LP',
    lp3Short: '3-Lvl LP',
    ov: 'OV',
    ovFull: 'OV (Organizational Vol.)',
    enrolled: 'Enrollees',
    enrolledFull: 'Personal Enrollees (100+ PV)',
    legs: 'Legs',
    legsFull: 'Qualified Legs',

    onTrack: 'On Track',
    atRisk: 'At Risk',
    stalled: 'Stalled',
    promoted: 'Ready / Qualifies',
    newAffiliate: 'New',

    aiInsightTitle: 'AI Predictive Insight · Life Rewards Plan',
    aiInsightDesc: 'Based on {months} months of historical data, AI detected {count} affiliates ready to qualify for their next rank and {closeCount} very close.',
    predictionConfidence: 'Model confidence',
    confLevel_high: 'HIGH',
    confLevel_medium: 'MEDIUM',
    confLevel_low: 'LOW',
    confLevel_none: 'STARTER',
    lowConfidence: 'The engine needs more historical data (3+ months) to improve accuracy.',
    medConfidence: 'Moderate precision. At 6+ months AI reaches peak accuracy.',
    highConfidence: 'High confidence. Consistent PV, 3-Level LP, and duplication patterns detected.',
    highProb: 'High Probability',
    medProb: 'Medium Probability',
    lowProb: 'Monitoring / Low',

    importTitle: 'Import Monthly Data',
    importSubtitle: 'Upload your monthly 4Life CSV (PV, 3-Level LP, OV, Enrollees, Legs) to update AI predictions.',
    dragDrop: 'Drag and drop your file here',
    orClickBrowse: 'or click to browse',
    supportedFormats: 'Supported formats: .csv (comma or semicolon separated)',
    downloadTemplate: 'Download Template',
    templateDesc: 'Download the Excel-ready CSV template with official 4Life Life Rewards Plan columns.',
    importHistory: 'Import History',

    viewProfile: 'View Profile',
    affiliateDetail: 'Affiliate Detail',
    monthlyProgress: 'Monthly Evolution',
    rankRequirements: 'Next Rank Requirements',
    activityHistory: 'Activity History',
    met: 'Met',
    notMet: 'Pending',
    close: 'Close',

    builderBonusTitle: 'Builder Bonus ("You and Your 3/9/27")',
    builderBonusQualified: 'Qualified — ≥100 PV · 3 frontline enrollees · ≥600 3-Level LP',
    builderBonusClose: 'Near base bonus: requires 100 PV, 3 enrollees & 600 3-Level LP',
    rapidRewardsNote: 'Rapid Rewards: 25% on first order of new personally enrolled Preferred Customers',
    loyaltyActive: 'Active (≥100 PV)',
    loyaltyInactive: 'Inactive (<100 PV)',
    rankGuideTitle: 'Official 4Life Rank Qualification Guide',
    rankGuideSub: 'Monthly criteria: Principal Volume (PV), Personal Enrollees, 3-Level LP, Organizational Volume (OV), and Qualified Legs.',

    leaderNetwork: 'Enroller Network',
    affiliatesInNetwork: 'affiliates in network',
    opportunitiesDetected: 'opportunities detected',
    networkOverview: 'Network Overview',
    copyReport: 'Copy Enroller Report',
    reportCopied: 'Report copied to clipboard to share with enroller',
    organization: 'Organization',
    orgTitle: '4Life Network Structure',
    orgSubtitle: 'Visualize upline, frontline legs, 3-level volume (L1–L3), downline depth, and real-time qualification status.',
    focusOn: 'Focus view as (YOU)',
    upline: 'Upline',
    sponsor: 'Sponsor',
    youBadge: 'YOU',
    frontline: 'Frontline Enrollees (100+ PV)',
    legLabel: 'Leg',
    threeLevelVol: 'Three-Level Volume',
    downline: 'Downline',
    levelPrefix: 'Level',
    deepLevelsLabel: 'Level 4+ · Deep Organization (OV)',
    compliant: 'Active (≥100 PV)',
    nonCompliant: 'Inactive (<100 PV)',
    viewOrgChart: 'View Org Chart',
    focusHere: 'Focus as YOU',
    viewProfileShort: 'Profile',
    membersComplying: 'active PV',
    highestRankInLeg: 'Top rank',
    legVolume: 'Leg OV',
    threeLevelTeamSum: '3-Level Volume (Tree)',
    noDownlineYet: 'This affiliate has no registered downline yet. Click their sponsor above to move up the tree.',
    estimatedPlacementNote: 'Note: Some rows had level without a direct sponsor_id; include sponsor_id in your CSV for exact leg attribution.',
    filterAll: 'All',
    filterComplying: 'Active PV ≥ 100',
    filterNotComplying: 'Missing / At Risk',
    filterAtRisk: 'Missing / At Risk',
    filterReady: 'Ready to Advance',

    // Advanced Analytics & Predictions
    healthScore: 'Network Health Score',
    healthScoreSub: 'Composite index of qualification, retention, and AI progress',
    retentionRate: 'Loyalty Retention (2+ mos)',
    avgVP: 'Avg Active PV',
    duplicationRate: 'Frontline Duplication',
    etaTitle: 'Estimated ETA',
    etaThisMonth: 'Qualifies this month!',
    etaOneMonth: 'In ~1 month',
    etaTwoMonths: 'In ~2 months',
    etaThreeMonths: 'In 3+ months',
    actionPlan: 'AI Prescriptive Action Plan',
    churnRiskTitle: 'Early Warning & Retention Radar',
    churnRiskDesc: 'Affiliates with volume drops needing urgent strategy follow-up',
    strategicInsights: 'AI Strategic Recommendations',
    builderBonusPool: 'Projected Builder Bonus Pool (COP)',
    tier1: 'Tier 1 — You & your 3 ($120,000 COP)',
    tier2: 'Tier 2 — You & your 9 ($480,000 COP)',
    tier3: 'Tier 3 — You & your 27 ($1,920,000 COP)',
    complianceByRank: 'PV Compliance by Rank',
    complianceByRankSub: 'Members with 100+ PV vs pending per level',
    legBalance: 'Leg Balance (OV)',
    viewActionPlan: 'View AI Action Plan',
    hideActionPlan: 'Hide Plan',
    priorityCall: 'Priority Call',
    bonusOpportunity: 'Bonus in Play',

    search: 'Search affiliates, ID or enroller...',
    filter: 'Filter',
    export: 'Export CSV',
    all: 'All',
    close_btn: 'Close',
    save: 'Save',
    cancel: 'Cancel',
    noData: 'No Data Loaded',
    noDataDesc: 'Import your monthly file or load updated demo data to explore the dashboard.',
    months: 'months',
    lastUpdated: 'Last updated',
    of: 'of',
    required: 'required',
    current: 'current',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    clickToSwitch: 'Click to switch',
    viewAll: 'View all →',

    jan: 'Jan', feb: 'Feb', mar: 'Mar', apr: 'Apr',
    may: 'May', jun: 'Jun', jul: 'Jul', aug: 'Aug',
    sep: 'Sep', oct: 'Oct', nov: 'Nov', dec: 'Dec',
  }
};

// ============= 4LIFE LIFE REWARDS PLAN™ — RANK SYSTEM (UPDATED) =============
// Reflects the expanded 4Life career ranks ("Tu Proyecto de Vida"):
// Associate, Builder / Builder Elite, Diamond / Diamond Elite,
// Presidential / Presidential Elite, Bronze / Bronze Elite,
// Silver / Silver Elite, Gold / Gold Elite, Platinum / Platinum Elite
const RANKS = [
  {
    id: 'affiliate',
    name: { es: 'Afiliado', en: 'Affiliate' },
    level: 0,
    color: '#8E95AC',
    icon: '🌱',
    requirements: { vp: 0, lp3: 0, ov: 0, enrolled: 0, frontlineEnrolled: 0, legs: 0, legRank: null }
  },
  {
    id: 'associate',
    name: { es: 'Asociado', en: 'Associate' },
    level: 1,
    color: '#06D6B8',
    icon: '⭐',
    requirements: { vp: 100, lp3: 0, ov: 0, enrolled: 1, frontlineEnrolled: 1, legs: 0, legRank: null, notes: 'No existe requisito de VP para matriculados en Asociado' }
  },
  {
    id: 'builder',
    name: { es: 'Constructor', en: 'Builder' },
    level: 2,
    color: '#3B82F6',
    icon: '🔨',
    requirements: { vp: 100, lp3: 0, ov: 0, enrolled: 3, frontlineEnrolled: 3, legs: 0, legRank: null, notes: 'Al menos mitad en línea frontal' }
  },
  {
    id: 'builder_elite',
    name: { es: 'Constructor Élite', en: 'Builder Elite' },
    level: 3,
    color: '#2563EB',
    icon: '⚡',
    requirements: { vp: 100, lp3: 1000, ov: 0, enrolled: 3, frontlineEnrolled: 3, legs: 0, legRank: null, notes: 'Al menos mitad en línea frontal' }
  },
  {
    id: 'diamond',
    name: { es: 'Diamante', en: 'Diamond' },
    level: 4,
    color: '#0EA5E9',
    icon: '💎',
    requirements: { vp: 100, lp3: 3000, ov: 0, enrolled: 6, frontlineEnrolled: 3, legs: 0, legRank: null, notes: 'Al menos mitad en línea frontal' }
  },
  {
    id: 'diamond_elite',
    name: { es: 'Diamante Élite', en: 'Diamond Elite' },
    level: 5,
    color: '#0284C7',
    icon: '💠',
    requirements: { vp: 100, lp3: 5000, ov: 0, enrolled: 6, frontlineEnrolled: 3, legs: 2, legRank: 'builder_elite', notes: '2 piernas Constructor Élite' }
  },
  {
    id: 'presidential',
    name: { es: 'Presidencial', en: 'Presidential' },
    level: 6,
    color: '#7C5CFF',
    icon: '👑',
    requirements: { vp: 100, lp3: 10000, ov: 0, enrolled: 8, frontlineEnrolled: 4, legs: 2, legRank: 'diamond', notes: '2 piernas Diamante' }
  },
  {
    id: 'presidential_elite',
    name: { es: 'Presidencial Élite', en: 'Presidential Elite' },
    level: 7,
    color: '#5B21B6',
    icon: '🔱',
    requirements: { vp: 100, lp3: 15000, ov: 0, enrolled: 8, frontlineEnrolled: 4, legs: 2, legRank: 'diamond_elite', notes: '2 piernas Diamante Élite' }
  },
  {
    id: 'bronze',
    name: { es: 'Bronce', en: 'Bronze' },
    level: 8,
    color: '#D97706',
    icon: '🥉',
    requirements: { vp: 100, lp3: 20000, ov: 0, enrolled: 10, frontlineEnrolled: 5, legs: 2, legRank: 'presidential', notes: '2 piernas Presidencial' }
  },
  {
    id: 'bronze_elite',
    name: { es: 'Bronce Élite', en: 'Bronze Elite' },
    level: 9,
    color: '#B45309',
    icon: '🛡️',
    requirements: { vp: 100, lp3: 20000, ov: 50000, enrolled: 10, frontlineEnrolled: 5, legs: 3, legRank: 'presidential', notes: '3 piernas Presidencial' }
  },
  {
    id: 'silver',
    name: { es: 'Plata', en: 'Silver' },
    level: 10,
    color: '#64748B',
    icon: '🥈',
    requirements: { vp: 100, lp3: 20000, ov: 100000, enrolled: 10, frontlineEnrolled: 5, legs: 3, legRank: 'presidential_elite', notes: '3 piernas Presidencial Élite' }
  },
  {
    id: 'silver_elite',
    name: { es: 'Plata Élite', en: 'Silver Elite' },
    level: 11,
    color: '#475569',
    icon: '⚔️',
    requirements: { vp: 100, lp3: 20000, ov: 175000, enrolled: 10, frontlineEnrolled: 5, legs: 3, legRank: 'bronze', notes: '3 piernas Bronce' }
  },
  {
    id: 'gold',
    name: { es: 'Oro', en: 'Gold' },
    level: 12,
    color: '#EAB308',
    icon: '🥇',
    requirements: { vp: 100, lp3: 20000, ov: 250000, enrolled: 12, frontlineEnrolled: 6, legs: 3, legRank: 'bronze', requiresPrior: 'silver_elite', notes: 'Requiere haber alcanzado Plata Élite antes de Oro' }
  },
  {
    id: 'gold_elite',
    name: { es: 'Oro Élite', en: 'Gold Elite' },
    level: 13,
    color: '#CA8A04',
    icon: '🌟',
    requirements: { vp: 100, lp3: 20000, ov: 500000, enrolled: 12, frontlineEnrolled: 6, legs: 3, legRank: 'silver', notes: '3 piernas Plata' }
  },
  {
    id: 'platinum',
    name: { es: 'Platino', en: 'Platinum' },
    level: 14,
    color: '#EC4899',
    icon: '💍',
    requirements: { vp: 100, lp3: 20000, ov: 1000000, enrolled: 12, frontlineEnrolled: 6, legs: 3, legRank: 'gold', notes: '3 piernas Oro' }
  },
  {
    id: 'platinum_elite',
    name: { es: 'Platino Élite', en: 'Platinum Elite' },
    level: 15,
    color: '#D946EF',
    icon: '👸',
    requirements: { vp: 100, lp3: 20000, ov: 2000000, enrolled: 12, frontlineEnrolled: 6, legs: 3, legRank: 'gold_elite', notes: '3 piernas Oro Élite' }
  }
];

// ───────────── Caché instantáneo en IndexedDB (<100ms al recargar) ─────────────
const _IDB_NAME = '4life_predict_cache';
const _IDB_STORE = 'datasets';

function _idbDatasetKey(countryCode) {
  const cc = countryCode || ((typeof CT !== 'undefined' && CT.code) ? CT.code : 'CO');
  return 'ds_' + cc;
}

function _idbOpen() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(_IDB_STORE)) db.createObjectStore(_IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}

async function _idbGet(key) {
  const db = await _idbOpen();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(_IDB_STORE, 'readonly');
      const req = tx.objectStore(_IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}

function _idbPut(key, value) {
  _idbOpen().then(db => {
    if (!db) return;
    try {
      const tx = db.transaction(_IDB_STORE, 'readwrite');
      tx.objectStore(_IDB_STORE).put(value, key);
    } catch (e) { /* sin espacio o bloqueado: ignorar */ }
  });
}

async function _idbDelete(key) {
  const db = await _idbOpen();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(_IDB_STORE, 'readwrite');
      if (key) tx.objectStore(_IDB_STORE).delete(key);
      else tx.objectStore(_IDB_STORE).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (e) { resolve(false); }
  });
}

// Dataset grande en la nube: se baja en trozos (Vercel no responde más de 4,5 MB por petición) y se une aquí
async function _fetchDatasetParts(info) {
  const parts = await Promise.all(Array.from({ length: info.parts }, async (_, i) => {
    const r = await fetch(`/data/dataset.json?part=${i}&version=${encodeURIComponent(info.version)}`);
    if (!r.ok) throw new Error(`Parte ${i + 1} de ${info.parts} del dataset: HTTP ${r.status}`);
    return r.arrayBuffer();
  }));
  return new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

// Worker de búsqueda en segundo plano (pre-indexa 57k+ afiliados sin bloquear el hilo principal)
let _searchWorker = null;
function _syncSearchWorker(list, version) {
  if (typeof Worker === 'undefined' || typeof window === 'undefined') return;
  try {
    if (!_searchWorker) _searchWorker = new Worker('js/searchworker.js?v=1');
    const rows = new Array(list.length);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      rows[i] = { i, q: a._q || '', r: a.rankId || '', s: a.status || '', l: a.leaderName || '' };
    }
    _searchWorker.postMessage({ type: 'index', version, rows });
  } catch (e) { /* entorno sin Workers */ }
}

// ============= DATA STORE =============
const ENGINE_SCHEMA_VERSION = 4;

class DataStore {
  constructor() {
    this.affiliates = [];
    this.leaders = [];
    this.monthlyData = {}; // { 'YYYY-MM': [...affiliateSnapshots] }
    this.importHistory = [];
    this.predictions = {};
    this.isDemo = false;
    this.load();
  }

  save() {
    try {
      const data = {
        schemaVersion: ENGINE_SCHEMA_VERSION,
        isDemo: this.isDemo,
        isServerDataset: Boolean(this.isServerDataset),
        // Si es dataset de servidor (miles de registros), no saturar localStorage con 45MB
        affiliates: this.isServerDataset ? [] : this.affiliates,
        leaders: this.leaders,
        monthlyData: this.isServerDataset ? {} : this.monthlyData,
        importHistory: this.importHistory,
        predictions: this.isServerDataset ? {} : this.predictions
      };
      localStorage.setItem('4life_data', JSON.stringify(data));
    } catch (e) {
      console.warn('Could not save to localStorage (likely size quota):', e);
    }
  }

  hydrateServerData(data) {
    if (!data) return [];
    if (Array.isArray(data.affiliates)) return data.affiliates;
    if ((data.version || 0) < 7 || !Array.isArray(data.rows)) return [];

    const t = data.tables || {};
    const depts = t.depts || [''];
    const countries = t.countries || [''];
    const ranks = t.ranks || [''];
    const statuses = t.statuses || [''];
    const enrollers = t.enrollers || [['', '']];
    const months = data.monthsTracked || [];
    const activeMonth = data.activeMonth || null;
    const lastClosed = months.length ? months[0] : null;

    return data.rows.map(r => {
      const flags = r[17] || 0;
      const inTarget = (flags & 2) !== 0;
      const enr = enrollers[r[19]] || ['', ''];
      const rkId = ranks[r[5]] || 'affiliate';
      let ev = r[25];
      if (!ev) {
        ev = rkId === 'preferred_customer'
          ? { eligible: false, reason: 'Cliente Preferente sin rango de carrera', nextRankId: null, isReady: false, isClose: false, compliancePct: 0 }
          : { eligible: false, nextRankId: null, isReady: false, isClose: false, compliancePct: 0 };
      }
      let fc = r[26];
      if (typeof fc === 'number') {
        if (fc === 1) fc = { eligible: false, noCurrentData: true, reason: 'Sin datos del mes en curso (no aparece en el Target Report)' };
        else if (fc === 2) fc = { eligible: false, reason: 'Cliente Preferente' };
        else fc = { eligible: false };
      }
      let bb = r[28];
      if (bb === 0 || bb == null) bb = { eligible: false, tier: 0, bonusCOP: 0 };

      const rawHist = r[24] || [];
      const history = new Array(rawHist.length);
      for (let i = 0; i < rawHist.length; i++) {
        const h = rawHist[i];
        history[i] = {
          month: months[h[0]] || '',
          vp: h[1], lp3: h[2], ov: h[3],
          paidRank: ranks[h[4]] || null
        };
      }

      const aff = {
        id: r[0],
        name: r[1],
        phone: r[2],
        department: depts[r[3]] || '',
        country: countries[r[4]] || 'COLOMBIA',
        rankId: rkId,
        qualifyingRankId: ranks[r[6]] || rkId,
        lastPaidRank: ranks[r[7]] || rkId,
        highestRank: ranks[r[8]] || rkId,
        vp: r[9],
        lp3: r[10],
        ov: r[11],
        enrolled: r[12],
        frontlineEnrolled: r[13],
        qualifiedLegs: r[14],
        legsByRank: r[15] || {},
        orgLevel: r[16],
        active: (flags & 1) !== 0,
        inTargetReport: inTarget,
        volumeMirrorsClosed: (flags & 4) !== 0,
        isPotentialAdvancement: (flags & 8) !== 0,
        advancedThisMonth: (flags & 16) !== 0,
        dataSource: inTarget ? 'target' : 'performance',
        dataMonth: inTarget ? activeMonth : lastClosed,
        sponsorId: r[18] || null,
        enrollerId: enr[0] || null,
        leaderId: enr[0] || null,
        enrollerName: enr[1] || '',
        leaderName: enr[1] || '',
        status: statuses[r[20]] || '',
        predictionScore: r[21],
        ranksAhead: r[22],
        ranksJumpedThisMonth: r[23],
        history,
        advancementEval: ev,
        forecast: fc,
        builderBonus: bb,
        rankDates: r[29] || {},         // mes en que alcanzó cada rango (Diamante+)
        outlook: r[30] || {}            // permanencia y reactivación (retention.py)
      };
      if (r[27] != null) aff.churn = r[27];
      return aff;
    });
  }

  applyServerPayload(data, skipPredictions = false) {
    const affiliates = this.hydrateServerData(data);
    if (!data || affiliates.length === 0) return false;

    this.isDemo = false;
    this.isServerDataset = true;
    this.activeMonth = data.activeMonth;
    this.datasetStats = data.stats;
    this.forecastModel = data.forecastModel || null;
    this.network = data.network || null;
    this.coverage = data.coverage || null;
    this.changes = data.changes || null;
    this.datasetMeta = {
      generatedAt: data.generatedAt,
      executionTimeSeconds: data.executionTimeSeconds,
      monthsTracked: data.monthsTracked || []
    };
    this.affiliates = affiliates;

    // Metadatos mensuales vacíos para getMonthKeys() / getConfidenceLevel(); las gráficas usan store.network y aff.history en O(1)
    this.monthlyData = {};
    const months = data.monthsTracked || [];
    for (let i = 0; i < months.length; i++) this.monthlyData[months[i]] = [];
    this._catCounts = null;

    if (!skipPredictions) this.runPredictions();
    this.buildSearchIndex();
    return true;
  }

  buildSearchIndex() {
    const list = this.affiliates || [];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      a._q = ((a.name || '') + '\0' + (a.id || '') + '\0' + (a.leaderName || '') + '\0' + (a.department || '')).toLowerCase();
    }
    this._searchVersion = (this._searchVersion || 0) + 1;
    _syncSearchWorker(list, this._searchVersion);
  }

  async clearServerCache(countryCode = null) {
    await _idbDelete(countryCode ? _idbDatasetKey(countryCode) : null);
  }

  async loadFromServerDataset(forceRefresh = false) {
    const cacheKey = _idbDatasetKey();
    let serverMeta = null;
    try {
      const sr = await fetch('/api/status', { cache: 'no-store' });
      if (sr.status === 401 || sr.status === 403) return false;
      if (sr.ok) {
        const st = await sr.json();
        serverMeta = st && st.dataset;
      }
    } catch (e) { /* offline / sin status */ }

    if (!forceRefresh && serverMeta && serverMeta.exists && serverMeta.generatedAt) {
      const cached = await _idbGet(cacheKey);
      if (cached && cached.generatedAt === serverMeta.generatedAt && Number(cached.version || 0) >= 6) {
        this._loadedFromIdb = true;
        return this.applyServerPayload(cached);
      }
    }

    try {
      const resp = await fetch('/data/dataset.json?parts=1');
      if (resp.status === 401 || resp.status === 403) return false;
      if (!resp.ok) {
        const cached = !forceRefresh ? await _idbGet(cacheKey) : null;
        if (cached) { this._loadedFromIdb = true; return this.applyServerPayload(cached); }
        return false;
      }
      let data = await resp.json();
      if (data && data.multipart) data = await _fetchDatasetParts(data);
      this._loadedFromIdb = false;
      _idbPut(cacheKey, data);
      return this.applyServerPayload(data);
    } catch (e) {
      const cached = !forceRefresh ? await _idbGet(cacheKey) : null;
      if (cached) { this._loadedFromIdb = true; return this.applyServerPayload(cached); }
      console.warn('loadFromServerDataset:', e);
      return false;
    }
  }

  load() {
    try {
      const saved = localStorage.getItem('4life_data');
      if (saved) {
        const data = JSON.parse(saved);
        this.affiliates = data.affiliates || [];
        this.leaders = data.leaders || [];
        this.monthlyData = data.monthlyData || {};
        this.importHistory = data.importHistory || [];
        this.predictions = data.predictions || {};
        this.isDemo = Boolean(data.isDemo);

        if ((data.schemaVersion || 0) < ENGINE_SCHEMA_VERSION) {
          const hadRecords = this.affiliates.length > 0 || Object.keys(this.monthlyData).length > 0;
          if (this.isDemo || (hadRecords && this.importHistory.length === 0)) {
            this.loadDemoData();
          } else if (hadRecords) {
            this.migrateLegacyRecords();
          }
        }
      }
    } catch (e) {
      console.warn('Could not load from localStorage:', e);
    }
  }

  migrateLegacyRecords() {
    const migrateRec = (r) => ({
      ...r,
      rankId: CSVParser.normalizeRank(r.rankId),
      leaderRank: CSVParser.normalizeRank(r.leaderRank),
      vp: r.vp !== undefined ? r.vp : (r.lp || 0),
      lp3: r.lp3 !== undefined ? r.lp3 : (r.bv || 0),
      ov: r.ov !== undefined ? r.ov : (r.gv || 0),
      enrolled: r.enrolled !== undefined ? r.enrolled : (r.enrollments || 0),
      qualifiedLegs: r.qualifiedLegs || 0
    });

    Object.keys(this.monthlyData).forEach(m => {
      this.monthlyData[m] = (this.monthlyData[m] || []).map(migrateRec);
    });
    this.affiliates = this.affiliates.map(migrateRec);
    this.runPredictions();
    this.save();
  }

  getMonthKeys() {
    return Object.keys(this.monthlyData).sort();
  }

  // Helper: normaliza un valor de monthlyData a array de registros
  // Soporta tanto el formato CSV legacy (array) como el formato Excel ({source, affiliates:[]})
  _getMonthRecords(monthKey) {
    const val = this.monthlyData[monthKey];
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (val.affiliates && Array.isArray(val.affiliates)) return val.affiliates;
    return [];
  }

  getLatestMonth() {
    const keys = this.getMonthKeys();
    return keys.length > 0 ? keys[keys.length - 1] : null;
  }

  getAffiliateHistory(affiliateId) {
    const aff = (this._affById && this._affById[String(affiliateId)])
      || this.affiliates.find(a => String(a.id) === String(affiliateId));
    if (aff && Array.isArray(aff.history) && aff.history.length > 0) {
      return aff.history.slice().sort((a, b) => a.month.localeCompare(b.month));
    }
    const history = [];
    for (const month of this.getMonthKeys()) {
      const records = this._getMonthRecords(month);
      const record = records.find(r => r.id === affiliateId);
      if (record) {
        history.push({ month, ...record });
      }
    }
    return history.sort((a, b) => a.month.localeCompare(b.month));
  }

  // Línea de tiempo del perfil: meses cerrados (Performance) + mes en curso (Target) si el afiliado está en el Target.
  getAffiliateTimeline(affiliateId) {
    const timeline = this.getAffiliateHistory(affiliateId).map(h => ({ ...h, source: 'performance', current: false }));
    const aff = (this._affById && this._affById[String(affiliateId)])
      || this.affiliates.find(a => String(a.id) === String(affiliateId));
    const cm = this.activeMonth;
    if (aff && aff.inTargetReport && cm && !timeline.some(h => h.month === cm)) {
      timeline.push({
        month: cm, id: aff.id, vp: aff.vp || 0, lp3: aff.lp3 || 0, ov: aff.ov || 0,
        enrolled: aff.enrolled || 0, frontlineEnrolled: aff.frontlineEnrolled || 0, qualifiedLegs: aff.qualifiedLegs || 0,
        paidRank: aff.qualifyingRankId, source: 'target', current: true, mirrored: Boolean(aff.volumeMirrorsClosed)
      });
    }
    return timeline.sort((a, b) => a.month.localeCompare(b.month));
  }

  getAffiliateSparkline(affiliateId, metric = 'lp3') {
    const history = this.getAffiliateHistory(affiliateId);
    return history.slice(-12).map(h => h[metric] || 0);
  }

  getLeaderAffiliates(leaderId) {
    const lid = String(leaderId);
    return this.affiliates.filter(a => String(a.leaderId || a.enrollerId) === lid);
  }

  getUniqueLeaders() {
    if (this._cachedUniqueLeaders && this._cachedUniqueLeadersAffCount === this.affiliates.length) {
      return this._cachedUniqueLeaders;
    }
    const affById = new Map();
    for (let i = 0; i < this.affiliates.length; i++) {
      affById.set(String(this.affiliates[i].id), this.affiliates[i]);
    }
    const leaderMap = {};
    for (let i = 0; i < this.affiliates.length; i++) {
      const a = this.affiliates[i];
      const eid = String(a.enrollerId || a.leaderId || '');
      const ename = a.enrollerName || a.leaderName || '';
      if (ename && eid) {
        let lm = leaderMap[eid];
        if (!lm) {
          const enrollerAff = affById.get(eid);
          lm = {
            id: eid,
            name: ename,
            rank: enrollerAff ? (enrollerAff.rankId || enrollerAff.highestRank) : 'builder',
            affiliateCount: 0,
            opportunities: 0,
            closeCount: 0
          };
          leaderMap[eid] = lm;
        }
        lm.affiliateCount++;
        if (a.predictionScore >= 80) {
          lm.opportunities++;
        } else if (a.predictionScore >= 50) {
          lm.closeCount++;
        }
      }
    }
    this._cachedUniqueLeaders = Object.values(leaderMap).sort((a, b) => (b.opportunities * 100 + b.affiliateCount) - (a.opportunities * 100 + a.affiliateCount));
    this._cachedUniqueLeadersAffCount = this.affiliates.length;
    return this._cachedUniqueLeaders;
  }

  getOrganizationTree(focusId = null) {
    if (!this.affiliates || this.affiliates.length === 0) {
      return null;
    }

    // 1. Resolve focus person (TÚ)
    let you = null;
    if (focusId) {
      you = this.affiliates.find(a => a.id === focusId);
      if (!you) {
        const leaderAffs = this.getLeaderAffiliates(focusId);
        if (leaderAffs.length > 0) {
          const l0 = leaderAffs[0];
          const leaderObj = this.getUniqueLeaders().find(l => l.id === focusId);
          you = {
            id: focusId,
            name: l0.leaderName || leaderObj?.name || focusId,
            rankId: l0.leaderRank || leaderObj?.rank || 'presidential_elite',
            vp: 125,
            lp3: leaderAffs.reduce((s, a) => s + (a.lp3 || 0), 0),
            ov: leaderAffs.reduce((s, a) => s + (a.ov || 0), 0) + 125,
            enrolled: leaderAffs.filter(a => (a.sponsorId || a.leaderId) === focusId).length || leaderAffs.length,
            qualifiedLegs: Math.max(2, Math.min(4, Math.floor(leaderAffs.length / 3))),
            predictionScore: 94,
            status: 'promoted',
            isLeaderRoot: true,
            sponsorId: null,
            leaderId: focusId
          };
        }
      }
    }

    if (!you) {
      const leaders = this.getUniqueLeaders();
      if (leaders.length > 0) {
        return this.getOrganizationTree(leaders[0].id);
      }
      you = this.affiliates[0];
    }

    // 2. Build upline chain
    const upline = [];
    let currSponsorId = you.sponsorId || (you.leaderId !== you.id ? you.leaderId : null);
    const visited = new Set([you.id]);

    while (currSponsorId && !visited.has(currSponsorId)) {
      visited.add(currSponsorId);
      const parentAff = (this._affById && this._affById[String(currSponsorId)])
        || this.affiliates.find(a => a.id === currSponsorId);
      if (parentAff) {
        upline.unshift({
          id: parentAff.id,
          name: parentAff.name,
          rankId: parentAff.rankId,
          vp: parentAff.vp || 0,
          isDirectSponsor: upline.length === 0
        });
        currSponsorId = parentAff.sponsorId || (parentAff.leaderId !== parentAff.id ? parentAff.leaderId : null);
      } else {
        const leaderObj = this.getUniqueLeaders().find(l => l.id === currSponsorId);
        if (leaderObj) {
          upline.unshift({
            id: leaderObj.id,
            name: leaderObj.name,
            rankId: leaderObj.rank,
            vp: 125,
            isDirectSponsor: upline.length === 0
          });
        }
        break;
      }
    }

    const directSponsor = upline.length > 0 ? upline[upline.length - 1] : null;
    const kidsOf = id => this._sponsorMap ? (this._sponsorMap[id] || []) : this.affiliates.filter(a => a.sponsorId === id);

    // 3. Resolve direct children (Level 1 Frontline)
    let directChildren = (this._leaderMap
      ? (this._leaderMap[you.id] || [])
      : this.affiliates.filter(a => (a.sponsorId || a.leaderId) === you.id)).filter(a => a.id !== you.id);
    if (directChildren.length === 0 && you.isLeaderRoot) {
      directChildren = this.affiliates.filter(a => a.leaderId === you.id && a.id !== you.id);
    }

    // 4. Build Piernas (Legs)
    const rankLevelMap = {};
    RANKS.forEach(r => { rankLevelMap[r.id] = r.level; });

    const legs = directChildren.map((frontlineMember, legIndex) => {
      const legMembers = [frontlineMember];
      const level1 = [frontlineMember];
      const level2 = [];
      const level3 = [];
      const level4Plus = [];

      // Level 2: sponsored by frontlineMember
      const l2Members = kidsOf(frontlineMember.id).filter(a => a.id !== you.id);
      l2Members.forEach(m => {
        level2.push(m);
        legMembers.push(m);
      });

      // Level 3: sponsored by Level 2 members
      level2.forEach(l2 => {
        const l3Members = kidsOf(l2.id).filter(a => a.id !== you.id);
        l3Members.forEach(m => {
          level3.push(m);
          legMembers.push(m);
        });
      });

      // Level 4+ (Deep organization / OV)
      const queue = [...level3];
      const seenInLeg = new Set(legMembers.map(m => m.id));
      while (queue.length > 0) {
        const curr = queue.shift();
        const deeper = kidsOf(curr.id).filter(a => !seenInLeg.has(a.id) && a.id !== you.id);
        deeper.forEach(m => {
          seenInLeg.add(m.id);
          level4Plus.push(m);
          legMembers.push(m);
          queue.push(m);
        });
      }

      const totalMembers = legMembers.length;
      const compliantMembers = legMembers.filter(m => (m.vp || 0) >= 100).length;
      const legOV = legMembers.reduce((s, m) => s + (m.ov || m.lp3 || m.vp || 0), 0);

      let highestRank = frontlineMember.rankId;
      let maxLvl = rankLevelMap[highestRank] || 0;
      legMembers.forEach(m => {
        const lvl = rankLevelMap[m.rankId] || 0;
        if (lvl > maxLvl) {
          maxLvl = lvl;
          highestRank = m.rankId;
        }
      });

      const isQualified = (frontlineMember.vp || 0) >= 100;

      return {
        legNumber: legIndex + 1,
        root: frontlineMember,
        level1,
        level2,
        level3,
        level4Plus,
        totalMembers,
        compliantMembers,
        nonCompliantMembers: totalMembers - compliantMembers,
        legOV,
        highestRank,
        isQualified
      };
    });

    // 5. Tree-wide totals & 3-Level Volume
    const threeLevelMembers = [];
    legs.forEach(leg => {
      threeLevelMembers.push(...leg.level1, ...leg.level2, ...leg.level3);
    });

    const threeLevelLP = threeLevelMembers.reduce((s, m) => s + (m.lp3 || m.vp || 0), 0);
    const deepMembers = [];
    legs.forEach(leg => {
      deepMembers.push(...leg.level4Plus);
    });

    const deepOV = deepMembers.reduce((s, m) => s + (m.ov || m.lp3 || 0), 0);
    const totalOV = you.ov || (threeLevelLP + deepOV + (you.vp || 0));

    const compliantCount = threeLevelMembers.filter(m => (m.vp || 0) >= 100).length + ((you.vp || 0) >= 100 ? 1 : 0);
    const totalCount = threeLevelMembers.length + deepMembers.length + 1;
    const complianceRate = totalCount > 0 ? Math.round((compliantCount / totalCount) * 100) : 100;
    const activeLegsCount = legs.filter(l => l.isQualified).length;
    const readyCount = threeLevelMembers.filter(m => m.predictionScore >= 80).length;

    return {
      you,
      upline,
      directSponsor,
      legs,
      frontline: directChildren,
      summary: {
        threeLevelLP,
        totalOV,
        compliantTotal: compliantCount,
        totalCount,
        complianceRate,
        activeLegsCount,
        readyCount,
        totalLegs: legs.length
      }
    };
  }

  importMonthlyData(monthKey, records) {
    this.isDemo = false;
    this.monthlyData[monthKey] = records;

    const latestMonth = this.getLatestMonth();
    if (latestMonth) {
      this.affiliates = this.monthlyData[latestMonth].map(record => ({
        ...record,
        predictionScore: 0,
        status: 'active'
      }));
    }

    this.runPredictions();

    this.importHistory.push({
      date: new Date().toISOString(),
      month: monthKey,
      recordCount: records.length,
      fileName: records._fileName || 'data.csv'
    });

    this.save();
  }

  // ============= PREDICTION ENGINE =============
  runPredictions() {
    const monthKeys = this.getMonthKeys();
    const monthCount = monthKeys.length;

    // Compute prediction score snapshots per month for historical charts (optimized)
    if (!this.isServerDataset) {
      monthKeys.forEach((mKey, mIdx) => {
        const subCount = mIdx + 1;
        const records = this._getMonthRecords(mKey);
        records.forEach(rec => {
          const histUpToMonth = [];
          for (let k = 0; k <= mIdx; k++) {
            const found = this._getMonthRecords(monthKeys[k]).find(r => r.id === rec.id);
            if (found) histUpToMonth.push({ month: monthKeys[k], ...found });
          }
          const pred = this.calculatePrediction(rec, histUpToMonth, subCount);
          rec.predictionScore = pred.score;
          rec.status = pred.status;
        });
      });
    }

    // Mapas rápidos O(1) para evitar búsquedas cuadráticas O(N^2) con 57k+ afiliados
    this._sponsorMap = {};
    this._leaderMap = {};
    this._affById = {};
    this.affiliates.forEach(a => {
      if (a.id != null) this._affById[String(a.id)] = a;
      if (a.sponsorId) {
        if (!this._sponsorMap[a.sponsorId]) this._sponsorMap[a.sponsorId] = [];
        this._sponsorMap[a.sponsorId].push(a);
      }
      const lid = a.sponsorId || a.leaderId;
      if (lid) {
        if (!this._leaderMap[lid]) this._leaderMap[lid] = [];
        this._leaderMap[lid].push(a);
      }
    });

    this.affiliates.forEach(affiliate => {
      const srvForecast = affiliate.forecast && affiliate.forecast.eligible !== undefined ? affiliate.forecast : null;
      // Fast-path para los ~49k inactivos históricos o clientes preferentes ya resueltos en Python
      if (this.isServerDataset && srvForecast && !srvForecast.eligible &&
          (affiliate.status === 'inactive' || affiliate.status === 'not_applicable')) {
        affiliate.predictionLabel = 'none';
        affiliate.eta = { months: 24, code: 'three_plus' };
        affiliate.actionPlan = affiliate.status === 'not_applicable'
          ? { es: 'Cliente Preferente', en: 'Preferred Customer' }
          : { es: 'Sin datos del mes en curso (no aparece en el Target Report)', en: 'No current month data' };
        affiliate.nextRankProgress = { overall: 0, details: [] };
        affiliate.builderBonus = this.getBuilderBonusStatus(affiliate);
        return;
      }

      // Usar historial directo si ya viene adjunto (dataset del servidor) o buscar
      const history = (affiliate.history && affiliate.history.length > 0)
        ? affiliate.history
        : this.getAffiliateHistory(affiliate.id);

      // Pronóstico calibrado del servidor (Python): tiene prioridad sobre la heurística local
      const srvScore = affiliate.predictionScore;
      const srvStatus = affiliate.status;
      const srvTargetId = affiliate.targetRankId;
      const srvTargetName = affiliate.targetRank;
      const srvRanksAhead = affiliate.ranksAhead;
      const srvMultiTargets = affiliate.multiRankTargets;

      const prediction = this.calculatePrediction(affiliate, history, monthCount);
      affiliate.predictionScore = prediction.score;
      affiliate.predictionLabel = prediction.label;
      affiliate.predictionFactors = prediction.factors;
      affiliate.status = prediction.status;
      affiliate.nextRankProgress = prediction.nextRankProgress;
      affiliate.eta = prediction.eta;
      affiliate.actionPlan = prediction.actionPlan;
      affiliate.churnRisk = prediction.churnRisk;
      affiliate.targetRankId = srvTargetId || prediction.targetRankId || affiliate.targetRankId;
      affiliate.targetRank = srvTargetName || prediction.targetRank || affiliate.targetRank;
      affiliate.ranksAhead = srvRanksAhead || prediction.ranksAhead || 1;
      if (!srvMultiTargets || !srvMultiTargets.length) {
        affiliate.multiRankTargets = prediction.multiRankTargets || [];
      }
      affiliate.builderBonus = this.getBuilderBonusStatus(affiliate);

      if (srvForecast) this.applyServerForecast(affiliate, srvForecast, srvScore, srvStatus);
    });

    this.affiliates.sort((a, b) => b.predictionScore - a.predictionScore);
    this.save();
  }

  // Sobrescribe score/estado/ETA/plan con el pronóstico calibrado calculado en el backend
  applyServerForecast(aff, fc, srvScore, srvStatus) {
    aff.predictionScore = typeof srvScore === 'number' ? srvScore : 0;
    if (srvStatus) aff.status = srvStatus;

    if (!fc.eligible) {
      aff.eta = { months: 24, code: 'three_plus' };
      aff.actionPlan = { es: fc.reason || 'Sin plan de carrera', en: fc.reason || 'No career plan' };
      aff.predictionLabel = 'none';
      return;
    }

    const m = fc.etaMonths;
    const code = m === 0 ? 'this_month' : m === 1 ? 'one_month' : m === 2 ? 'two_months' : 'three_plus';
    aff.eta = { months: m === null || m === undefined ? 24 : m, code, label: fc.etaLabel };
    aff.predictionLabel = aff.predictionScore >= 50 ? 'high' : aff.predictionScore >= 20 ? 'medium' : 'low';

    const unmet = (fc.requirements || []).filter(r => !r.met);
    if (unmet.length === 0 && fc.requirements && fc.requirements.length) {
      const msg = '¡Requisitos cumplidos! Mantener VP y volumen activos hasta el cierre.';
      aff.actionPlan = { es: msg, en: 'All criteria met! Keep PV and volume active through the close.' };
    } else if (unmet.length) {
      const fmt = (r) => {
        const when = r.monthsNeeded == null ? 'sin tendencia' : `~${r.monthsNeeded} m`;
        return `${r.label}: faltan ${Math.round(r.gap).toLocaleString('es-CO')} (${when})`;
      };
      const txt = unmet.slice().sort((a, b) => (b.monthsNeeded ?? 99) - (a.monthsNeeded ?? 99)).slice(0, 2).map(fmt).join(' · ');
      aff.actionPlan = { es: txt, en: txt };
    }
    // Las cargas anteriores no guardaban la evaluación de avance: se calcula aquí con los requisitos
    // (mismo criterio que processor.py), para no mostrar 0% a quien ya va avanzado.
    let ae = aff.advancementEval;
    if ((!ae || ae.progress == null) && aff.inTargetReport && (aff.predictionFactors || []).length) {
      const pct = this.progressPct(aff, aff.predictionFactors, RANKS.find(r => r.id === aff.targetRankId));
      const allMet = aff.predictionFactors.every(f => f.met);
      ae = aff.advancementEval = Object.assign({}, ae, {
        progress: aff.hiddenGap ? Math.min(99, pct) : pct,
        isReady: allMet && !aff.hiddenGap && ((fc.probability || {})['0'] || 0) >= 90,
        metCount: aff.predictionFactors.filter(f => f.met).length, totalReqs: aff.predictionFactors.length
      });
    }
    aff.nextRankProgress = { overall: Math.round((ae && ae.progress) || 0), details: aff.nextRankProgress ? aff.nextRankProgress.details : [] };
  }

  getBuilderBonusStatus(affiliate) {
    // Si Python ya calculó el bono oficial, usarlo directamente
    if (affiliate.builderBonus && typeof affiliate.builderBonus.bonusCOP !== 'undefined') {
      return affiliate.builderBonus;
    }

    // Cálculo JS de respaldo — Reglas Oficiales Builder Bonus 4Life Colombia (COP)
    const vp       = affiliate.vp || 0;
    const enrolled = affiliate.frontlineEnrolled || affiliate.enrolled || 0;
    const lp3      = affiliate.lp3 || 0;
    const baseOk   = vp >= 100 && enrolled >= 3 && lp3 >= 600;

    const rankId   = affiliate.rankId || 'affiliate';
    const highId   = affiliate.highestRank || rankId;
    const rank     = RANKS.find(r => r.id === rankId) || RANKS[0];
    const highRank = RANKS.find(r => r.id === highId) || rank;
    const currOrder = rank.level;
    const highOrder = highRank.level;

    const directChildren = (this._sponsorMap && this._sponsorMap[affiliate.id])
      ? this._sponsorMap[affiliate.id]
      : this.affiliates.filter(a => a.sponsorId === affiliate.id);
    const qualChild = c => (c.vp || 0) >= 100 && ((c.frontlineEnrolled || c.enrolled || 0) >= 3) && (c.lp3 || 0) >= 600;
    const tier1Kids = directChildren.filter(qualChild);

    let tier = 0;
    let bonusCOP = 0;
    let tierName = '';
    let eligible = false;
    let ineligibilityReason = '';

    // Tier 3: Yo y mis 27 — 1.920.000 COP (todos los rangos)
    if (baseOk && tier1Kids.length >= 3) {
      const level2 = this.affiliates.filter(a => directChildren.some(dc => dc.id === a.sponsorId));
      const tier1L2 = level2.filter(qualChild);
      if (tier1L2.length >= 9) {
        if (highOrder >= 8) { // Bronce o superior → debe calificar a su HighRank en el mes
          if (currOrder >= highOrder) {
            tier = 3; tierName = 'Yo y mis 27'; bonusCOP = 1920000; eligible = true;
          } else {
            ineligibilityReason = `HighRank ${highRank.name?.es || highId}: debe calificar a su rango más alto este mes para cobrar $1.920.000 COP.`;
          }
        } else {
          tier = 3; tierName = 'Yo y mis 27'; bonusCOP = 1920000; eligible = true;
        }
      }
    }

    // Tier 2: Yo y mis 9 — 480.000 COP (Constructor, Constructor Élite, Diamante, Diamante Élite)
    if (tier === 0 && baseOk && tier1Kids.length >= 3) {
      const tier2Ranks = ['builder', 'builder_elite', 'diamond', 'diamond_elite'];
      if (tier2Ranks.includes(rankId)) {
        tier = 2; tierName = 'Yo y mis 9'; bonusCOP = 480000; eligible = true;
      } else {
        if (!ineligibilityReason)
          ineligibilityReason = `Bono Yo y mis 9 ($480.000 COP) requiere Constructor, Constructor Élite, Diamante o Diamante Élite.`;
      }
    }

    // Tier 1: Yo y mis 3 — 120.000 COP (Constructor o Constructor Élite)
    if (tier === 0 && baseOk) {
      if (['builder', 'builder_elite'].includes(rankId)) {
        tier = 1; tierName = 'Yo y mis 3'; bonusCOP = 120000; eligible = true;
      } else {
        if (!ineligibilityReason)
          ineligibilityReason = `Bono Yo y mis 3 ($120.000 COP) requiere Constructor o Constructor Élite.`;
      }
    }

    const close = !eligible && vp >= 100 && (enrolled >= 2 || lp3 >= 400);
    const bonusFormatted = bonusCOP > 0 ? '$' + bonusCOP.toLocaleString('es-CO') + ' COP' : '';

    return {
      qualified: eligible,
      tier,
      tierName,
      bonusCOP,
      bonusFormatted,
      eligible,
      ineligibilityReason,
      close,
      checks: { vpOk: vp >= 100, enrolledOk: enrolled >= 3, lpOk: lp3 >= 600 }
    };
  }

  _countLegsForRank(legsByRank, legRank) {
    if (!legsByRank || !legRank) return null;
    const order = [
      'builder_elite', 'diamond', 'diamond_elite', 'presidential',
      'presidential_elite', 'bronze', 'bronze_elite', 'silver',
      'silver_elite', 'gold', 'gold_elite', 'platinum', 'platinum_elite'
    ];
    const idx = order.indexOf(legRank);
    if (idx < 0) return null;
    let sum = 0;
    for (let i = idx; i < order.length; i++) sum += Number(legsByRank[order[i]] || 0);
    return sum;
  }

  // Avance 0-100 hacia un rango, con la misma fórmula de processor.py: promedio penalizado por el requisito más débil.
  // Única para toda la interfaz. Los inscritos totales cuentan aunque no se listen por ser iguales a los frontales.
  progressPct(aff, factors, rank) {
    const ps = factors.map(f => Math.min(Math.max(f.progress || 0, 0), 1));
    const tot = (rank && rank.requirements.enrolled) || 0;
    if (tot > 0 && !factors.some(f => f.key === 'enrolled')) ps.push(Math.min((aff.enrolled || 0) / tot, 1));
    if (!ps.length) return 0;
    return ps.reduce((s, p) => s + p, 0) / ps.length * (0.5 + 0.5 * Math.min(...ps)) * 100;
  }

  _evalFactorsForRank(affiliate, targetRank, baseLevel, qualLevel) {
    const req = targetRank.requirements;
    const factors = [];
    const vpVal = affiliate.vp || 0;
    const lp3Val = affiliate.lp3 || 0;
    const ovVal = affiliate.ov || 0;
    const enrVal = affiliate.enrolled || 0;
    const frontVal = affiliate.frontlineEnrolled !== undefined ? (affiliate.frontlineEnrolled || 0) : enrVal;
    const countedLegs = this._countLegsForRank(affiliate.legsByRank, req.legRank);
    const legsVal = countedLegs !== null ? Math.min(countedLegs, frontVal) : (affiliate.qualifiedLegs || 0);

    let volumeMet = true;
    let legsMet = true;

    if (req.vp > 0) {
      const p = Math.min(vpVal / req.vp, 1);
      if (p < 1) volumeMet = false;
      factors.push({ key: 'vp', name: 'vpFull', current: vpVal, required: req.vp, progress: p, met: p >= 1 });
    }
    if (req.frontlineEnrolled > 0) {
      const p = Math.min(frontVal / req.frontlineEnrolled, 1);
      factors.push({ key: 'front', name: 'frontline', current: frontVal, required: req.frontlineEnrolled, progress: p, met: p >= 1 });
    }
    // Si pide los mismos totales que frontales, basta el frontal (todo frontal cuenta como inscrito)
    if (req.enrolled > (req.frontlineEnrolled || 0)) {
      const p = Math.min(enrVal / req.enrolled, 1);
      factors.push({ key: 'enrolled', name: 'enrolledFull', current: enrVal, required: req.enrolled, progress: p, met: p >= 1 });
    }
    if (req.lp3 > 0) {
      const p = Math.min(lp3Val / req.lp3, 1);
      if (p < 1) volumeMet = false;
      factors.push({ key: 'lp3', name: 'lp3', current: lp3Val, required: req.lp3, progress: p, met: p >= 1 });
    }
    if (req.ov > 0) {
      const p = Math.min(ovVal / req.ov, 1);
      if (p < 1) volumeMet = false;
      factors.push({ key: 'ov', name: 'ovFull', current: ovVal, required: req.ov, progress: p, met: p >= 1 });
    }
    if (req.legs > 0) {
      const p = Math.min(legsVal / req.legs, 1);
      if (p < 1) legsMet = false;
      factors.push({ key: 'legs', name: 'legsFull', legRank: req.legRank, current: legsVal, required: req.legs, progress: p, met: p >= 1 });
    }

    const overallProgress = factors.length > 0
      ? factors.reduce((s, f) => s + f.progress, 0) / factors.length
      : 1;
    const priorGoldBlocked = targetRank.id === 'gold' && baseLevel < 11 && qualLevel < 12;
    const allMet = factors.every(f => f.met) && !priorGoldBlocked;
    const isLive = qualLevel >= targetRank.level;

    return { targetRank, factors, overallProgress, allMet, volumeMet, legsMet, isLive, priorGoldBlocked, enrVal, frontVal };
  }

  getTargetRank(affiliate) {
    if (affiliate && affiliate.targetRankId) {
      const found = RANKS.find(r => r.id === affiliate.targetRankId);
      if (found) return found;
    }
    const curr = RANKS.find(r => r.id === affiliate?.rankId) || RANKS[0];
    const hi = RANKS.find(r => r.id === affiliate?.highestRank) || curr;
    const base = hi.level > 0 ? hi.level : Math.max(curr.level, hi.level);
    return RANKS.find(r => r.level === base + 1) || null;
  }

  calculatePrediction(affiliate, history, totalMonths) {
    const currentRank = RANKS.find(r => r.id === affiliate.rankId) || RANKS[0];
    const qualRank = RANKS.find(r => r.id === (affiliate.qualifyingRankId || affiliate.rankId)) || currentRank;
    const highestRank = RANKS.find(r => r.id === affiliate.highestRank) || currentRank;

    // Regla de Oro 4Life: Si tiene HighRank en performance, ese es su nivel actual de referencia.
    // El rango a obtener DEBE SER SUPERIOR (baseLevel + 1 o salto múltiple si cumple para uno más alto).
    const baseLevel = (highestRank.level > 0) ? highestRank.level : Math.max(qualRank.level, highestRank.level);
    const immediateNext = RANKS.find(r => r.level === baseLevel + 1);

    if (!immediateNext) {
      return {
        score: 100,
        label: 'max_rank',
        status: 'promoted',
        targetRankId: null,
        targetRank: null,
        ranksAhead: 0,
        multiRankTargets: [],
        factors: [],
        nextRankProgress: { overall: 100, details: [] }
      };
    }

    // REGLA DEL USUARIO: "si en highrank en performance, ya aparece con su rango (y este seria el rango actual)
    // el rango a obtener debe ser superior si esta aplicando a uno menor no aplica como potencial"
    const isBelowHighRank = (qualRank.level < highestRank.level) && (highestRank.level > 0);
    const vpVal = affiliate.vp || 0;
    const lp3Val = affiliate.lp3 || 0;

    // Evaluar rangos superiores (baseLevel + 1 .. 15) para detectar saltos de 2+ rangos
    let nextRank = (affiliate.targetRankId && RANKS.find(r => r.id === affiliate.targetRankId && r.level > baseLevel)) || immediateNext;
    let chosenEval = null;
    const multiRankTargets = [];

    if (affiliate.targetRankId && nextRank) {
      chosenEval = this._evalFactorsForRank(affiliate, nextRank, baseLevel, qualRank.level);
    } else {
      let primaryOrder = immediateNext.level;
      const hasActivity = vpVal > 0 || lp3Val > 0 || (affiliate.enrolled || 0) > 0 || (affiliate.ov || 0) > 0 || qualRank.level > baseLevel;
      const maxScan = hasActivity ? 15 : immediateNext.level;
      const evals = [];

      for (let lvl = immediateNext.level; lvl <= maxScan; lvl++) {
        const cand = RANKS.find(r => r.level === lvl);
        if (!cand) break;
        const ev = this._evalFactorsForRank(affiliate, cand, baseLevel, qualRank.level);
        evals.push(ev);
        if (lvl > immediateNext.level && !ev.priorGoldBlocked) {
          const r = cand.requirements;
          const hasStruct = ev.enrVal >= (r.enrolled || 0) * 0.5 || ev.frontVal >= (r.frontlineEnrolled || 0) * 0.5 || ev.overallProgress >= 0.65;
          const meaningful = (r.lp3 || 0) > 0 || (r.ov || 0) > 0 || (r.legs || 0) > 0 || ev.enrVal >= 2;
          if (ev.isLive || ev.allMet) {
            primaryOrder = lvl;
          } else if (!isBelowHighRank && ev.volumeMet && ev.legsMet && meaningful && hasStruct) {
            primaryOrder = lvl;
          }
        }
      }

      chosenEval = evals.find(e => e.targetRank.level === primaryOrder) || evals[0];
      nextRank = chosenEval.targetRank;

      if (hasActivity) {
        for (const ev of evals) {
          const r = ev.targetRank.requirements;
          const meaningful = (r.lp3 || 0) > 0 || (r.ov || 0) > 0 || (r.legs || 0) > 0 || ev.enrVal >= 2;
          const viable = ev.isLive || ev.allMet || (ev.volumeMet && meaningful) || (ev.overallProgress >= 0.55 && ev.targetRank.level <= primaryOrder + 2);
          if (ev.targetRank.level === immediateNext.level || ev.targetRank.level === primaryOrder || (ev.targetRank.level > immediateNext.level && viable)) {
            multiRankTargets.push({
              rankId: ev.targetRank.id,
              rankName: ev.targetRank.name.es,
              order: ev.targetRank.level,
              ranksAhead: ev.targetRank.level - baseLevel,
              progress: Math.round(ev.overallProgress * 1000) / 10,
              isPrimary: ev.targetRank.level === primaryOrder,
              isLive: ev.isLive,
              isReady: ev.allMet,
              volumeMet: ev.volumeMet,
            });
          }
        }
      }
    }

    const req = nextRank.requirements;
    const factors = chosenEval.factors;
    const overallProgress = chosenEval.overallProgress;
    const allMet = chosenEval.allMet;
    const ranksAhead = nextRank.level - baseLevel;
    let score = 0;

    if (isBelowHighRank) {
      return {
        score: Math.round(overallProgress * 35),
        label: 'low',
        status: 'below_highrank',
        isPotential: false,
        targetRankId: nextRank.id,
        targetRank: nextRank.name.es,
        ranksAhead,
        multiRankTargets: multiRankTargets.length > 1 ? multiRankTargets : [],
        factors,
        eta: { months: 3, code: 'three_plus' },
        actionPlan: {
          es: `Califica a ${qualRank.name.es} (menor a su HighRank ${highestRank.name.es}). Debe recalificar antes de avanzar.`,
          en: `Qualifies as ${qualRank.name.en} (below HighRank ${highestRank.name.en}). Must requalify before advancing.`
        },
        churnRisk: { isRisk: false, severity: 'low', reason: { es: '', en: '' } },
        nextRankProgress: {
          overall: Math.round(overallProgress * 100),
          details: factors
        }
      };
    }
    score += overallProgress * 42;

    // Factor 2: Trend analysis (28% weight)
    if (history.length >= 2) {
      const recent = history.slice(-3);
      let trendScore = 0;

      for (let i = 1; i < recent.length; i++) {
        const prev = recent[i - 1];
        const curr = recent[i];

        if ((curr.lp3 || 0) > (prev.lp3 || 0)) trendScore += 8;
        if ((curr.ov || 0) > (prev.ov || 0)) trendScore += 6;
        if ((curr.enrolled || 0) > (prev.enrolled || 0)) trendScore += 7;
        if ((curr.qualifiedLegs || 0) > (prev.qualifiedLegs || 0)) trendScore += 5;
        if ((curr.vp || 0) >= 100) trendScore += 4;

        if ((prev.lp3 || 0) > 0 && (curr.lp3 || 0) < (prev.lp3 || 0) * 0.75) trendScore -= 12;
        if ((curr.vp || 0) < 80) trendScore -= 8;
      }

      trendScore = Math.max(0, Math.min(28, trendScore));
      score += trendScore;
    } else {
      score += vpVal >= 100 ? 11 : 6;
    }

    // Factor 3: Consistency of 100+ VP monthly activity (20% weight)
    if (history.length >= 2) {
      const activeMonths = history.filter(h => (h.vp || 0) >= 100).length;
      const consistencyRate = activeMonths / history.length;
      score += consistencyRate * 20;
    } else {
      score += vpVal >= 100 ? 12 : 4;
    }

    // Factor 4: Momentum / Acceleration (10% weight)
    if (history.length >= 2) {
      const last = history[history.length - 1];
      const secondLast = history[history.length - 2];

      let metricKey = 'lp3';
      if (req.ov > 0) metricKey = 'ov';
      else if (req.lp3 === 0 && (last.lp3 || 0) === 0) metricKey = 'vp';

      const prevM = secondLast[metricKey] || 0;
      const currM = last[metricKey] || 0;
      const growth = prevM > 0 ? (currM - prevM) / prevM : (currM > 0 ? 0.3 : 0);
      const momentumScore = Math.max(0, Math.min(10, growth * 25));
      score += momentumScore;
    }

    // Apply confidence damping only when very few months exist
    let confidenceMultiplier = 1;
    if (totalMonths === 1) confidenceMultiplier = 0.85;
    else if (totalMonths === 2) confidenceMultiplier = 0.92;
    else if (totalMonths >= 3) confidenceMultiplier = 1.0;

    score = Math.round(Math.min(99, Math.max(0, score * confidenceMultiplier)));

    let status = 'stalled';
    let label = 'low';

    if (score >= 80) { status = 'onTrack'; label = 'high'; }
    else if (score >= 55) { status = 'onTrack'; label = 'medium'; }
    else if (score >= 35) { status = 'atRisk'; label = 'medium'; }
    else { status = 'stalled'; label = 'low'; }

    if (allMet) {
      status = 'promoted';
      score = 100;
      label = 'promoted';
    }

    // Advanced ETA Prediction
    let etaMonths = 3;
    let etaCode = 'three_plus';
    if (allMet) {
      etaMonths = 0;
      etaCode = 'this_month';
    } else if (score >= 80 && overallProgress >= 0.75) {
      etaMonths = 1;
      etaCode = 'one_month';
    } else if (score >= 55 || overallProgress >= 0.55) {
      etaMonths = 2;
      etaCode = 'two_months';
    }

    // AI Prescriptive Action Plan
    const unmetFactors = factors.filter(f => !f.met);
    let actionPlanEs = '';
    let actionPlanEn = '';

    if (allMet) {
      actionPlanEs = '¡Requisitos cumplidos! Mantener compras y volumen activo para asegurar el ascenso al cierre.';
      actionPlanEn = 'All criteria met! Keep purchases and volume active to lock in rank qualification.';
    } else {
      const actionsEs = [];
      const actionsEn = [];

      unmetFactors.forEach(f => {
        const diff = Math.max(0, f.required - f.current);
        if (f.key === 'vp') {
          actionsEs.push(`Completar ${diff} VP personales para calificación activa`);
          actionsEn.push(`Complete ${diff} personal PV for active qualification`);
        } else if (f.key === 'enrolled') {
          actionsEs.push(`Inscribir ${diff} nuevo(s) frontal(es) activo(s) con 100+ VP`);
          actionsEn.push(`Enroll ${diff} new active frontline(s) with 100+ PV`);
        } else if (f.key === 'lp3') {
          actionsEs.push(`Generar ${diff} LP en 3 niveles de equipo`);
          actionsEn.push(`Drive ${diff} LP across 3-level team`);
        } else if (f.key === 'ov') {
          actionsEs.push(`Sumar ${diff} LP en volumen organizacional (OV)`);
          actionsEn.push(`Add ${diff} LP in organizational volume (OV)`);
        } else if (f.key === 'legs') {
          const lRankName = RANKS.find(r => r.id === f.legRank)?.name.es || f.legRank;
          const lRankNameEn = RANKS.find(r => r.id === f.legRank)?.name.en || f.legRank;
          actionsEs.push(`Desarrollar ${diff} pierna(s) calificada(s) a ${lRankName}`);
          actionsEn.push(`Qualify ${diff} leg(s) with rank ${lRankNameEn}`);
        }
      });

      actionPlanEs = actionsEs.slice(0, 2).join(' · ') || 'Fortalecer volumen mensual en equipo.';
      actionPlanEn = actionsEn.slice(0, 2).join(' · ') || 'Strengthen monthly team volume.';
    }

    // Churn / Inactivity Risk Detector
    let isChurnRisk = false;
    let churnSeverity = 'low';
    let churnReasonEs = '';
    let churnReasonEn = '';

    if (history.length >= 2) {
      const prev = history[history.length - 2];
      const prevVp = prev.vp || 0;
      const currVp = affiliate.vp || 0;
      const prevLp3 = prev.lp3 || 0;
      const currLp3 = affiliate.lp3 || 0;

      if (prevVp >= 100 && currVp < 80) {
        isChurnRisk = true;
        churnSeverity = currVp < 50 ? 'high' : 'medium';
        churnReasonEs = `Caída en VP personal: de ${prevVp} VP a ${currVp} VP este mes.`;
        churnReasonEn = `PV drop: decreased from ${prevVp} to ${currVp} PV this month.`;
      } else if (prevLp3 > 400 && currLp3 < prevLp3 * 0.65) {
        isChurnRisk = true;
        churnSeverity = 'medium';
        churnReasonEs = `Baja del 35%+ en volumen de 3 niveles (${prevLp3} → ${currLp3} LP).`;
        churnReasonEn = `35%+ drop in 3-level volume (${prevLp3} → ${currLp3} LP).`;
      }
    }

    return {
      score,
      label,
      status,
      targetRankId: nextRank.id,
      targetRank: nextRank.name.es,
      ranksAhead,
      multiRankTargets: multiRankTargets.length > 1 ? multiRankTargets : [],
      factors,
      eta: { months: etaMonths, code: etaCode },
      actionPlan: { es: actionPlanEs, en: actionPlanEn },
      churnRisk: { isRisk: isChurnRisk, severity: churnSeverity, reason: { es: churnReasonEs, en: churnReasonEn } },
      nextRankProgress: {
        overall: Math.round(overallProgress * 100),
        details: factors
      }
    };
  }

  getNetworkHealthScore() {
    if (!this.affiliates || this.affiliates.length === 0) {
      return { score: 0, activeRate: 0, retentionRate: 0, readyRate: 0, status: 'fair' };
    }
    const total = this.affiliates.length;
    const active = this.affiliates.filter(a => (a.vp || 0) >= 100).length;
    const activeRate = Math.round((active / total) * 100);

    const ready = this.affiliates.filter(a => a.predictionScore >= 80).length;
    const readyRate = Math.round((ready / total) * 100);

    const months = this.getMonthKeys();
    let retentionCount = 0;
    if (months.length >= 2) {
      const prevM = months[months.length - 2];
      const prevData = this.monthlyData[prevM] || [];
      this.affiliates.forEach(curr => {
        const prevRec = prevData.find(p => p.id === curr.id);
        if ((curr.vp || 0) >= 100 && prevRec && (prevRec.vp || 0) >= 100) {
          retentionCount++;
        }
      });
    } else {
      retentionCount = active;
    }
    const retentionRate = active > 0 ? Math.round((retentionCount / active) * 100) : 0;

    const score = Math.round(
      activeRate * 0.40 +
      Math.min(100, readyRate * 2.2) * 0.35 +
      retentionRate * 0.25
    );

    let status = 'fair';
    if (score >= 75) status = 'excellent';
    else if (score >= 50) status = 'good';

    return {
      score: Math.min(100, Math.max(0, score)),
      activeRate,
      retentionRate,
      readyRate,
      status
    };
  }

  getRankComplianceBreakdown() {
    const list = [];
    RANKS.forEach(r => {
      const matching = this.affiliates.filter(a => a.rankId === r.id);
      if (matching.length > 0) {
        const compliant = matching.filter(a => (a.vp || 0) >= 100).length;
        const nonCompliant = matching.length - compliant;
        list.push({
          rankId: r.id,
          name: r.name,
          color: r.color,
          icon: r.icon,
          level: r.level,
          total: matching.length,
          compliant,
          nonCompliant,
          pctCompliant: Math.round((compliant / matching.length) * 100)
        });
      }
    });
    return list;
  }

  getAdvancedNetworkStats() {
    const totalAffiliates = this.affiliates.length;
    const activeAffiliates = this.affiliates.filter(a => (a.vp || 0) >= 100);
    const avgActiveVP = activeAffiliates.length > 0
      ? Math.round(activeAffiliates.reduce((s, a) => s + (a.vp || 0), 0) / activeAffiliates.length)
      : 0;

    let tier1Count = 0, tier2Count = 0, tier3Count = 0, nearBonusCount = 0, totalBonusPayoutUSD = 0;
    this.affiliates.forEach(a => {
      const bb = a.builderBonus || this.getBuilderBonusStatus(a);
      if (bb.tier === 1) { tier1Count++; totalBonusPayoutUSD += 50; }
      else if (bb.tier === 2) { tier2Count++; totalBonusPayoutUSD += 200; }
      else if (bb.tier === 3) { tier3Count++; totalBonusPayoutUSD += 800; }
      if (bb.close) nearBonusCount++;
    });

    const builders = this.affiliates.filter(a => (a.enrolled || 0) > 0);
    const duplicationRate = builders.length > 0
      ? (builders.reduce((s, b) => s + (b.enrolled || 0), 0) / builders.length).toFixed(1)
      : '0.0';

    const churnWatchlist = this.affiliates
      .filter(a => a.churnRisk && a.churnRisk.isRisk)
      .slice(0, 5);

    return {
      totalAffiliates,
      activeCount: activeAffiliates.length,
      avgActiveVP,
      tier1Count,
      tier2Count,
      tier3Count,
      nearBonusCount,
      totalBonusPayoutUSD,
      duplicationRate,
      churnWatchlist
    };
  }

  getAIStrategicRecommendations(lang = 'es') {
    const recs = [];
    if (!this.affiliates || this.affiliates.length === 0) return recs;

    // 1. Inactivity Alert / Priority Calls
    const churnList = this.affiliates.filter(a => a.churnRisk && a.churnRisk.isRisk);
    if (churnList.length > 0) {
      const top3 = churnList.slice(0, 3).map(a => a.name).join(', ');
      recs.push({
        type: 'churn',
        badge: lang === 'es' ? 'Alerta de Retención' : 'Retention Alert',
        icon: '🛡️',
        color: '#F59E0B',
        title: lang === 'es' ? `Proteger ${churnList.length} afiliados en riesgo de inactividad` : `Protect ${churnList.length} members at risk of inactivity`,
        desc: lang === 'es'
          ? `Afiliados como <strong>${top3}</strong> tuvieron actividad en meses previos y presentan baja este mes. Realizar llamada de seguimiento.`
          : `Members like <strong>${top3}</strong> were active previously but dropped volume this month. Schedule priority check-in.`,
        filterTarget: 'atRisk'
      });
    }

    // 2. Imminent Rank Advancement
    const readyList = this.affiliates.filter(a => a.predictionScore >= 80);
    if (readyList.length > 0) {
      const topReady = readyList.slice(0, 3).map(a => a.name).join(', ');
      recs.push({
        type: 'ready',
        badge: lang === 'es' ? 'Ascenso Inminente' : 'Imminent Rank Up',
        icon: '🚀',
        color: '#10B981',
        title: lang === 'es' ? `${readyList.length} afiliados listos para ascender de rango` : `${readyList.length} affiliates ready to rank up`,
        desc: lang === 'es'
          ? `<strong>${topReady}</strong> tienen más del 80% de probabilidad de calificación. Apóyalos para cerrar los últimos puntos.`
          : `<strong>${topReady}</strong> have >80% advancement probability. Coach them to close their final requirements.`,
        filterTarget: 'ready'
      });
    }

    return recs;
  }

  getKPIs() {
    const total = this.affiliates.length;
    const readyToAdvance = this.affiliates.filter(a => a.predictionScore >= 80).length;
    const closeToPromotion = this.affiliates.filter(a => a.predictionScore >= 50 && a.predictionScore < 80).length;
    const active = this.affiliates.filter(a => (a.vp || 0) >= 100).length;

    const months = this.getMonthKeys();
    let prevTotal = 0, prevReady = 0, prevClose = 0, prevActive = 0;

    if (months.length >= 2) {
      const prevMonth = months[months.length - 2];
      const prevData = this.monthlyData[prevMonth] || [];
      prevTotal = prevData.length;
      prevReady = prevData.filter(a => (a.predictionScore || 0) >= 80).length;
      prevClose = prevData.filter(a => (a.predictionScore || 0) >= 50 && (a.predictionScore || 0) < 80).length;
      prevActive = prevData.filter(a => (a.vp || 0) >= 100).length;
    }

    return {
      total: { value: total, change: total - prevTotal, prevValue: prevTotal },
      readyToAdvance: { value: readyToAdvance, change: readyToAdvance - prevReady, prevValue: prevReady },
      closeToPromotion: { value: closeToPromotion, change: closeToPromotion - prevClose, prevValue: prevClose },
      active: { value: active, change: active - prevActive, prevValue: prevActive }
    };
  }

  getRankDistribution() {
    const dist = {};
    RANKS.forEach(r => { dist[r.id] = 0; });
    this.affiliates.forEach(a => {
      if (Object.prototype.hasOwnProperty.call(dist, a.rankId)) {
        dist[a.rankId]++;
      }
    });
    return dist;
  }

  getMonthlyTrends() {
    const months = this.getMonthKeys();
    const trends = {
      labels: [],
      totalAffiliates: [],
      activeAffiliates: [],
      readyCount: [],
      avgLP3: []
    };

    months.forEach(month => {
      const data = this.monthlyData[month] || [];
      trends.labels.push(month);
      trends.totalAffiliates.push(data.length);
      trends.activeAffiliates.push(data.filter(a => (a.vp || 0) >= 100).length);
      trends.readyCount.push(data.filter(a => (a.predictionScore || 0) >= 80).length);

      const totalLP3 = data.reduce((sum, a) => sum + (a.lp3 || 0), 0);
      trends.avgLP3.push(data.length > 0 ? Math.round(totalLP3 / data.length) : 0);
    });

    return trends;
  }

  getMonthlyReadinessBreakdown() {
    const months = this.getMonthKeys();
    return months.map(month => {
      const data = this.monthlyData[month] || [];
      const ready = data.filter(a => (a.predictionScore || 0) >= 80).length;
      const onTrack = data.filter(a => (a.predictionScore || 0) >= 55 && (a.predictionScore || 0) < 80).length;
      const atRisk = data.filter(a => (a.predictionScore || 0) >= 35 && (a.predictionScore || 0) < 55).length;
      const stalled = data.filter(a => (a.predictionScore || 0) < 35).length;
      return { month, ready, onTrack, atRisk, stalled, total: data.length };
    });
  }

  getConfidenceLevel() {
    const months = this.getMonthKeys().length;
    if (months >= 6) return { level: 'high', dots: 5 };
    if (months >= 4) return { level: 'medium', dots: 3 };
    if (months >= 2) return { level: 'low', dots: 2 };
    return { level: 'none', dots: 1 };
  }

  generateLeaderReport(leaderId, lang = 'es') {
    const affiliates = this.getLeaderAffiliates(leaderId);
    if (!affiliates.length) return '';
    const leaderName = affiliates[0].leaderName;
    const ready = affiliates.filter(a => a.predictionScore >= 80);
    const close = affiliates.filter(a => a.predictionScore >= 50 && a.predictionScore < 80);
    const risk = affiliates.filter(a => a.predictionScore < 50);

    const rankLabel = (id) => (RANKS.find(r => r.id === id)?.name[lang] || id);
    const nextRankLabel = (aff) => {
      const target = this.getTargetRank(aff);
      if (!target) return 'Max';
      const ahead = aff.ranksAhead || 1;
      return ahead >= 2 ? `${target.name[lang]} (+${ahead})` : target.name[lang];
    };
    const factorShortLabel = (f) => {
      const labels = {
        es: { vp: 'VP', enrolled: 'Inscritos', lp3: 'LP 3N', ov: 'OV', legs: `Piernas ${f.legRank ? rankLabel(f.legRank) : ''}`.trim() },
        en: { vp: 'PV', enrolled: 'Enrollees', lp3: '3-Lvl LP', ov: 'OV', legs: `${f.legRank ? rankLabel(f.legRank) + ' ' : ''}Legs`.trim() }
      };
      return labels[lang]?.[f.key] || f.key;
    };

    if (lang === 'es') {
      let text = `📊 Reporte 4Life — Matriculador: ${leaderName}\n`;
      text += `Total afiliados: ${affiliates.length} | Listos: ${ready.length} | Cerca: ${close.length} | Atención: ${risk.length}\n\n`;
      if (ready.length) {
        text += `🚀 LISTOS PARA AVANZAR (${ready.length}):\n`;
        ready.forEach(a => {
          const missing = (a.predictionFactors || [])
            .filter(f => !f.met)
            .map(f => `${factorShortLabel(f)}: faltan ${Math.max(0, f.required - f.current)}`)
            .join(', ');
          const bb = a.builderBonus?.qualified ? ' [Yo y Mis 3 ✓]' : '';
          text += `• ${a.name} (${rankLabel(a.rankId)} → ${nextRankLabel(a)}) — ${a.predictionScore}%${bb}${missing ? ` | Falta: ${missing}` : ' | ¡Meta cumplida!'}\n`;
        });
        text += `\n`;
      }
      if (close.length) {
        text += `📈 CERCA DE PROMOCIÓN (${close.length}):\n`;
        close.forEach(a => {
          text += `• ${a.name} (${rankLabel(a.rankId)} → ${nextRankLabel(a)}) — ${a.predictionScore}% (${a.nextRankProgress?.overall || 0}% requisitos)\n`;
        });
      }
      return text.trim();
    } else {
      let text = `📊 4Life Network Report — Enroller: ${leaderName}\n`;
      text += `Total affiliates: ${affiliates.length} | Ready: ${ready.length} | Close: ${close.length} | Attention: ${risk.length}\n\n`;
      if (ready.length) {
        text += `🚀 READY TO ADVANCE (${ready.length}):\n`;
        ready.forEach(a => {
          const missing = (a.predictionFactors || [])
            .filter(f => !f.met)
            .map(f => `${factorShortLabel(f)}: needs ${Math.max(0, f.required - f.current)} more`)
            .join(', ');
          const bb = a.builderBonus?.qualified ? ' [You & Your 3 ✓]' : '';
          text += `• ${a.name} (${rankLabel(a.rankId)} → ${nextRankLabel(a)}) — ${a.predictionScore}%${bb}${missing ? ` | Missing: ${missing}` : ' | Qualified!'}\n`;
        });
        text += `\n`;
      }
      if (close.length) {
        text += `📈 CLOSE TO PROMOTION (${close.length}):\n`;
        close.forEach(a => {
          text += `• ${a.name} (${rankLabel(a.rankId)} → ${nextRankLabel(a)}) — ${a.predictionScore}% (${a.nextRankProgress?.overall || 0}% reqs)\n`;
        });
      }
      return text.trim();
    }
  }

  // Load rich 6-month persona-based demo data aligned to real 4Life Colombia ranks
  loadDemoData() {
    this.isDemo = true;
    const firstNames = [
      'Valentina', 'Carlos', 'Sofía', 'Diego', 'Camila', 'Andrés', 'Isabella', 'Fernando',
      'Mariana', 'Sebastián', 'Lucía', 'Mateo', 'Daniela', 'Gabriel', 'Paula', 'Nicolás',
      'Laura', 'Alejandro', 'Natalia', 'Ricardo', 'Melissa', 'David', 'Carolina', 'Jorge',
      'Andrea', 'Oscar', 'Elena', 'Tomás', 'Juliana', 'Felipe', 'Sara', 'Emilio'
    ];
    const lastNames = [
      'Torres', 'Mendoza', 'Vargas', 'Castro', 'Rojas', 'Morales', 'Herrera', 'Cruz',
      'Silva', 'Ortiz', 'Jiménez', 'Reyes', 'Navarro', 'Romero', 'Delgado', 'Paredes',
      'Gómez', 'Díaz', 'Peña', 'Salazar', 'Acosta', 'Cabrera', 'Vega', 'Medina',
      'Cárdenas', 'Aguilar', 'Suárez', 'Ríos', 'Cortés', 'Ibarra', 'León', 'Pardo'
    ];

    const leaders = [
      { id: 'L001', name: 'Carlos García', rank: 'presidential_elite' },
      { id: 'L002', name: 'María Rodríguez', rank: 'gold' },
      { id: 'L003', name: 'Juan Martínez', rank: 'diamond_elite' },
      { id: 'L004', name: 'Ana López', rank: 'bronze' }
    ];

    // Define 30 consistent affiliate personas with realistic trajectories
    const archetypes = [
      'ready_surge', 'ready_surge', 'ready_steady', 'ready_steady', 'ready_surge', 'ready_steady',
      'close_up', 'close_up', 'close_up', 'close_steady', 'close_up', 'close_steady', 'close_up', 'close_steady',
      'steady_mid', 'steady_mid', 'steady_mid', 'steady_mid', 'steady_mid', 'steady_mid',
      'cooling', 'cooling', 'cooling', 'cooling', 'cooling',
      'stalled', 'stalled', 'stalled', 'stalled', 'stalled'
    ];

    // Rich multi-level 4Life tree hierarchy: Upline -> TÚ -> Frontline Legs -> Level 2 -> Level 3 -> Level 4
    const demoHierarchy = [
      // Carlos García (L001 - Presidencial Élite)
      { id: 'A001', sponsorId: 'L001', leaderIdx: 0, rankIdx: 4 }, // Diamante (Pierna 1)
      { id: 'A002', sponsorId: 'L001', leaderIdx: 0, rankIdx: 3 }, // Constructor Élite (Pierna 2)
      { id: 'A003', sponsorId: 'L001', leaderIdx: 0, rankIdx: 2 }, // Constructor (Pierna 3)
      { id: 'A004', sponsorId: 'L001', leaderIdx: 0, rankIdx: 1 }, // Asociado (Pierna 4)
      { id: 'A005', sponsorId: 'A001', leaderIdx: 0, rankIdx: 3 }, // Constructor Élite (L2 Pierna 1)
      { id: 'A006', sponsorId: 'A001', leaderIdx: 0, rankIdx: 2 }, // Constructor (L2 Pierna 1)
      { id: 'A007', sponsorId: 'A005', leaderIdx: 0, rankIdx: 1 }, // Asociado (L3 Pierna 1)
      { id: 'A008', sponsorId: 'A006', leaderIdx: 0, rankIdx: 1 }, // Asociado (L3 Pierna 1)
      { id: 'A009', sponsorId: 'A007', leaderIdx: 0, rankIdx: 0 }, // Afiliado (L4 Profundidad)
      { id: 'A010', sponsorId: 'A002', leaderIdx: 0, rankIdx: 2 }, // Constructor (L2 Pierna 2)
      { id: 'A011', sponsorId: 'A002', leaderIdx: 0, rankIdx: 1 }, // Asociado (L2 Pierna 2)
      { id: 'A012', sponsorId: 'A010', leaderIdx: 0, rankIdx: 0 }, // Afiliado (L3 Pierna 2)
      { id: 'A013', sponsorId: 'A003', leaderIdx: 0, rankIdx: 1 }, // Asociado (L2 Pierna 3)
      { id: 'A014', sponsorId: 'A003', leaderIdx: 0, rankIdx: 1 }, // Asociado (L2 Pierna 3)
      { id: 'A015', sponsorId: 'A013', leaderIdx: 0, rankIdx: 0 }, // Afiliado (L3 Pierna 3)
      // María Rodríguez (L002 - Oro)
      { id: 'A016', sponsorId: 'L002', leaderIdx: 1, rankIdx: 5 }, // Diamante Élite (Pierna 1)
      { id: 'A017', sponsorId: 'L002', leaderIdx: 1, rankIdx: 3 }, // Constructor Élite (Pierna 2)
      { id: 'A018', sponsorId: 'L002', leaderIdx: 1, rankIdx: 2 }, // Constructor (Pierna 3)
      { id: 'A019', sponsorId: 'A016', leaderIdx: 1, rankIdx: 2 }, // Constructor (L2 Pierna 1)
      { id: 'A020', sponsorId: 'A016', leaderIdx: 1, rankIdx: 1 }, // Asociado (L2 Pierna 1)
      { id: 'A021', sponsorId: 'A019', leaderIdx: 1, rankIdx: 0 }, // Afiliado (L3 Pierna 1)
      { id: 'A022', sponsorId: 'A017', leaderIdx: 1, rankIdx: 1 }, // Asociado (L2 Pierna 2)
      // Juan Martínez (L003 - Diamante Élite)
      { id: 'A023', sponsorId: 'L003', leaderIdx: 2, rankIdx: 3 }, // Constructor Élite (Pierna 1)
      { id: 'A024', sponsorId: 'L003', leaderIdx: 2, rankIdx: 2 }, // Constructor (Pierna 2)
      { id: 'A025', sponsorId: 'A023', leaderIdx: 2, rankIdx: 1 }, // Asociado (L2 Pierna 1)
      { id: 'A026', sponsorId: 'A023', leaderIdx: 2, rankIdx: 0 }, // Afiliado (L2 Pierna 1)
      // Ana López (L004 - Bronce)
      { id: 'A027', sponsorId: 'L004', leaderIdx: 3, rankIdx: 3 }, // Constructor Élite (Pierna 1)
      { id: 'A028', sponsorId: 'L004', leaderIdx: 3, rankIdx: 2 }, // Constructor (Pierna 2)
      { id: 'A029', sponsorId: 'A027', leaderIdx: 3, rankIdx: 1 }, // Asociado (L2 Pierna 1)
      { id: 'A030', sponsorId: 'A028', leaderIdx: 3, rankIdx: 0 }  // Afiliado (L2 Pierna 2)
    ];

    const personas = [];
    for (let i = 0; i < 30; i++) {
      const hNode = demoHierarchy[i];
      const rankIdx = hNode.rankIdx;
      const leader = leaders[hNode.leaderIdx];
      personas.push({
        id: hNode.id,
        name: `${firstNames[i]} ${lastNames[i]}`,
        email: `${firstNames[i].toLowerCase()}.${lastNames[i].toLowerCase()}@email.com`,
        phone: `+57 3${10 + (i % 9)}${String(1234567 + i * 13579).slice(0, 7)}`,
        joinDate: `2025-${String(4 + (i % 8)).padStart(2, '0')}-${String(5 + (i % 20)).padStart(2, '0')}`,
        rankId: RANKS[rankIdx].id,
        nextRank: RANKS[rankIdx + 1],
        sponsorId: hNode.sponsorId,
        leaderId: leader.id,
        leaderName: leader.name,
        leaderRank: leader.rank,
        archetype: archetypes[i]
      });
    }

    const months = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
    this.monthlyData = {};

    months.forEach((month, mIdx) => {
      const records = [];
      const activePersonas = mIdx < 2 ? personas.slice(0, 26 + mIdx * 2) : personas;

      activePersonas.forEach((p, idx) => {
        const req = p.nextRank.requirements;
        const t = mIdx / 5; // 0.0 -> 1.0 over 6 months
        const wave = Math.sin((idx + 1) * 1.7 + mIdx * 0.9) * 0.06;

        let vp = 100, lp3Frac = 0.5, ovMul = 1.45, enrFrac = 0.5, legsFrac = 0;

        switch (p.archetype) {
          case 'ready_surge':
            vp = 115 + mIdx * 12;
            lp3Frac = 0.58 + t * 0.45 + wave;
            ovMul = 1.55 + t * 0.35;
            enrFrac = 0.6 + t * 0.45;
            legsFrac = t >= 0.7 ? 1.0 : 0.5;
            break;
          case 'ready_steady':
            vp = 105 + mIdx * 8;
            lp3Frac = 0.72 + t * 0.28 + wave * 0.5;
            ovMul = 1.48 + t * 0.25;
            enrFrac = 0.8 + t * 0.25;
            legsFrac = t >= 0.6 ? 1.0 : 0.5;
            break;
          case 'close_up':
            vp = 100 + mIdx * 5;
            lp3Frac = 0.44 + t * 0.38 + wave;
            ovMul = 1.38 + t * 0.18;
            enrFrac = 0.5 + t * 0.35;
            legsFrac = t >= 0.5 ? 0.5 : 0;
            break;
          case 'close_steady':
            vp = 100 + (mIdx % 2) * 12;
            lp3Frac = 0.55 + t * 0.17 + wave;
            ovMul = 1.35 + t * 0.12;
            enrFrac = 0.68;
            legsFrac = 0.5;
            break;
          case 'steady_mid':
            vp = mIdx >= 1 ? 100 : 85;
            lp3Frac = 0.36 + t * 0.16 + wave;
            ovMul = 1.28;
            enrFrac = 0.48;
            legsFrac = 0;
            break;
          case 'cooling':
            vp = 115 - mIdx * 9;
            lp3Frac = 0.62 - t * 0.26 + wave;
            ovMul = 1.32 - t * 0.1;
            enrFrac = 0.4;
            legsFrac = 0;
            break;
          case 'stalled':
          default:
            vp = 58 - mIdx * 4;
            lp3Frac = 0.22 - t * 0.08 + wave * 0.5;
            ovMul = 1.15;
            enrFrac = 0.15;
            legsFrac = 0;
            break;
        }

        // Realistic LP3 baseline even when nextRank has lp3 === 0 (e.g. Associate / Builder)
        const targetLP3 = req.lp3 > 0 ? req.lp3 : (p.nextRank.id === 'builder' ? 650 : 250);
        const targetEnr = req.enrolled || 1;
        const targetLegs = req.legs || 0;

        const lp3Val = Math.max(vp, Math.round(targetLP3 * Math.max(0.15, lp3Frac)));
        const ovVal = Math.max(lp3Val, Math.round(lp3Val * ovMul));
        const enrVal = Math.max(0, Math.round(targetEnr * Math.max(0, enrFrac)));
        const legsVal = targetLegs > 0 ? Math.min(targetLegs, Math.round(targetLegs * legsFrac)) : (p.rankId === 'diamond' && legsFrac >= 0.8 ? 1 : 0);

        records.push({
          id: p.id,
          name: p.name,
          email: p.email,
          phone: p.phone,
          joinDate: p.joinDate,
          rankId: p.rankId,
          vp: Math.max(25, Math.round(vp)),
          lp3: lp3Val,
          ov: ovVal,
          enrolled: enrVal,
          qualifiedLegs: legsVal,
          sponsorId: p.sponsorId,
          leaderId: p.leaderId,
          leaderName: p.leaderName,
          leaderRank: p.leaderRank,
          predictionScore: 0,
          status: 'active'
        });
      });

      this.monthlyData[month] = records;
    });

    const latestMonth = this.getLatestMonth();
    this.affiliates = this.monthlyData[latestMonth].map(r => ({ ...r }));
    this.runPredictions();
    this.buildSearchIndex();
    this.save();
  }
}

// ============= CSV PARSER (for imports) =============
class CSVParser {
  static detectDelimiter(headerLine) {
    const commas = (headerLine.match(/,/g) || []).length;
    const semicolons = (headerLine.match(/;/g) || []).length;
    const tabs = (headerLine.match(/\t/g) || []).length;
    if (semicolons > commas && semicolons >= tabs) return ';';
    if (tabs > commas && tabs > semicolons) return '\t';
    return ',';
  }

  static parse(text, delimiter = null) {
    const cleanText = text.replace(/^\uFEFF/, '');
    const lines = cleanText.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return [];

    const sep = delimiter || CSVParser.detectDelimiter(lines[0]);
    const headers = CSVParser.parseLine(lines[0], sep);
    const records = [];

    for (let i = 1; i < lines.length; i++) {
      const values = CSVParser.parseLine(lines[i], sep);
      if (values.length >= 2) {
        const record = {};
        headers.forEach((h, idx) => {
          record[h.trim().toLowerCase()] = values[idx]?.trim() || '';
        });
        records.push(record);
      }
    }

    return records;
  }

  static parseLine(line, delimiter) {
    const values = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === delimiter && !inQuotes) {
        values.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current);
    return values;
  }

  static mapToAffiliate(record) {
    const getField = (rec, ...keys) => {
      for (const key of keys) {
        const val = rec[key] ?? rec[key.toLowerCase()] ?? rec[key.toUpperCase()];
        if (val !== undefined && val !== '') return val;
      }
      return '';
    };

    const rankId = CSVParser.normalizeRank(
      getField(record, 'rank', 'rango', 'rank_id', 'rankid', 'rango_actual', 'current_rank')
    );

    // Smart metric resolution: prefer VP + LP3 + OV; stay compatible with legacy CSVs using lp/bv/gv
    const explicitVP = getField(record, 'vp', 'pv', 'volumen_principal', 'principal_volume', 'primary_volume', 'puntos_principales', 'pb');
    const explicitLP3 = getField(record, 'lp3', 'lp_3', 'lp_3_niveles', 'lp_3niveles', 'lp_3levels', 'three_level_lp', 'volumen_3_niveles', 'lp', 'life_points');
    const legacyBV = getField(record, 'bv', 'business_volume', 'volumen_negocio');

    let vp = parseFloat(explicitVP);
    let lp3 = parseFloat(explicitLP3);

    if (isNaN(vp) && !isNaN(parseFloat(legacyBV))) {
      // Legacy file format: lp was personal volume, bv was team volume
      vp = parseFloat(getField(record, 'lp', 'life_points', 'puntos_vida')) || 0;
      lp3 = parseFloat(legacyBV) || 0;
    } else {
      vp = isNaN(vp) ? 0 : vp;
      lp3 = !isNaN(lp3) ? lp3 : (parseFloat(legacyBV) || 0);
    }

    const ov = parseFloat(getField(record, 'ov', 'vo', 'organizational_volume', 'volumen_organizacional', 'gv', 'group_volume', 'volumen_grupal')) || Math.max(lp3, vp);
    const enrolled = parseInt(getField(record, 'enrolled', 'enrolled_frontline', 'inscritos', 'inscritos_frontales', 'enrollments', 'enrolados', 'inscripciones')) || 0;
    const qualifiedLegs = parseInt(getField(record, 'qualified_legs', 'legs', 'piernas', 'piernas_calificadas')) || 0;
    const sponsorId = getField(record, 'sponsor_id', 'id_patrocinador', 'patrocinador_id', 'sponsorid', 'sponsor', 'parent_id');
    const leaderId = getField(record, 'leader_id', 'id_lider', 'leaderid') || sponsorId;

    return {
      id: getField(record, 'id', 'affiliate_id', 'id_afiliado', 'affiliateid'),
      name: getField(record, 'name', 'nombre', 'full_name', 'nombre_completo'),
      email: getField(record, 'email', 'correo', 'e-mail'),
      phone: getField(record, 'phone', 'telefono', 'teléfono', 'tel'),
      joinDate: getField(record, 'join_date', 'fecha_inscripcion', 'fecha_ingreso', 'enrollment_date'),
      rankId: rankId,
      vp,
      lp3,
      ov,
      enrolled,
      qualifiedLegs,
      sponsorId: sponsorId || leaderId,
      leaderId: leaderId || sponsorId,
      leaderName: getField(record, 'leader_name', 'nombre_lider', 'sponsor_name', 'sponsor'),
      leaderRank: CSVParser.normalizeRank(
        getField(record, 'leader_rank', 'rango_lider', 'sponsor_rank')
      ),
      predictionScore: 0,
      status: 'active'
    };
  }

  static normalizeRank(rankStr) {
    if (!rankStr) return 'affiliate';
    const normalized = String(rankStr)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[_-]+/g, ' ')
      .trim();

    const mapping = {
      'affiliate': 'affiliate', 'afiliado': 'affiliate', 'cliente preferente': 'affiliate', 'preferred customer': 'affiliate', 'nuevo': 'affiliate',
      'associate': 'associate', 'asociado': 'associate',
      'builder': 'builder', 'constructor': 'builder',
      'builder elite': 'builder_elite', 'constructor elite': 'builder_elite',
      'diamond': 'diamond', 'diamante': 'diamond', 'director': 'diamond',
      'diamond elite': 'diamond_elite', 'diamante elite': 'diamond_elite',
      'presidential': 'presidential', 'presidential diamond': 'presidential', 'presidencial': 'presidential', 'diamante presidencial': 'presidential',
      'presidential elite': 'presidential_elite', 'presidencial elite': 'presidential_elite', 'diamante presidencial elite': 'presidential_elite',
      'bronze': 'bronze', 'bronze international': 'bronze', 'bronce': 'bronze', 'diamante internacional': 'bronze', 'international diamond': 'bronze',
      'bronze elite': 'bronze_elite', 'bronce elite': 'bronze_elite',
      'silver': 'silver', 'plata': 'silver',
      'silver elite': 'silver_elite', 'plata elite': 'silver_elite',
      'gold': 'gold', 'gold international': 'gold', 'gold international diamond': 'gold', 'oro': 'gold', 'diamante internacional oro': 'gold',
      'gold elite': 'gold_elite', 'oro elite': 'gold_elite',
      'platinum': 'platinum', 'platinum international': 'platinum', 'platinum international diamond': 'platinum', 'platino': 'platinum', 'diamante internacional platino': 'platinum',
      'platinum elite': 'platinum_elite', 'platino elite': 'platinum_elite', 'crown diamond': 'platinum_elite', 'corona diamante': 'platinum_elite'
    };
    return mapping[normalized] || 'affiliate';
  }
}

// ============= TEMPLATE GENERATOR =============
class TemplateGenerator {
  static generateCSV() {
    const headers = [
      'id', 'name', 'email', 'phone', 'join_date', 'rank',
      'vp', 'lp3', 'ov', 'enrolled', 'qualified_legs',
      'sponsor_id', 'leader_id', 'leader_name', 'leader_rank'
    ];

    const exampleRows = [
      ['A001', 'Juan García', 'juan@email.com', '+57 300 123 4567', '2026-01-15', 'Diamante', '125', '3200', '5450', '6', '0', 'L001', 'L001', 'Carlos López', 'Presidencial'],
      ['A002', 'María Rodríguez', 'maria@email.com', '+57 310 987 6543', '2026-03-20', 'Constructor Élite', '150', '1800', '3200', '4', '0', 'A001', 'L001', 'Carlos López', 'Presidencial'],
      ['A003', 'Pedro Martínez', 'pedro@email.com', '+57 320 456 7890', '2026-05-10', 'Asociado', '100', '350', '480', '2', '0', 'A002', 'L001', 'Carlos López', 'Presidencial']
    ];

    let csv = headers.join(',') + '\n';
    exampleRows.forEach(row => {
      csv += row.join(',') + '\n';
    });

    return csv;
  }

  static downloadTemplate() {
    const csv = TemplateGenerator.generateCSV();
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '4Life_Template_Import.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
}

const store = new DataStore();
