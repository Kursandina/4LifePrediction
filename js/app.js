// Organigrama oculto por ahora (requiere más datos). Poner en true para volver a mostrarlo.
const SHOW_ORGANIZATION = false;
/* ============================================
   4Life Predict - Modern UI & SVG Chart Engine
   ============================================ */

const AppState = {
  currentPage: 'dashboard',
  currentLang: localStorage.getItem('4life_lang') || 'es',
  currentTheme: localStorage.getItem('4life_theme') || 'light',
  sidebarCollapsed: localStorage.getItem('4life_sidebar_collapsed') === '1',
  showStatExplanations: localStorage.getItem('4life_show_explanations') !== '0',
  selectedAffiliate: null,
  selectedLeader: null,
  trendMetric: 'avgLP3',     // 'avgLP3' | 'active' | 'ready'
  detailMetric: 'lp3',       // 'lp3' | 'ov' | 'vp'
  orgFocusId: null,          // Focused person (TÚ) for organization tree
  orgFilter: 'all',          // 'all' | 'compliant' | 'nonCompliant' | 'ready'
  predEtaFilter: 'all',      // 'all' | 'this_month' | 'one_month' | 'two_months' | 'three_plus'
  predPage: 1,
  filters: {
    rank: 'all',
    status: 'all',
    leader: 'all',
    search: '',
    page: 1,
    pageSize: 50
  }
};

// ============= TRANSLATION HELPER =============
function t(key) {
  return i18n[AppState.currentLang]?.[key] || key;
}

function getRankName(rankId) {
  const rank = RANKS.find(r => r.id === rankId);
  if (!rank) return rankId;
  return rank.name[AppState.currentLang] || rank.name.en;
}

function getGreeting() {
  const hour = bogNow().getHours();
  if (hour < 12) return t('greeting');
  if (hour < 18) return t('greetingAfternoon');
  return t('greetingEvening');
}

// ============= INITIALIZATION =============
document.addEventListener('DOMContentLoaded', () => {
  applyTheme(AppState.currentTheme);
  initApp();

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (AppState.currentPage === 'dashboard' && store.affiliates.length > 0) {
        renderDashboardCharts();
      } else if (AppState.currentPage === 'affiliate-detail' && AppState.selectedAffiliate) {
        renderAffiliateHistoryChart(AppState.selectedAffiliate);
      }
    }, 150);
  });
});

async function initApp() {
  applySidebarState();
  applyExplanationsState();
  renderSidebar();
  renderHeader();

  // Esperar verificación de sesión antes de pedir /data/dataset.json (evita 401 en consola sin login)
  const authReady = (typeof window.AUTH_READY !== 'undefined') ? await window.AUTH_READY : true;

  // Si no hay afiliados o está en demo, intentar cargar dataset del servidor Python
  if (authReady && (store.affiliates.length === 0 || store.isDemo)) {
    const loaded = await store.loadFromServerDataset();
    if (loaded) {
      console.log('⚡ Dataset local cargado automáticamente desde el servidor Python');
      renderSidebar();
      renderHeader();
    }
  }

  navigateTo('dashboard');
  updateLanguageUI();
}

// ============= THEME & LANGUAGE =============
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  AppState.currentTheme = theme;
  localStorage.setItem('4life_theme', theme);
}

function toggleTheme() {
  const newTheme = AppState.currentTheme === 'light' ? 'dark' : 'light';
  applyTheme(newTheme);
  renderSidebar();
  renderHeader();
  if (AppState.currentPage === 'dashboard' && store.affiliates.length > 0) {
    renderDashboardCharts();
  } else if (AppState.currentPage === 'affiliate-detail' && AppState.selectedAffiliate) {
    renderAffiliateHistoryChart(AppState.selectedAffiliate);
  }
}

function toggleLanguage() {
  AppState.currentLang = AppState.currentLang === 'es' ? 'en' : 'es';
  localStorage.setItem('4life_lang', AppState.currentLang);
  renderSidebar();
  renderHeader();
  updateLanguageUI();
  navigateTo(AppState.currentPage, AppState.currentPage === 'affiliate-detail' ? AppState.selectedAffiliate : AppState.selectedLeader);
}

function updateLanguageUI() {
  const langBtn = document.getElementById('langToggle');
  if (langBtn) {
    langBtn.innerHTML = `${uiIcon('globe', 15)} <span>${AppState.currentLang === 'es' ? 'EN' : 'ES'}</span>`;
  }
}

// ============= NAVIGATION =============
function navigateTo(page, data = null) {
  AppState.currentPage = page;
  toggleMobileSidebar(false);

  const navPage = page === 'affiliate-detail'
    ? 'affiliates'
    : (page === 'leader-detail' ? 'leaders' : page);

  document.querySelectorAll('.sidebar-nav a').forEach(a => {
    a.classList.toggle('active', a.dataset.page === navPage);
  });

  const contentArea = document.getElementById('contentArea');
  if (contentArea) {
    contentArea.scrollTop = 0;
  }

  switch (page) {
    case 'dashboard':
      contentArea.innerHTML = renderDashboard();
      initDashboardCharts();
      break;
    case 'affiliates':
      contentArea.innerHTML = renderAffiliatesPage();
      break;
    case 'affiliate-detail':
      AppState.selectedAffiliate = data;
      contentArea.innerHTML = renderAffiliateDetail(data);
      initAffiliateDetailCharts(data);
      break;
    case 'leaders':
      contentArea.innerHTML = renderLeadersPage();
      break;
    case 'leader-detail':
      AppState.selectedLeader = data;
      contentArea.innerHTML = renderLeaderDetail(data);
      break;
    case 'import':
      contentArea.innerHTML = renderImportPage();
      initUploadZone();
      break;
    case 'predictions':
      contentArea.innerHTML = renderPredictionsPage();
      break;
    case 'analysis':
      renderAnalysisPage();
      break;
    case 'organization':
      if (data) AppState.orgFocusId = data;
      contentArea.innerHTML = renderOrganizationPage(AppState.orgFocusId);
      break;
    case 'today':
      contentArea.innerHTML = renderTodayPage();
      break;
    case 'opportunities':
      contentArea.innerHTML = renderOpportunitiesPage();
      break;
    case 'settings':
      contentArea.innerHTML = renderSettingsPage();
      break;
    case 'email-generator':
      // Oculto: los informes no traen correos. El código se conserva por si algún día se cargan.
      AppState.currentPage = 'today';
      contentArea.innerHTML = renderTodayPage();
      break;
    default:
      contentArea.innerHTML = renderDashboard();
      initDashboardCharts();
  }
}

function applySidebarState() {
  const sidebar = document.getElementById('sidebar');
  const layout = (document.querySelector && document.querySelector('.app-layout')) || null;
  if (sidebar && sidebar.classList) sidebar.classList.toggle('collapsed', AppState.sidebarCollapsed);
  if (layout && layout.classList) layout.classList.toggle('sidebar-collapsed', AppState.sidebarCollapsed);
}

function applyExplanationsState() {
  const root = document.documentElement;
  if (root && root.classList) {
    root.classList.toggle('hide-stat-explanations', !AppState.showStatExplanations);
  }
}

function toggleStatExplanations(forceVal = null) {
  AppState.showStatExplanations = forceVal !== null ? Boolean(forceVal) : !AppState.showStatExplanations;
  try { localStorage.setItem('4life_show_explanations', AppState.showStatExplanations ? '1' : '0'); } catch (e) { /* nada */ }
  applyExplanationsState();
  if (AppState.currentPage === 'settings') {
    const area = document.getElementById('contentArea');
    if (area) area.innerHTML = renderSettingsPage();
  }
  if (typeof showToast === 'function') {
    const es = AppState.currentLang === 'es';
    showToast(
      AppState.showStatExplanations
        ? (es ? 'Explicaciones de estadísticas activadas' : 'Statistical explanations enabled')
        : (es ? 'Explicaciones de estadísticas ocultadas' : 'Statistical explanations hidden'),
      'success'
    );
  }
}

function renderSettingsPage() {
  const es = AppState.currentLang === 'es';
  const on = Boolean(AppState.showStatExplanations);
  return `
    <div class="page-header">
      <div>
        <h1 class="page-title-icon">${uiIcon('settings', 24)} ${es ? 'Configuración' : 'Settings'}</h1>
        <p>${es ? 'Personaliza la visibilidad de textos explicativos, apariencia e interfaz.' : 'Customize explanation visibility, appearance and interface preferences.'}</p>
      </div>
    </div>

    <div class="grid-2" style="max-width:980px;">
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title" style="display:flex; align-items:center; gap:8px;">${uiIcon('info', 18)} ${es ? 'Textos explicativos de estadísticas' : 'Statistic source explanations'}</div>
            <div class="card-subtitle">${es ? 'Controla si quieres ver los recuadros que explican de dónde sale cada gráfica y métrica en toda la app.' : 'Control whether boxes explaining where each metric comes from are visible across the app.'}</div>
          </div>
        </div>
        <label class="settings-toggle-row">
          <div>
            <div style="font-weight:700; font-size:0.92rem; color:var(--text-primary);">${es ? 'Mostrar explicaciones "De dónde salen estos datos"' : 'Show "Where this data comes from" explanations'}</div>
            <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;">
              ${on
                ? (es ? 'Activado: se muestran las notas metodológicas debajo de KPIs, gráficas y modelo.' : 'On: methodological notes are shown under KPIs, charts and model.')
                : (es ? 'Desactivado: interfaz ultra limpia, enfocada solo en cifras y gráficas.' : 'Off: ultra-clean UI focused strictly on numbers and charts.')}
            </div>
          </div>
          <span class="ios-switch">
            <input type="checkbox" ${on ? 'checked' : ''} onchange="toggleStatExplanations(this.checked)">
            <span class="ios-slider"></span>
          </span>
        </label>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title" style="display:flex; align-items:center; gap:8px;">${uiIcon('sun', 18)} ${es ? 'Apariencia e idioma' : 'Appearance & Language'}</div>
            <div class="card-subtitle">${es ? 'Ajustes visuales estilo macOS Liquid Glass.' : 'macOS Liquid Glass visual preferences.'}</div>
          </div>
        </div>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div class="settings-toggle-row" style="cursor:pointer;" onclick="toggleTheme(); navigateTo('settings')">
            <div>
              <div style="font-weight:700; font-size:0.9rem;">${es ? 'Tema actual' : 'Current theme'}: ${AppState.currentTheme === 'light' ? t('lightMode') : t('darkMode')}</div>
              <div style="font-size:0.76rem; color:var(--text-muted);">${es ? 'Alternar entre modo claro y oscuro' : 'Switch between light and dark mode'}</div>
            </div>
            <span class="btn btn-secondary btn-sm">${uiIcon(AppState.currentTheme === 'light' ? 'moon' : 'sun', 15)} ${es ? 'Cambiar' : 'Switch'}</span>
          </div>
          <div class="settings-toggle-row" style="cursor:pointer;" onclick="toggleLanguage()">
            <div>
              <div style="font-weight:700; font-size:0.9rem;">${es ? 'Idioma' : 'Language'}: ${AppState.currentLang === 'es' ? 'Español' : 'English'}</div>
              <div style="font-size:0.76rem; color:var(--text-muted);">${es ? 'Cambiar idioma de textos y etiquetas' : 'Switch UI language'}</div>
            </div>
            <span class="btn btn-secondary btn-sm">${uiIcon('globe', 15)} ${AppState.currentLang === 'es' ? 'EN' : 'ES'}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function toggleSidebarCollapse() {
  AppState.sidebarCollapsed = !AppState.sidebarCollapsed;
  try { localStorage.setItem('4life_sidebar_collapsed', AppState.sidebarCollapsed ? '1' : '0'); } catch (e) { /* nada */ }
  applySidebarState();
  renderSidebar();
}

// ============= SIDEBAR =============
function renderSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  const hasData = store.affiliates.length > 0;
  let readyCount = 0;
  for (let i = 0; i < store.affiliates.length; i++) {
    if (store.affiliates[i].predictionScore >= 80) readyCount++;
  }
  const es = AppState.currentLang === 'es';

  sidebar.innerHTML = `
    <div class="sidebar-brand">
      <div class="brand-icon" onclick="navigateTo('dashboard')" title="4Life Predict">4L</div>
      <div class="brand-info">
        <div class="brand-text">4Life Predict</div>
        <div class="brand-sub">Intelligence Hub</div>
      </div>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-section-title">MENU</div>
      <ul class="sidebar-nav">
        <li>
          <a data-page="dashboard" title="${t('dashboard')}" onclick="navigateTo('dashboard')" class="${AppState.currentPage === 'dashboard' ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('dashboard', 18)}</span>
            <span class="nav-label">${t('dashboard')}</span>
          </a>
        </li>
        <li>
          <a data-page="today" title="Qué hacer hoy" onclick="navigateTo('today')" class="${AppState.currentPage === 'today' ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('today', 18)}</span>
            <span class="nav-label">Qué hacer hoy</span>
          </a>
        </li>
        <li>
          <a data-page="opportunities" title="${es ? 'Oportunidades' : 'Opportunities'}" onclick="navigateTo('opportunities')" class="${AppState.currentPage === 'opportunities' ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('trendUp', 18)}</span>
            <span class="nav-label">${es ? 'Oportunidades' : 'Opportunities'}</span>
          </a>
        </li>
        <li>
          <a data-page="affiliates" title="${t('affiliates')}" onclick="navigateTo('affiliates')" class="${['affiliates', 'affiliate-detail'].includes(AppState.currentPage) ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('affiliates', 18)}</span>
            <span class="nav-label">${t('affiliates')}</span>
            ${hasData ? `<span class="nav-badge">${store.affiliates.length}</span>` : ''}
          </a>
        </li>
        ${SHOW_ORGANIZATION ? `<li>
          <a data-page="organization" title="${t('organization')}" onclick="navigateTo('organization')" class="${AppState.currentPage === 'organization' ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('tree', 18)}</span>
            <span class="nav-label">${t('organization')}</span>
          </a>
        </li>` : ''}
        <li>
          <a data-page="leaders" title="${t('leaders')}" onclick="navigateTo('leaders')" class="${['leaders', 'leader-detail'].includes(AppState.currentPage) ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('leaders', 18)}</span>
            <span class="nav-label">${t('leaders')}</span>
          </a>
        </li>
        <li>
          <a data-page="analysis" title="${es ? 'Métricas' : 'Metrics'}" onclick="navigateTo('analysis')" class="${AppState.currentPage === 'analysis' ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('metrics', 18)}</span>
            <span class="nav-label">${es ? 'Métricas' : 'Metrics'}</span>
          </a>
        </li>
        <li>
          <a data-page="predictions" title="${t('predictions')}" onclick="navigateTo('predictions')" class="${AppState.currentPage === 'predictions' ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('predictions', 18)}</span>
            <span class="nav-label">${t('predictions')}</span>
            ${readyCount > 0 ? `<span class="nav-badge">${readyCount}</span>` : ''}
          </a>
        </li>
      </ul>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-section-title">${t('settings').toUpperCase()}</div>
      <ul class="sidebar-nav">
        <li>
          <a data-page="import" title="${t('importData')}" onclick="navigateTo('import')" class="${AppState.currentPage === 'import' ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('import', 18)}</span>
            <span class="nav-label">${t('importData')}</span>
          </a>
        </li>
        <li>
          <a data-page="settings" title="${es ? 'Configuración' : 'Settings'}" onclick="navigateTo('settings')" class="${AppState.currentPage === 'settings' ? 'active' : ''}">
            <span class="nav-icon">${uiIcon('settings', 18)}</span>
            <span class="nav-label">${es ? 'Configuración' : 'Settings'}</span>
          </a>
        </li>
      </ul>
    </div>

    <div class="sidebar-footer">
      <div class="sidebar-user" onclick="toggleTheme()" title="${AppState.currentTheme === 'light' ? t('lightMode') : t('darkMode')} — ${t('clickToSwitch')}">
        <div class="user-avatar">${uiIcon(AppState.currentTheme === 'light' ? 'sun' : 'moon', 17)}</div>
        <div class="user-info">
          <div class="user-name">${AppState.currentTheme === 'light' ? t('lightMode') : t('darkMode')}</div>
          <div class="user-role">${t('clickToSwitch')}</div>
        </div>
      </div>
    </div>
  `;
  applySidebarState();
}

// ============= HEADER =============
function renderHeader() {
  const header = document.getElementById('mainHeader');
  header.innerHTML = `
    <div class="header-left">
      <button class="mobile-toggle" onclick="toggleMobileSidebar()" aria-label="Menu">${uiIcon('menu', 18)}</button>
      <button class="header-btn desktop-sidebar-btn" onclick="toggleSidebarCollapse()" title="${AppState.currentLang === 'es' ? 'Mostrar / ocultar menú' : 'Toggle sidebar'}" aria-label="Toggle sidebar">${uiIcon('sidebar', 17)}</button>
      <div class="header-search">
        <span class="search-icon">${uiIcon('search', 16)}</span>
        <input type="search" placeholder="${t('search')}" id="globalSearch" value="${AppState.filters.search}" oninput="handleGlobalSearch(this.value)">
      </div>
      <button class="header-btn search-open-btn" onclick="openSearchModal()" aria-label="${t('search')}" title="${t('search')}">${uiIcon('search', 17)}</button>
    </div>
    <div class="header-right">
      <button class="lang-toggle" id="langToggle" onclick="toggleLanguage()">
        ${uiIcon('globe', 15)} <span>${AppState.currentLang === 'es' ? 'EN' : 'ES'}</span>
      </button>
      <button class="header-btn hide-on-phone" onclick="toggleTheme()" title="Toggle Theme">
        ${uiIcon(AppState.currentTheme === 'light' ? 'moon' : 'sun', 17)}
      </button>
      <button class="header-btn hide-on-phone" onclick="navigateTo('import')" title="${t('importData')}">
        ${uiIcon('import', 17)}
      </button>
      <div class="header-profile">
        <div class="header-profile-avatar">4L</div>
        <div class="header-profile-text">
          <small>Intelligence Hub</small>
          <strong>4Life Network</strong>
        </div>
      </div>
    </div>
  `;
}

function setPredEtaFilter(code) {
  AppState.predEtaFilter = code;
  const contentArea = document.getElementById('contentArea');
  if (contentArea) {
    contentArea.innerHTML = renderPredictionsPage();
  }
}

function renderLeadersList() {
  const leaders = store.getUniqueLeaders();
  if (leaders.length === 0) {
    return `<div style="text-align:center; padding:20px; color:var(--text-muted); font-size:0.875rem;">
      ${AppState.currentLang === 'es' ? 'Sin datos de líderes' : 'No leader data'}
    </div>`;
  }

  const bgColors = ['#6C47FF', '#FF8A34', '#06D6B8', '#3B82F6', '#EC4899'];

  return leaders.slice(0, 4).map((leader, idx) => {
    const rank = RANKS.find(r => r.id === leader.rank) || RANKS[0];
    return `
      <div class="leader-card" style="margin-bottom:0" onclick="navigateTo('leader-detail', '${leader.id}')">
        <div class="leader-avatar" style="background:${bgColors[idx % bgColors.length]}">${leader.name.charAt(0)}</div>
        <div class="leader-info">
          <div class="leader-name">${leader.name}</div>
          <div class="leader-rank">${rank.icon} ${getRankName(leader.rank)} · ${leader.affiliateCount} ${AppState.currentLang === 'es' ? 'afiliados' : 'affiliates'}</div>
        </div>
        <div class="leader-stats">
          <div class="leader-count">${leader.opportunities}</div>
          <div class="leader-label">${AppState.currentLang === 'es' ? 'listos' : 'ready'}</div>
        </div>
      </div>
    `;
  }).join('');
}

// ============= AFFILIATES PAGE =============
// Con qué rango califica hoy (Target en tiempo real / último pagado) cuando es menor a su rango actual (HighRank)
function qualifyingNote(a, compact) {
  if (!a || !a.qualifyingRankId || a.qualifyingRankId === a.rankId) return '';
  const q = RANKS.find(r => r.id === a.qualifyingRankId);
  if (!q || q.level >= (RANKS.find(r => r.id === a.rankId) || { level: 0 }).level) return '';
  const txt = (AppState.currentLang === 'es' ? 'hoy califica: ' : 'qualifies today: ') + getRankName(q.id);
  return compact ? `<div style="font-size:0.68rem; color:var(--text-muted); margin-top:2px;">${txt}</div>` : `<span class="badge" style="background:var(--bg-subtle); color:var(--text-muted);" title="${AppState.currentLang === 'es' ? 'Debe recalificar su rango actual' : 'Must requalify'}">🔄 ${txt}</span>`;
}

function renderAffiliatesPage() {
  const hasData = store.affiliates.length > 0;

  if (!hasData) {
    return `
      <div class="page-header">
        <div>
          <h1>${t('affiliates')}</h1>
          <p>${AppState.currentLang === 'es' ? 'Lista completa de afiliados en tu red.' : 'Complete list of affiliates in your network.'}</p>
        </div>
      </div>
      <div class="empty-state">
        <div class="empty-icon">${uiIcon('affiliates', 38)}</div>
        <h3>${t('noData')}</h3>
        <p>${t('noDataDesc')}</p>
        <button class="btn btn-primary" onclick="navigateTo('import')">${uiIcon('import', 16)} ${t('importData')}</button>
      </div>
    `;
  }

  const rankOptions = RANKS.map(r => `<option value="${r.id}" ${AppState.filters.rank === r.id ? 'selected' : ''}>${getRankName(r.id)}</option>`).join('');
  const leaderRanksSet = new Set(['diamond','diamond_elite','presidential','presidential_elite','bronze','bronze_elite','silver','silver_elite','gold','gold_elite','platinum','platinum_elite']);

  if (!store._catCounts || store._catCountsLen !== store.affiliates.length || store._catCountsMonth !== store.activeMonth) {
    let targetCount = 0, potentialCount = 0, complyingCount = 0, leaderCount = 0;
    for (let i = 0; i < store.affiliates.length; i++) {
      const a = store.affiliates[i];
      if (a.inTargetReport) {
        targetCount++;
        if ((a.vp || 0) >= 100) complyingCount++;
      }
      if (a.isPotentialAdvancement) potentialCount++;
      if (leaderRanksSet.has(a.highestRank || a.rankId)) leaderCount++;
    }
    store._catCounts = { targetCount, potentialCount, complyingCount, leaderCount };
    store._catCountsLen = store.affiliates.length;
    store._catCountsMonth = store.activeMonth;
  }
  const { targetCount, potentialCount, complyingCount, leaderCount } = store._catCounts;

  const currentCategory = AppState.filters.category || 'all';
  const fRank = AppState.filters.rank;
  const fStatus = AppState.filters.status;
  const q = AppState.filters.search ? AppState.filters.search.toLowerCase() : '';

  const filtered = [];
  for (let i = 0; i < store.affiliates.length; i++) {
    const a = store.affiliates[i];
    if (currentCategory === 'targets' && !a.inTargetReport) continue;
    else if (currentCategory === 'potentials' && !a.isPotentialAdvancement) continue;
    else if (currentCategory === 'leaders' && !leaderRanksSet.has(a.highestRank || a.rankId)) continue;
    else if (currentCategory === 'complying' && !(a.inTargetReport && (a.vp || 0) >= 100)) continue;
    if (fRank !== 'all' && a.rankId !== fRank) continue;
    if (fStatus !== 'all' && a.status !== fStatus) continue;
    if (q) {
      const hit = a._q
        ? a._q.includes(q)
        : (a.name.toLowerCase().includes(q)
          || a.id.toLowerCase().includes(q)
          || (a.leaderName && a.leaderName.toLowerCase().includes(q)));
      if (!hit) continue;
    }
    filtered.push(a);
  }

  // Paginación de alta velocidad para manejar organizaciones masivas
  const page = AppState.filters.page || 1;
  const pageSize = AppState.filters.pageSize || 50;
  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const currentPage = Math.min(page, totalPages);
  const pagedAffiliates = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const es = AppState.currentLang === 'es';

  return `
    <div class="page-header">
      <div>
        <h1>${t('affiliates')}</h1>
        <p>${es ? `${filtered.length.toLocaleString()} afiliados encontrados (Página ${currentPage} de ${totalPages})` : `${filtered.length.toLocaleString()} affiliates found (Page ${currentPage} of ${totalPages})`}</p>
      </div>
      <button class="btn btn-secondary btn-sm" onclick="exportData()">📤 ${t('export')}</button>
    </div>

    <!-- Píldoras de Filtro Rápido por Categoría -->
    <div style="display:flex; gap:8px; margin-bottom:14px; flex-wrap:wrap;">
      <button class="btn btn-xs ${currentCategory === 'all' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.filters.category='all'; AppState.filters.page=1; navigateTo('affiliates')">
        🌐 ${es ? 'Todos' : 'All'} (${store.affiliates.length})
      </button>
      <button class="btn btn-xs ${currentCategory === 'targets' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.filters.category='targets'; AppState.filters.page=1; navigateTo('affiliates')">
        🎯 ${es ? 'En Target Report' : 'In Target Report'} (${targetCount})
      </button>
      <button class="btn btn-xs ${currentCategory === 'potentials' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.filters.category='potentials'; AppState.filters.page=1; navigateTo('affiliates')">
        🚀 ${es ? 'Potenciales de Avance' : 'Advancement Potentials'} (${potentialCount})
      </button>
      <button class="btn btn-xs ${currentCategory === 'complying' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.filters.category='complying'; AppState.filters.page=1; navigateTo('affiliates')">
        ✅ ${es ? 'Cumplen VP ≥ 100 hoy (Target)' : 'Complying PV ≥ 100 today (Target)'} (${complyingCount})
      </button>
      <button class="btn btn-xs ${currentCategory === 'leaders' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.filters.category='leaders'; AppState.filters.page=1; navigateTo('affiliates')">
        ⭐ ${es ? 'Líderes Diamante+' : 'Leaders Diamond+'} (${leaderCount})
      </button>
    </div>

    <div class="filter-bar">
      <input id="affSearchInput" type="search" placeholder="${t('search')}" value="${AppState.filters.search}"
        oninput="handleAffSearch(this.value)" style="min-width:220px; flex:1; max-width:300px;">
      <select onchange="AppState.filters.rank=this.value; AppState.filters.page=1; navigateTo('affiliates')">
        <option value="all">${t('all')} ${es ? 'Rangos' : 'Ranks'}</option>
        ${rankOptions}
      </select>
      <select onchange="AppState.filters.status=this.value; AppState.filters.page=1; navigateTo('affiliates')">
        <option value="all">${t('all')} ${es ? 'Estados' : 'Status'}</option>
        <option value="onTrack" ${AppState.filters.status === 'onTrack' ? 'selected' : ''}>${t('onTrack')}</option>
        <option value="atRisk" ${AppState.filters.status === 'atRisk' ? 'selected' : ''}>${t('atRisk')}</option>
        <option value="stalled" ${AppState.filters.status === 'stalled' ? 'selected' : ''}>${t('stalled')}</option>
        <option value="promoted" ${AppState.filters.status === 'promoted' ? 'selected' : ''}>${t('promoted')}</option>
      </select>
    </div>

    <div class="card" style="padding:0;">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>${t('name')}</th>
              <th>${t('currentRank')}</th>
              <th>${t('trend')}</th>
              <th>${t('vp')}</th>
              <th>${t('lp3Short')}</th>
              <th>${t('ov')}</th>
              <th>${t('enrolled')}</th>
              <th>${t('legs')}</th>
              <th>${t('progress')}</th>
              <th>${t('predictionScore')}</th>
              <th>${t('status')}</th>
              <th>${t('enroller') || t('leader')}</th>
            </tr>
          </thead>
          <tbody>
            ${pagedAffiliates.map(a => {
              const rank = RANKS.find(r => r.id === a.rankId) || RANKS[0];
              const nextRank = (a.targetRankId && RANKS.find(r => r.id === a.targetRankId)) || RANKS.find(r => r.level === rank.level + 1);
              const ahead = a.ranksAhead || (nextRank ? Math.max(1, nextRank.level - rank.level) : 1);
              const progress = a.nextRankProgress?.overall || 0;
              const spark = store.getAffiliateSparkline(a.id, 'lp3');
              const isUp = spark.length >= 2 ? spark[spark.length - 1] >= spark[0] : true;
              const vpColor = (a.vp || 0) >= 100 ? 'var(--success)' : 'var(--amber)';
              return `
                <tr onclick="navigateTo('affiliate-detail', '${a.id}')">
                  <td>
                    <div class="user-cell">
                      <div class="avatar" style="background:${rank.color}; color:white;">${a.name.charAt(0)}</div>
                      <div>
                        <div class="user-name">${a.name}</div>
                        <div class="user-id">${a.id}</div>
                      </div>
                    </div>
                  </td>
                  <td><span class="badge" style="background:${rank.color}18; color:${rank.color}">${rank.icon} ${getRankName(rank.id)}</span>${qualifyingNote(a, true)}</td>
                  <td><div style="width:72px; height:26px;">${renderMiniSparklineSVG(spark, isUp ? '#16A34A' : '#EF4444')}</div></td>
                  <td><strong style="color:${vpColor}">${formatNumber(a.vp)}</strong>${a.inTargetReport ? '' : `<small style="color:var(--text-muted); font-weight:500;" title="Último mes cerrado (Performance)"> ·${dbMonthShort(a.dataMonth || '')}</small>`}</td>
                  <td><strong>${formatNumber(a.lp3)}</strong></td>
                  <td>${formatNumber(a.ov)}</td>
                  <td>${a.enrolled}</td>
                  <td>${nextRank?.requirements?.legs > 0 ? `${a.qualifiedLegs || 0}/${nextRank.requirements.legs}` : (a.qualifiedLegs || 0)}</td>
                  <td>
                    <div style="min-width:110px">
                      <div class="progress-label">
                        <span class="progress-text">${nextRank ? getRankName(nextRank.id) + (ahead >= 2 ? ` <b style="color:var(--success)">+${ahead}</b>` : '') : 'Max'}</span>
                        <span class="progress-value">${progress}%</span>
                      </div>
                      <div class="progress-bar">
                        <div class="progress-fill ${progress >= 80 ? 'high' : progress >= 50 ? 'medium' : 'low'}" style="width:${progress}%"></div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div class="prediction-score">
                      <div class="score-bar">
                        <div class="score-fill" style="width:${a.predictionScore}%; background:${getScoreColor(a.predictionScore)}"></div>
                      </div>
                      <span class="score-text" style="color:${getScoreColor(a.predictionScore)}">${a.predictionScore}%</span>
                    </div>
                  </td>
                  <td>${renderStatusBadge(a.status)}</td>
                  <td style="font-size:0.8125rem; color:var(--text-secondary); white-space:nowrap;">${a.enrollerName || a.leaderName || '—'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <!-- Paginación -->
      <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 20px; border-top:1px solid var(--border); flex-wrap:wrap; gap:12px;">
        <span style="font-size:0.85rem; color:var(--text-secondary);">
          ${es
            ? `Mostrando ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filtered.length)} de ${filtered.length.toLocaleString()} afiliados`
            : `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filtered.length)} of ${filtered.length.toLocaleString()} affiliates`}
        </span>
        <div style="display:flex; gap:8px; align-items:center;">
          <button class="btn btn-secondary btn-sm" ${currentPage <= 1 ? 'disabled' : ''} onclick="AppState.filters.page=${currentPage - 1}; navigateTo('affiliates')">
            ◀ ${es ? 'Anterior' : 'Previous'}
          </button>
          <span style="font-size:0.85rem; font-weight:700; padding:0 8px;">
            ${currentPage} / ${totalPages}
          </span>
          <button class="btn btn-secondary btn-sm" ${currentPage >= totalPages ? 'disabled' : ''} onclick="AppState.filters.page=${currentPage + 1}; navigateTo('affiliates')">
            ${es ? 'Siguiente' : 'Next'} ▶
          </button>
        </div>
      </div>
    </div>
  `;
}

// ============= AFFILIATE DETAIL PAGE =============
function setDetailTargetRank(affiliateId, targetRankId) {
  AppState.detailTargetAffId = affiliateId;
  AppState.detailTargetRankId = targetRankId;
  const contentArea = document.getElementById('contentArea');
  if (contentArea) {
    contentArea.innerHTML = renderAffiliateDetail(affiliateId);
    if (typeof renderAffiliateHistoryChart === 'function') {
      renderAffiliateHistoryChart(affiliateId);
    }
  }
}

function renderAffiliateDetail(affiliateId) {
  const affiliate = store.affiliates.find(a => a.id === affiliateId);
  if (!affiliate) return `<div class="empty-state"><h3>Affiliate not found</h3></div>`;

  const es = AppState.currentLang === 'es';
  const rank = RANKS.find(r => r.id === affiliate.rankId) || RANKS[0];
  const highRank = RANKS.find(r => r.id === affiliate.highestRank) || rank;
  const baseLevel = highRank.level > 0 ? highRank.level : Math.max(rank.level, highRank.level);
  const multiTargets = affiliate.multiRankTargets || [];
  const defaultTarget = (affiliate.targetRankId && RANKS.find(r => r.id === affiliate.targetRankId)) || RANKS.find(r => r.level === baseLevel + 1);
  const selectedRankId = (AppState.detailTargetAffId === affiliateId && AppState.detailTargetRankId && (multiTargets.some(m => m.rankId === AppState.detailTargetRankId) || (typeof ladderSteps === 'function' && ladderSteps(affiliate).some(s => s.rankId === AppState.detailTargetRankId))))
    ? AppState.detailTargetRankId
    : (defaultTarget ? defaultTarget.id : null);
  const nextRank = (selectedRankId && RANKS.find(r => r.id === selectedRankId)) || defaultTarget;
  const selectedMt = multiTargets.find(m => m.rankId === selectedRankId) || null;
  const ahead = nextRank ? Math.max(1, nextRank.level - baseLevel) : 0;
  const history = store.getAffiliateTimeline(affiliateId);
  const factors = (selectedRankId && nextRank && selectedRankId !== affiliate.targetRankId && typeof store._evalFactorsForRank === 'function')
    ? store._evalFactorsForRank(affiliate, nextRank, baseLevel, (RANKS.find(r => r.id === (affiliate.qualifyingRankId || affiliate.rankId)) || rank).level).factors
    : (affiliate.predictionFactors || []);

  const circumference = 2 * Math.PI * 46;
  const dashVal = (affiliate.predictionScore / 100) * circumference;

  return `
    <div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
      <button class="btn btn-ghost btn-sm" onclick="navigateTo('affiliates')">
        ← ${AppState.currentLang === 'es' ? 'Volver a Afiliados' : 'Back to Affiliates'}
      </button>
      <button class="btn btn-primary btn-sm" onclick="rpOpenAffiliate('${affiliate.id}')">📄 ${AppState.currentLang === 'es' ? 'Reporte PDF' : 'PDF report'}</button>
      ${SHOW_ORGANIZATION ? `<button class="btn btn-secondary btn-sm" onclick="navigateTo('organization', '${affiliate.id}')">
        🌳 ${t('viewOrgChart')}
      </button>` : ''}
    </div>

    <div class="detail-header">
      <div class="detail-avatar">${affiliate.name.split(' ').map(n => n.charAt(0)).join('').substring(0, 2)}</div>
      <div class="detail-info">
        <h2>${affiliate.name}</h2>
        <div class="detail-id">${affiliate.id}${affiliate.email ? ' · ' + affiliate.email : ''}${affiliate.phone ? ' · ' + affiliate.phone : ''}</div>
        ${(typeof waLinkFor === 'function' && waLinkFor(affiliate, 'close')) ? `<a class="btn btn-xs btn-primary" style="margin-top:6px;" href="${waLinkFor(affiliate, 'close')}" target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>` : ''}
        <div class="detail-tags">
          <span class="badge" style="background:${rank.color}18; color:${rank.color}">${rank.icon} ${getRankName(rank.id)}</span>
          ${qualifyingNote(affiliate, false)}
          ${renderStatusBadge(affiliate.status)}
          <span class="badge badge-primary">🔮 ${AppState.currentLang === 'es' ? 'Predicción' : 'Prediction'}: ${affiliate.inTargetReport ? affiliate.predictionScore + '%' : '—'}</span>
        </div>
      </div>

      <div class="gauge-container" style="width:112px; height:112px; margin:0;">
        <svg width="112" height="112" viewBox="0 0 112 112">
          <defs>
            <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#7C5CFF"/>
              <stop offset="100%" stop-color="#06D6B8"/>
            </linearGradient>
          </defs>
          <circle cx="56" cy="56" r="46" fill="none" stroke="var(--track-bg)" stroke-width="10"/>
          <circle cx="56" cy="56" r="46" fill="none" stroke="url(#gaugeGrad)" stroke-width="10"
            stroke-dasharray="${dashVal} ${circumference}" stroke-linecap="round"/>
        </svg>
        <div class="gauge-text">
          <span class="gauge-value" style="font-size:1.35rem">${affiliate.inTargetReport ? affiliate.predictionScore + '%' : '—'}</span>
          <span class="gauge-label" style="font-size:0.65rem">${t('predictionScore')}</span>
        </div>
      </div>
    </div>

    <!-- AI Prescriptive Action Plan & ETA -->
    <div class="ai-insight slide-enter" style="margin-bottom:18px;">
      <div class="ai-icon">🤖</div>
      <div class="ai-text">
        <div class="ai-title" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <span>${t('actionPlan')}</span>
          <span class="badge badge-primary">⏱️ ${t('etaTitle')}: ${affiliate.forecast?.etaLabel || (affiliate.eta?.months === 0 ? t('etaThisMonth') : (affiliate.eta?.months === 1 ? t('etaOneMonth') : (affiliate.eta?.months === 2 ? t('etaTwoMonths') : t('etaThreeMonths'))))}</span>
        </div>
        <div class="ai-desc" style="font-size:0.875rem; font-weight:600; color:var(--text-primary); margin-top:4px;">
          ${!affiliate.inTargetReport ? (AppState.currentLang === 'es' ? 'Sin datos del mes en curso: no aparece en el Target Report, por eso no hay plan ni pronóstico.' : 'No current-month data: not in the Target Report, so no plan or forecast.') : (affiliate.actionPlan?.[AppState.currentLang] || affiliate.actionPlan?.es || 'Mantener actividad constante.')}
        </div>
        ${affiliate.hiddenGap ? `<div style="margin-top:8px; padding:8px 12px; border-radius:var(--radius-md); background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.35); font-size:0.78rem; color:var(--text-secondary);">
          ⚠️ <strong>Cumple en papel, pero el reporte en tiempo real no lo sube de rango.</strong> Revisa que sus piernas sean realmente independientes (cada una nace en un afiliado distinto de la línea frontal) y que el volumen de 3 niveles sea sin compresión.
        </div>` : ''}
        ${affiliate.churn ? `<div style="margin-top:6px; font-size:0.76rem; color:var(--text-secondary);">${affiliate.churn.secured
          ? '✅ Ya superó los 100 VP de este mes.'
          : `${affiliate.churn.risk >= 50 ? '⚠️' : '🛡️'} Riesgo de no llegar a 100 VP este mes: <strong style="color:${affiliate.churn.risk >= 50 ? 'var(--danger)' : 'var(--text-primary)'};">${Math.round(affiliate.churn.risk)}%</strong> (promedio 3 meses: ${affiliate.churn.avgVP3} VP, racha activa: ${affiliate.churn.streak})`}</div>` : ''}
        ${affiliate.advancementEval?.totalReqs ? `<div style="margin-top:6px; font-size:0.74rem; color:var(--text-muted);">Requisitos cumplidos: <strong>${affiliate.advancementEval.metCount}/${affiliate.advancementEval.totalReqs}</strong> para ${affiliate.targetRank || ''}${(affiliate.ranksAhead || 1) >= 2 ? ` <span class="badge" style="background:rgba(16,185,129,0.14); color:var(--success); margin-left:4px;">⚡ +${affiliate.ranksAhead} rangos</span>` : ''}</div>` : ''}
      </div>
    </div>

    ${affiliate.churnRisk?.isRisk ? `
      <div class="alert-banner" style="background:rgba(245, 158, 11, 0.12); border:1px solid rgba(245, 158, 11, 0.35); padding:10px 14px; border-radius:var(--radius-md); margin-bottom:16px; font-size:0.82rem; color:var(--text-primary);">
        ⚠️ <strong>${t('churnRiskTitle')}:</strong> ${affiliate.churnRisk.reason?.[AppState.currentLang] || affiliate.churnRisk.reason?.es}
      </div>
    ` : ''}

    <div class="stats-row">
      <div class="stat-mini">
        <div class="stat-label">${t('vpFull')}</div>
        <div class="stat-value" style="color:${!affiliate.inTargetReport ? 'var(--text-muted)' : (affiliate.vp || 0) >= 100 ? 'var(--success)' : 'var(--amber)'}">${affiliate.inTargetReport ? formatNumber(affiliate.vp) : '—'}</div>
      </div>
      <div class="stat-mini">
        <div class="stat-label">${t('lp3')}</div>
        <div class="stat-value">${affiliate.inTargetReport ? formatNumber(affiliate.lp3) : '—'}</div>
      </div>
      <div class="stat-mini">
        <div class="stat-label">${t('ovFull')}</div>
        <div class="stat-value">${affiliate.inTargetReport ? formatNumber(affiliate.ov) : '—'}</div>
      </div>
      <div class="stat-mini">
        <div class="stat-label">${AppState.currentLang === 'es' ? 'Inscritos Frontales' : 'Frontline Enrolled'}</div>
        <div class="stat-value">${affiliate.inTargetReport ? (affiliate.frontlineEnrolled || 0) : '—'}</div>
      </div>
      <div class="stat-mini">
        <div class="stat-label">${AppState.currentLang === 'es' ? 'Inscritos Totales' : 'Total Enrolled'}</div>
        <div class="stat-value">${affiliate.inTargetReport ? (affiliate.enrolled || 0) : '—'}</div>
      </div>
      <div class="stat-mini">
        <div class="stat-label">${t('legsFull')}</div>
        <div class="stat-value">${affiliate.inTargetReport ? (affiliate.qualifiedLegs || 0) : '—'}</div>
      </div>
      <div class="stat-mini">
        <div class="stat-label">${t('enroller') || t('leader')}</div>
        <div class="stat-value" style="font-size:0.95rem">${affiliate.enrollerName || affiliate.leaderName || '—'}</div>
      </div>
    </div>

    <div style="margin:-6px 0 14px; font-size:0.74rem; color:var(--text-muted);">
      ${affiliate.inTargetReport
        ? `${affiliate.volumeMirrorsClosed ? `<div style="margin-bottom:4px; padding:6px 10px; border-radius:8px; background:rgba(245,158,11,.12); border:1px solid rgba(245,158,11,.4); color:var(--text-primary);">⚠️ ${AppState.currentLang === 'es' ? 'El Target trae para este afiliado los MISMOS VP, LP 3 Niveles y OV que su cierre de ' + dbMonthShort((affiliate.history && affiliate.history[0] && affiliate.history[0].month) || '') + ' (Performance): el reporte aún no muestra volumen propio del mes en curso. Inscritos, piernas y rango sí son los de hoy.' : 'The Target shows the SAME PV, 3-Level LP and OV as the last closed month: no new-month volume yet. Enrollees, legs and rank are current.'}</div>` : ''}📍 ${AppState.currentLang === 'es' ? 'Cifras del mes en curso' : 'Current-month figures'} (${dbMonthShort(affiliate.dataMonth || (store.network && store.network.current && store.network.current.month) || '')}) · Target Report: VP=<code>LP</code>, LP 3 Niveles=<code>Lvl3GLP</code>, OV=<code>OrgLP</code>, frontales=<code>FrontLineEnrolled</code>, totales=<code>TotalEnrolled</code>, piernas=<code>*Legs</code>.`
        : `📍 ${AppState.currentLang === 'es' ? 'Este afiliado NO aparece en el Target Report del mes en curso, por eso no hay cifras actuales (VP, LP 3 Niveles, OV, inscritos, piernas). Su historial de meses cerrados (Performance) está abajo.' : 'This affiliate is NOT in the current-month Target Report, so there are no current figures. Closed-month history (Performance) is below.'}`}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div class="card-title">${t('rankRequirements')}</div>
          ${nextRank ? `<span class="badge badge-primary">${rank.icon} → ${nextRank.icon} ${getRankName(nextRank.id)}${ahead >= 2 ? ` (+${ahead})` : ''}</span>` : ''}
        </div>
        ${renderRankLadder(affiliate, selectedRankId)}
        ${!affiliate.inTargetReport ? `<div style="text-align:center; padding:28px 12px; color:var(--text-muted); font-size:0.85rem;">📍 ${AppState.currentLang === 'es' ? 'Los requisitos se evalúan con el Target Report del mes en curso. Este afiliado no aparece en él, así que no hay cifras actuales para medir el avance.' : 'Requirements are measured with the current-month Target Report. This affiliate is not in it, so there are no current figures.'}</div>` : nextRank ? factors.map(f => {
          const baseLabel = t(f.name);
          const factorLabel = f.key === 'legs' && f.legRank ? `${baseLabel} (${getRankName(f.legRank)})` : baseLabel;
          return `
            <div style="margin-bottom:16px">
              <div class="progress-label">
                <span class="progress-text">${factorLabel}</span>
                <span>
                  <span class="progress-value">${formatNumber(f.current)}</span>
                  <span style="color:var(--text-muted)"> / ${formatNumber(f.required)}</span>
                </span>
              </div>
              <div class="progress-bar" style="height:9px">
                <div class="progress-fill ${f.met ? 'high' : f.progress >= 0.7 ? 'medium' : 'low'}" style="width:${Math.min(f.progress * 100, 100)}%"></div>
              </div>
              <div style="display:flex; justify-content:space-between; margin-top:5px;">
                <span style="font-size:0.7rem; color:var(--text-muted)">${Math.round(f.progress * 100)}%</span>
                <span style="font-size:0.7rem; font-weight:600; color:${f.met ? 'var(--success)' : f.progress >= 0.7 ? 'var(--amber)' : 'var(--text-muted)'}">
                  ${f.met ? '✅ ' + t('met') : (f.progress >= 0.7 ? '🔸 ' + t('close') : '⬜ ' + t('notMet'))}
                </span>
              </div>
            </div>
          `;
        }).join('') : `<div style="text-align:center; padding:24px; color:var(--text-muted)">
          ${AppState.currentLang === 'es' ? 'Rango máximo alcanzado' : 'Maximum rank achieved'} 🏆
        </div>`}
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">${t('monthlyProgress')}</div>
          <div class="pill-switch">
            <button class="${AppState.detailMetric === 'lp3' ? 'active' : ''}" onclick="setDetailMetric('lp3')">LP 3N</button>
            <button class="${AppState.detailMetric === 'ov' ? 'active' : ''}" onclick="setDetailMetric('ov')">OV</button>
            <button class="${AppState.detailMetric === 'vp' ? 'active' : ''}" onclick="setDetailMetric('vp')">VP</button>
          </div>
        </div>
        <div class="chart-container" id="affiliateHistoryChart"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">${t('activityHistory')}</div>
      </div>
      ${history.length > 0 ? `
        <div class="timeline">
          ${history.map((h, idx) => `
            <div class="timeline-item">
              <div class="timeline-date">${formatMonthLong(h.month)}${h.current ? ` <span class="badge badge-primary" style="padding:2px 8px; margin-left:4px;">${AppState.currentLang === 'es' ? 'En curso · Target' : 'Current · Target'}</span>` : ''}${h.mirrored ? ` <span class="badge badge-warning" style="padding:2px 8px; margin-left:4px;" title="VP, LP3 y OV idénticos al cierre del mes anterior">${AppState.currentLang === 'es' ? 'volumen aún sin actualizar' : 'volume not updated yet'}</span>` : ''}</div>
              <div class="timeline-content">
                ${t('vp')}: <strong>${formatNumber(h.vp)}</strong> ·
                ${t('lp3Short')}: <strong>${formatNumber(h.lp3)}</strong> ·
                ${t('ov')}: <strong>${formatNumber(h.ov)}</strong> ·
                ${h.current ? `${AppState.currentLang === 'es' ? 'Frontales' : 'Frontline'}: <strong>${h.frontlineEnrolled}</strong> · ${t('enrolled')}: <strong>${h.enrolled}</strong>${h.qualifiedLegs ? ` · ${t('legs')}: <strong>${h.qualifiedLegs}</strong>` : ''}` : ''}
                ${idx > 0 && (h.lp3 || 0) > (history[idx - 1].lp3 || 0) ? ` <span class="badge badge-success" style="padding:2px 8px; margin-left:6px;">↑ ${AppState.currentLang === 'es' ? 'Crecimiento' : 'Growth'}</span>` : ''}
                ${idx > 0 && (h.lp3 || 0) < (history[idx - 1].lp3 || 0) ? ` <span class="badge badge-danger" style="padding:2px 8px; margin-left:6px;">↓ ${AppState.currentLang === 'es' ? 'Descenso' : 'Decline'}</span>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      ` : `<div style="text-align:center; padding:20px; color:var(--text-muted)">
        ${AppState.currentLang === 'es' ? 'Sin historial disponible' : 'No history available'}
      </div>`}
    </div>
  `;
}

function setDetailMetric(metric) {
  AppState.detailMetric = metric;
  document.querySelectorAll('.pill-switch button').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('onclick').includes(`'${metric}'`));
  });
  if (AppState.selectedAffiliate) {
    renderAffiliateHistoryChart(AppState.selectedAffiliate);
  }
}

// ============= LEADERS / MATRICULADORES PAGE =============
function renderLeadersPage() {
  if (!AppState.leaderFilters) {
    AppState.leaderFilters = {
      search: '',
      filter: 'all',
      sort: 'count',
      page: 1,
      pageSize: 24
    };
  }

  const allLeaders = store.getUniqueLeaders();

  if (allLeaders.length === 0) {
    return `
      <div class="page-header">
        <div><h1>${t('leaders')}</h1></div>
      </div>
      <div class="empty-state">
        <div class="empty-icon">${uiIcon('leaders', 38)}</div>
        <h3>${t('noData')}</h3>
        <p>${t('noDataDesc')}</p>
      </div>
    `;
  }

  const withReady = allLeaders.filter(l => l.opportunities > 0);
  const withClose = allLeaders.filter(l => l.closeCount > 0);
  const largeNetworks = allLeaders.filter(l => l.affiliateCount >= 5);

  const q = (AppState.leaderFilters.search || '').trim().toLowerCase();
  let filtered = allLeaders.filter(l => {
    if (q) {
      const matchName = l.name.toLowerCase().includes(q);
      const matchId = String(l.id).toLowerCase().includes(q);
      if (!matchName && !matchId) return false;
    }

    if (AppState.leaderFilters.filter === 'ready') return l.opportunities > 0;
    if (AppState.leaderFilters.filter === 'close') return l.closeCount > 0;
    if (AppState.leaderFilters.filter === 'large') return l.affiliateCount >= 5;
    return true;
  });

  if (AppState.leaderFilters.sort === 'opportunities') {
    filtered.sort((a, b) => (b.opportunities * 100 + b.affiliateCount) - (a.opportunities * 100 + a.affiliateCount));
  } else if (AppState.leaderFilters.sort === 'name') {
    filtered.sort((a, b) => a.name.localeCompare(b.name));
  } else {
    filtered.sort((a, b) => b.affiliateCount - a.affiliateCount);
  }

  const pageSize = AppState.leaderFilters.pageSize || 24;
  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const currentPage = Math.min(Math.max(1, AppState.leaderFilters.page || 1), totalPages);
  AppState.leaderFilters.page = currentPage;

  const startIdx = (currentPage - 1) * pageSize;
  const pagedLeaders = filtered.slice(startIdx, startIdx + pageSize);

  const bgColors = ['linear-gradient(135deg,#7C5CFF,#5232E0)', 'linear-gradient(135deg,#FFA745,#FF7724)', 'linear-gradient(135deg,#22E5C8,#05B99E)', 'linear-gradient(135deg,#3B82F6,#1D4ED8)', 'linear-gradient(135deg,#EC4899,#BE185D)'];
  const currentTab = AppState.leaderFilters.filter;

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">🏅 ${t('leaders')}</h1>
        <p class="page-subtitle">${AppState.currentLang === 'es' ? `${allLeaders.length} matriculadores con afiliados en seguimiento (filtrados: ${filtered.length}).` : `${allLeaders.length} active enrollers with network affiliates (filtered: ${filtered.length}).`}</p>
      </div>
      <div style="display:flex; gap:8px;">
        <button class="btn btn-secondary btn-sm" onclick="navigateTo('predictions')">🔮 ${t('predictions')}</button>
      </div>
    </div>

    <!-- Filtros y Búsqueda -->
    <div class="card" style="padding:16px 20px; margin-bottom:18px;">
      <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; margin-bottom:12px;">
        <input type="text" class="form-control" placeholder="Buscar por nombre o ID de matriculador..." value="${AppState.leaderFilters.search || ''}"
          oninput="AppState.leaderFilters.search=this.value; AppState.leaderFilters.page=1; navigateTo('leaders')" style="min-width:240px; flex:1; max-width:360px;">
        <select class="form-control" style="width:auto; min-width:180px;" onchange="AppState.leaderFilters.sort=this.value; AppState.leaderFilters.page=1; navigateTo('leaders')">
          <option value="count" ${AppState.leaderFilters.sort === 'count' ? 'selected' : ''}>Mayor red (afiliados)</option>
          <option value="opportunities" ${AppState.leaderFilters.sort === 'opportunities' ? 'selected' : ''}>Más avances listos</option>
          <option value="name" ${AppState.leaderFilters.sort === 'name' ? 'selected' : ''}>Nombre (A-Z)</option>
        </select>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-xs ${currentTab === 'all' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.leaderFilters.filter='all'; AppState.leaderFilters.page=1; navigateTo('leaders')">
          Todos (${allLeaders.length})
        </button>
        <button class="btn btn-xs ${currentTab === 'ready' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.leaderFilters.filter='ready'; AppState.leaderFilters.page=1; navigateTo('leaders')">
          🚀 Con Listos (${withReady.length})
        </button>
        <button class="btn btn-xs ${currentTab === 'close' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.leaderFilters.filter='close'; AppState.leaderFilters.page=1; navigateTo('leaders')">
          📈 Con Potenciales Cerca (${withClose.length})
        </button>
        <button class="btn btn-xs ${currentTab === 'large' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.leaderFilters.filter='large'; AppState.leaderFilters.page=1; navigateTo('leaders')">
          👥 Redes Grandes ≥ 5 (${largeNetworks.length})
        </button>
      </div>
    </div>

    <!-- Grid de Matriculadores -->
    ${pagedLeaders.length === 0 ? `
      <div class="card text-center" style="padding:40px;">
        <h3>No se encontraron matriculadores con los filtros seleccionados</h3>
        <p style="color:var(--text-muted)">Intenta cambiar los términos de búsqueda o filtros.</p>
      </div>
    ` : `
      <div class="grid-leaders">
        ${pagedLeaders.map((leader, idx) => {
          const rank = RANKS.find(r => r.id === leader.rank) || RANKS[0];
          return `
            <div class="card" style="cursor:pointer; display:flex; flex-direction:column; justify-content:space-between; transition:transform 0.15s ease, box-shadow 0.15s ease;" onclick="navigateTo('leader-detail', '${leader.id}')">
              <div>
                <div style="display:flex; align-items:center; gap:12px; margin-bottom:14px;">
                  <div style="background:${bgColors[idx % bgColors.length]}; width:48px; height:48px; font-size:1.1rem; border-radius:var(--radius-full); display:flex; align-items:center; justify-content:center; color:white; font-weight:700; flex-shrink:0;">${leader.name.charAt(0)}</div>
                  <div style="min-width:0; flex:1;">
                    <div style="font-weight:700; font-size:0.95rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${leader.name}">${leader.name}</div>
                    <div style="font-size:0.78rem; color:var(--text-muted)">ID: ${leader.id} · <span style="color:var(--primary); font-weight:600;">${rank.icon} ${getRankName(leader.rank)}</span></div>
                  </div>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; margin-bottom:12px;">
                  <div class="stat-mini" style="padding:8px; text-align:center;">
                    <div class="stat-label" style="font-size:0.68rem;">${t('affiliates')}</div>
                    <div class="stat-value" style="color:var(--primary); font-size:1.05rem;">${leader.affiliateCount}</div>
                  </div>
                  <div class="stat-mini" style="padding:8px; text-align:center;">
                    <div class="stat-label" style="font-size:0.68rem;">Listos</div>
                    <div class="stat-value" style="color:var(--success); font-size:1.05rem;">${leader.opportunities}</div>
                  </div>
                  <div class="stat-mini" style="padding:8px; text-align:center;">
                    <div class="stat-label" style="font-size:0.68rem;">Cerca</div>
                    <div class="stat-value" style="color:var(--amber); font-size:1.05rem;">${leader.closeCount}</div>
                  </div>
                </div>
              </div>
              <div style="display:flex; gap:6px; margin-top:8px;">
                <button class="btn btn-secondary btn-xs" style="flex:1;" onclick="event.stopPropagation(); navigateTo('leader-detail', '${leader.id}')">👥 Ver Red</button>
                ${SHOW_ORGANIZATION ? `<button class="btn btn-ghost btn-xs" onclick="event.stopPropagation(); navigateTo('organization', '${leader.id}')" title="Ver Organigrama">🌳</button>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- Paginación -->
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:20px; flex-wrap:wrap; gap:12px;">
        <div style="font-size:0.85rem; color:var(--text-muted)">
          Mostrando <strong>${startIdx + 1}–${Math.min(startIdx + pageSize, filtered.length)}</strong> de <strong>${filtered.length}</strong> matriculadores (Página ${currentPage} de ${totalPages})
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-secondary btn-sm" ${currentPage <= 1 ? 'disabled' : ''} onclick="AppState.leaderFilters.page=${currentPage - 1}; navigateTo('leaders')">
            ← Anterior
          </button>
          <button class="btn btn-secondary btn-sm" ${currentPage >= totalPages ? 'disabled' : ''} onclick="AppState.leaderFilters.page=${currentPage + 1}; navigateTo('leaders')">
            Siguiente →
          </button>
        </div>
      </div>
    `}
  `;
}

// ============= LEADER / MATRICULADOR DETAIL =============
function renderLeaderDetail(leaderId) {
  const affiliates = store.getLeaderAffiliates(leaderId);
  const leaderObj = store.getUniqueLeaders().find(l => String(l.id) === String(leaderId));
  const leader = leaderObj || (affiliates.length > 0 ? { id: leaderId, name: affiliates[0].enrollerName || affiliates[0].leaderName, rank: affiliates[0].leaderRank || 'builder' } : null);

  if (!leader) return `<div class="empty-state"><h3>Matriculador no encontrado</h3><button class="btn btn-primary" onclick="navigateTo('leaders')">Volver a Matriculadores</button></div>`;

  const rank = RANKS.find(r => r.id === leader.rank) || RANKS[0];
  const opportunities = affiliates.filter(a => a.predictionScore >= 80);
  const closeOnes = affiliates.filter(a => a.predictionScore >= 50 && a.predictionScore < 80);
  const atRisk = affiliates.filter(a => a.predictionScore < 50);

  return `
    <div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
      <button class="btn btn-ghost btn-sm" onclick="navigateTo('leaders')">
        ← ${AppState.currentLang === 'es' ? 'Volver a Matriculadores' : 'Back to Enrollers'}
      </button>
      ${SHOW_ORGANIZATION ? `<button class="btn btn-secondary btn-sm" onclick="navigateTo('organization', '${leader.id}')">
        🌳 ${t('viewOrgChart')}
      </button>` : ''}
    </div>

    <div class="detail-header">
      <div class="detail-avatar">${leader.name.charAt(0)}</div>
      <div class="detail-info">
        <h2>${leader.name}</h2>
        <div class="detail-id">${rank.icon} ${getRankName(leader.rank)} · ID: ${leader.id}</div>
        <div class="detail-tags">
          <span class="badge badge-info">${affiliates.length} ${t('affiliatesInNetwork')}</span>
          <span class="badge badge-success">${opportunities.length} ${t('opportunitiesDetected')}</span>
        </div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="rpOpenLeader('${leader.id}')" style="margin-right:6px;">📄 ${AppState.currentLang === 'es' ? 'Reporte PDF de la red' : 'Network PDF'}</button>
      <button class="btn btn-secondary btn-sm" onclick="copyLeaderReport('${leader.id}')">
        📋 ${t('copyReport')}
      </button>
    </div>

    <div class="ai-insight slide-enter">
      <div class="ai-icon">📢</div>
      <div class="ai-text">
        <div class="ai-title">${AppState.currentLang === 'es' ? 'Resumen para Informar al Matriculador' : 'Enroller Briefing Summary'}</div>
        <div class="ai-desc">
          ${AppState.currentLang === 'es'
            ? `Entre los afiliados matriculados por <strong>${leader.name}</strong> hay <strong>${opportunities.length}</strong> listos para avanzar, <strong>${closeOnes.length}</strong> cerca de lograrlo y <strong>${atRisk.length}</strong> que requieren seguimiento comercial.`
            : `Among affiliates enrolled by <strong>${leader.name}</strong> there are <strong>${opportunities.length}</strong> ready to advance, <strong>${closeOnes.length}</strong> close to qualifying, and <strong>${atRisk.length}</strong> needing commercial follow-up.`}
        </div>
      </div>
    </div>

    <div class="card" style="padding:0;">
      <div class="card-header" style="padding:20px 22px; margin-bottom:0; border-bottom:1px solid var(--border)">
        <div class="card-title">${AppState.currentLang === 'es' ? 'Afiliados en la red' : 'Affiliates in network'}</div>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>${t('name')}</th>
              <th>${t('currentRank')}</th>
              <th>${t('trend')}</th>
              <th>${t('vp')}</th>
              <th>${t('lp3Short')}</th>
              <th>${t('ov')}</th>
              <th>${t('progress')}</th>
              <th>${t('predictionScore')}</th>
              <th>${t('status')}</th>
            </tr>
          </thead>
          <tbody>
            ${affiliates.map(a => {
              const aRank = RANKS.find(r => r.id === a.rankId) || RANKS[0];
              const progress = a.nextRankProgress?.overall || 0;
              const spark = store.getAffiliateSparkline(a.id, 'lp3');
              const isUp = spark.length >= 2 ? spark[spark.length - 1] >= spark[0] : true;
              const vpColor = (a.vp || 0) >= 100 ? 'var(--success)' : 'var(--amber)';
              return `
                <tr onclick="navigateTo('affiliate-detail', '${a.id}')">
                  <td>
                    <div class="user-cell">
                      <div class="avatar" style="background:${aRank.color}; color:white;">${a.name.charAt(0)}</div>
                      <div>
                        <div class="user-name">${a.name}</div>
                        <div class="user-id">${a.id}</div>
                      </div>
                    </div>
                  </td>
                  <td><span class="badge" style="background:${aRank.color}18; color:${aRank.color}">${aRank.icon} ${getRankName(aRank.id)}</span></td>
                  <td><div style="width:72px; height:26px;">${renderMiniSparklineSVG(spark, isUp ? '#16A34A' : '#EF4444')}</div></td>
                  <td><strong style="color:${vpColor}">${formatNumber(a.vp)}</strong>${a.inTargetReport ? '' : `<small style="color:var(--text-muted); font-weight:500;" title="Último mes cerrado (Performance)"> ·${dbMonthShort(a.dataMonth || '')}</small>`}</td>
                  <td><strong>${formatNumber(a.lp3)}</strong></td>
                  <td>${formatNumber(a.ov)}</td>
                  <td>
                    <div style="min-width:90px">
                      <div class="progress-bar">
                        <div class="progress-fill ${progress >= 80 ? 'high' : progress >= 50 ? 'medium' : 'low'}" style="width:${progress}%"></div>
                      </div>
                      <span style="font-size:0.72rem; color:var(--text-muted)">${progress}%</span>
                    </div>
                  </td>
                  <td>
                    <div class="prediction-score">
                      <div class="score-bar">
                        <div class="score-fill" style="width:${a.predictionScore}%; background:${getScoreColor(a.predictionScore)}"></div>
                      </div>
                      <span class="score-text" style="color:${getScoreColor(a.predictionScore)}">${a.predictionScore}%</span>
                    </div>
                  </td>
                  <td>${renderStatusBadge(a.status)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function copyLeaderReport(leaderId) {
  const report = store.generateLeaderReport(leaderId, AppState.currentLang);
  if (!report) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(report).then(() => {
      showToast(t('reportCopied'), 'success');
    }).catch(() => {
      showToast(t('reportCopied'), 'info');
    });
  } else {
    showToast(t('reportCopied'), 'info');
  }
}

// ============= ORGANIZATION PAGE =============
function renderOrganizationPage(focusId = null) {
  const hasData = store.affiliates.length > 0;
  if (!hasData) {
    return `
      <div class="page-header">
        <div>
          <h1>🌳 ${t('orgTitle')}</h1>
          <p>${t('orgSubtitle')}</p>
        </div>
      </div>
      <div class="empty-state">
        <div class="empty-icon">🌳</div>
        <h3>${t('noData')}</h3>
        <p>${t('noDataDesc')}</p>
        <div style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="navigateTo('import')">📥 ${t('importData')}</button>
          <button class="btn btn-secondary" onclick="loadDemo()">🎲 ${AppState.currentLang === 'es' ? 'Cargar Demo' : 'Load Demo'}</button>
        </div>
      </div>
    `;
  }

  const tree = store.getOrganizationTree(focusId);
  if (!tree || !tree.you) {
    return `<div class="empty-state"><h3>Organigrama no disponible</h3></div>`;
  }

  const you = tree.you;
  const youRank = RANKS.find(r => r.id === you.rankId) || RANKS[0];
  const filter = AppState.orgFilter || 'all';
  const leaders = store.getUniqueLeaders();

  // Build options for focus selector (limitado a líderes para máximo rendimiento)
  const topLeaders = leaders.length > 0 ? leaders : store.affiliates.filter(a => (a.qualifiedLegs || 0) > 0 || a.highestRank !== 'affiliate').slice(0, 50);
  const leaderOptions = topLeaders.map(l => {
    const lRank = RANKS.find(r => r.id === (l.rank || l.highestRank || l.rankId)) || RANKS[0];
    return `<option value="${l.id}" ${you.id === l.id ? 'selected' : ''}>👑 ${l.name} (${getRankName(lRank.id)})</option>`;
  }).join('');

  const isYouCompliant = (you.vp || 0) >= 100;

  return `
    <div class="page-header">
      <div>
        <h1>🌳 ${t('orgTitle')}</h1>
        <p>${t('orgSubtitle')}</p>
      </div>
      <div style="display:flex; gap:8px;">
        <button class="btn btn-secondary btn-sm" onclick="navigateTo('affiliates')">
          👥 ${t('affiliates')}
        </button>
        <button class="btn btn-primary btn-sm" onclick="navigateTo('import')">
          📥 ${t('importData')}
        </button>
      </div>
    </div>

    <!-- Control Bar: Focus Selector & Filter Chips -->
    <div class="org-control-bar" style="display:flex; flex-wrap:wrap; gap:14px; align-items:center;">
      <div class="org-focus-selector" style="display:flex; align-items:center; gap:8px;">
        <label for="orgFocusSelect" style="font-weight:700; font-size:0.875rem;">🎯 ${t('focusOn')}:</label>
        <select id="orgFocusSelect" class="org-focus-select" onchange="setOrgFocus(this.value)">
          <optgroup label="${t('leaders')} (${topLeaders.length})">
            ${leaderOptions}
          </optgroup>
        </select>
      </div>

      <div style="display:flex; align-items:center; gap:6px;">
        <input type="search" placeholder="${AppState.currentLang === 'es' ? '🔍 Buscar cualquier ID o Nombre...' : '🔍 Search any ID or Name...'}" 
          style="padding:6px 12px; border-radius:var(--radius-md); border:1px solid var(--border); font-size:0.85rem; min-width:220px;"
          onkeydown="if(event.key==='Enter') { const qt = this.value.trim().toLowerCase(); const f = store.affiliates.find(a => a.id === this.value.trim() || (a._q ? a._q.includes(qt) : a.name.toLowerCase().includes(qt))); if(f) setOrgFocus(f.id); else showToast(AppState.currentLang==='es'?'Afiliado no encontrado':'Not found', 'error'); }">
      </div>

      <div class="org-filter-group">
        <button class="org-filter-btn ${filter === 'all' ? 'active' : ''}" onclick="setOrgFilter('all')">
          ${t('filterAll')}
        </button>
        <button class="org-filter-btn btn-ok ${filter === 'compliant' ? 'active' : ''}" onclick="setOrgFilter('compliant')">
          ✓ ${t('filterComplying')}
        </button>
        <button class="org-filter-btn btn-risk ${filter === 'nonCompliant' ? 'active' : ''}" onclick="setOrgFilter('nonCompliant')">
          ⚠️ ${t('filterAtRisk')}
        </button>
      </div>
    </div>
          ⚠️ ${t('filterNotComplying')}
        </button>
        <button class="org-filter-btn btn-ready ${filter === 'ready' ? 'active' : ''}" onclick="setOrgFilter('ready')">
          🚀 ${t('filterReady')}
        </button>
      </div>
    </div>

    <!-- KPI Summary Row for Focused Network -->
    <div class="org-kpi-grid">
      <div class="org-kpi-box">
        <span class="org-kpi-label">${t('youBadge')} (VP)</span>
        <div class="org-kpi-val" style="color:${isYouCompliant ? 'var(--success)' : 'var(--amber)'}">
          ${you.vp || 0} VP
        </div>
        <span class="org-kpi-sub">
          ${isYouCompliant ? `✓ ${t('compliant')}` : `⚠️ ${t('nonCompliant')}`}
        </span>
      </div>

      <div class="org-kpi-box">
        <span class="org-kpi-label">${t('frontline')} (${t('legs')})</span>
        <div class="org-kpi-val" style="color:var(--primary)">
          ${tree.legs.length}
        </div>
        <span class="org-kpi-sub">
          ${tree.summary.activeLegsCount} ${t('compliant')}
        </span>
      </div>

      <div class="org-kpi-box">
        <span class="org-kpi-label">${t('threeLevelVol')}</span>
        <div class="org-kpi-val" style="color:#0284C7">
          ${formatNumber(tree.summary.threeLevelLP)} LP
        </div>
        <span class="org-kpi-sub">
          N1 + N2 + N3 calificados
        </span>
      </div>

      <div class="org-kpi-box">
        <span class="org-kpi-label">${t('ovFull')}</span>
        <div class="org-kpi-val">
          ${formatNumber(tree.summary.totalOV)}
        </div>
        <span class="org-kpi-sub">
          ${t('downline')} completa
        </span>
      </div>

      <div class="org-kpi-box">
        <span class="org-kpi-label">${AppState.currentLang === 'es' ? 'Cumplimiento Red' : 'Network Active Rate'}</span>
        <div class="org-kpi-val" style="color:${tree.summary.complianceRate >= 70 ? 'var(--success)' : 'var(--amber)'}">
          ${tree.summary.complianceRate}%
        </div>
        <span class="org-kpi-sub">
          ${tree.summary.compliantTotal}/${tree.summary.totalCount} ${t('membersComplying')}
        </span>
      </div>
    </div>

    <!-- Tree Canvas -->
    <div class="org-canvas">
      <!-- 1. Upline (Línea Ascendente) -->
      ${tree.upline && tree.upline.length > 0 ? `
        <div class="org-upline-section">
          <div class="org-upline-badge">⬆️ ${t('upline')}</div>
          <div class="org-upline-chain">
            ${tree.upline.map(up => {
              const upRank = RANKS.find(r => r.id === up.rankId) || RANKS[0];
              return `
                <div class="org-sponsor-pill" onclick="setOrgFocus('${up.id}')" title="${t('focusHere')}">
                  <span>${upRank.icon}</span>
                  <span>${up.name}</span>
                  <span class="badge" style="background:${upRank.color}20; color:${upRank.color}; font-size:0.68rem;">
                    ${getRankName(upRank.id)}
                  </span>
                  ${up.isDirectSponsor ? `<span class="badge badge-primary" style="font-size:0.65rem;">${t('sponsor')}</span>` : ''}
                </div>
              `;
            }).join('<span class="org-upline-arrow">↓</span>')}
          </div>
          <div class="org-vertical-connector"></div>
        </div>
      ` : ''}

      <!-- 2. TÚ (Centro de la Red) -->
      <div class="org-you-wrapper">
        <div class="org-you-card">
          <div class="org-you-crown">⭐ ${t('youBadge')}</div>
          <div class="org-you-avatar">
            ${you.name.split(' ').map(n => n.charAt(0)).join('').substring(0, 2)}
          </div>
          <div class="org-you-name">${you.name}</div>
          <div style="margin-bottom:8px;">
            <span class="org-you-rank" style="background:${youRank.color}20; color:${youRank.color};">
              ${youRank.icon} ${getRankName(youRank.id)}
            </span>
          </div>
          <div style="margin-bottom:12px;">
            ${isYouCompliant
              ? `<span class="node-vp-pill vp-ok">✓ ${you.vp} ${t('vp')} · ${t('compliant')}</span>`
              : `<span class="node-vp-pill vp-alert">⚠️ ${you.vp} ${t('vp')} · ${t('nonCompliant')}</span>`
            }
          </div>
          <div class="org-you-metrics">
            <div class="org-metric-tiny">
              <span class="org-metric-tiny-label">${t('lp3Short')}</span>
              <span class="org-metric-tiny-val">${formatNumber(you.lp3)}</span>
            </div>
            <div class="org-metric-tiny">
              <span class="org-metric-tiny-label">${t('ov')}</span>
              <span class="org-metric-tiny-val">${formatNumber(you.ov)}</span>
            </div>
            <div class="org-metric-tiny">
              <span class="org-metric-tiny-label">${t('enrolled')}</span>
              <span class="org-metric-tiny-val">${you.enrolled}</span>
            </div>
          </div>
          ${!you.isLeaderRoot ? `
            <div style="display:flex; justify-content:center;">
              <button class="btn btn-ghost btn-xs" onclick="navigateTo('affiliate-detail', '${you.id}')">
                👤 ${t('viewProfileShort')}
              </button>
            </div>
          ` : ''}
        </div>
        <div class="org-trunk-connector"></div>
      </div>

      <!-- 3. Frontline Divider -->
      <div class="org-frontline-divider">
        <span class="org-frontline-pill">
          ⬇️ ${t('frontline')} (${tree.legs.length} ${tree.legs.length === 1 ? t('legLabel') : t('legs')})
        </span>
      </div>

      <!-- 4. Piernas (Legs Grid) -->
      ${tree.legs.length === 0 ? `
        <div class="empty-downline">
          <div style="font-size:2.2rem; margin-bottom:8px;">🌱</div>
          <p>${t('noDownlineYet')}</p>
        </div>
      ` : `
        <div class="org-legs-container">
          ${tree.legs.map(leg => {
            return `
              <div class="org-leg-box">
                <!-- Leg Header -->
                <div class="org-leg-header">
                  <div class="org-leg-title">
                    <span>🔷</span>
                    <span>${t('legLabel')} ${leg.legNumber}</span>
                  </div>
                  <span class="org-leg-summary-badge">
                    ${leg.compliantMembers}/${leg.totalMembers} ${t('membersComplying')}
                  </span>
                </div>

                <!-- Leg Stats Bar -->
                <div class="org-leg-stats-bar">
                  <div class="org-leg-stat-item">
                    <small>${t('legVolume')}</small>
                    <strong>${formatNumber(leg.legOV)}</strong>
                  </div>
                  <div class="org-leg-stat-item">
                    <small>${t('highestRankInLeg')}</small>
                    <strong>${getRankName(leg.highestRank)}</strong>
                  </div>
                  <div class="org-leg-stat-item">
                    <small>${t('status')}</small>
                    <strong style="color:${leg.isQualified ? 'var(--success)' : 'var(--amber)'}">
                      ${leg.isQualified ? '✓ Activa' : '⚠️ Pendiente'}
                    </strong>
                  </div>
                </div>

                <!-- Level 1 (Frontline Root) -->
                <div>
                  <div class="org-level-label">
                    <span>👑</span>
                    <span>${t('levelPrefix')} 1 · ${t('frontline')}</span>
                  </div>
                  ${renderOrgNodeCard(leg.root, 1, filter)}
                </div>

                <!-- 3-Level Volume Zone (Levels 2 & 3) -->
                <div class="org-zone-three-levels">
                  <div class="org-zone-header">
                    <span class="org-zone-tag">
                      💎 ${t('threeLevelVol')} (N1–N3)
                    </span>
                  </div>

                  ${leg.level2.length > 0 ? `
                    <div>
                      <div class="org-level-label">
                        ↳ ${t('levelPrefix')} 2 (${leg.level2.length})
                      </div>
                      <div class="org-level-row">
                        ${leg.level2.map(m => renderOrgNodeCard(m, 2, filter)).join('')}
                      </div>
                    </div>
                  ` : ''}

                  ${leg.level3.length > 0 ? `
                    <div>
                      <div class="org-level-label">
                        ↳ ${t('levelPrefix')} 3 (${leg.level3.length})
                      </div>
                      <div class="org-level-row">
                        ${leg.level3.map(m => renderOrgNodeCard(m, 3, filter)).join('')}
                      </div>
                    </div>
                  ` : ''}

                  ${leg.level2.length === 0 && leg.level3.length === 0 ? `
                    <div style="font-size:0.75rem; color:var(--text-muted); text-align:center; padding:10px 4px;">
                      ${AppState.currentLang === 'es' ? 'Sin afiliados registrados en N2/N3' : 'No affiliates enrolled in L2/L3 yet'}
                    </div>
                  ` : ''}
                </div>

                <!-- Level 4+ Deep Organization / OV -->
                ${leg.level4Plus.length > 0 ? `
                  <div class="org-deep-zone">
                    <div class="org-deep-header">
                      ⬇️ ${t('deepLevelsLabel')} (${leg.level4Plus.length})
                    </div>
                    <div class="org-level-row">
                      ${leg.level4Plus.map(m => renderOrgNodeCard(m, 4, filter)).join('')}
                    </div>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function renderOrgNodeCard(member, level, filter = 'all') {
  const rank = RANKS.find(r => r.id === member.rankId) || RANKS[0];
  const isCompliant = (member.vp || 0) >= 100;
  const isReady = member.predictionScore >= 80;

  let isDimmed = false;
  if (filter === 'compliant' && !isCompliant) isDimmed = true;
  if (filter === 'nonCompliant' && isCompliant) isDimmed = true;
  if (filter === 'ready' && !isReady) isDimmed = true;

  const cardClasses = [
    'org-node-card',
    isCompliant ? 'node-compliant' : 'node-risk',
    isReady ? 'node-ready' : '',
    isDimmed ? 'node-dimmed' : ''
  ].filter(Boolean).join(' ');

  const initial = member.name.charAt(0);

  return `
    <div class="${cardClasses}" data-affiliate-id="${member.id}">
      <div class="org-node-top">
        <div class="org-node-avatar" style="background:${rank.color};">
          ${initial}
        </div>
        <div class="org-node-meta">
          <div class="org-node-name" title="${member.name}">${member.name}</div>
          <div class="org-node-rank" style="color:${rank.color}">
            <span>${rank.icon}</span> ${getRankName(rank.id)}
          </div>
        </div>
      </div>

      <div class="org-node-badges">
        <span class="node-vp-pill ${isCompliant ? 'vp-ok' : 'vp-alert'}">
          ${isCompliant ? '✓' : '⚠️'} ${member.vp || 0} ${t('vp')}
        </span>
        ${member.predictionScore ? `
          <span class="node-prob-pill" title="${t('predictionScore')}">
            🔮 ${member.predictionScore}%
          </span>
        ` : ''}
      </div>

      <div class="org-node-metrics">
        <span>${t('lp3Short')}: <strong>${formatNumber(member.lp3)}</strong></span>
        <span>${t('ov')}: <strong>${formatNumber(member.ov)}</strong></span>
      </div>

      <div class="org-node-actions">
        <button class="btn btn-secondary btn-xs" onclick="setOrgFocus('${member.id}')" title="${t('focusHere')}">
          🎯 ${t('focusHere')}
        </button>
        <button class="btn btn-ghost btn-xs" onclick="navigateTo('affiliate-detail', '${member.id}')" title="${t('viewProfileShort')}">
          👤 ${t('viewProfileShort')}
        </button>
      </div>
    </div>
  `;
}

function setOrgFocus(id) {
  AppState.orgFocusId = id;
  const contentArea = document.getElementById('contentArea');
  if (contentArea) {
    contentArea.innerHTML = renderOrganizationPage(id);
  }
}

function setOrgFilter(filter) {
  AppState.orgFilter = filter;
  const contentArea = document.getElementById('contentArea');
  if (contentArea) {
    contentArea.innerHTML = renderOrganizationPage(AppState.orgFocusId);
  }
}

// ============= PREDICTIONS PAGE =============

// ============= TARJETA DE PRECISIÓN DEL MODELO + COMPLEJIDAD POR RANGO =============
function renderConsistency(es) {
  const c = store.forecastModel && store.forecastModel.consistency;
  if (!c || !c.evaluated) return '';
  return `<h4 style="margin:18px 0 6px; font-size:0.9rem;">${es ? 'Validación de requisitos contra el rango real' : 'Requirement check vs real rank'}</h4>
    <p class="stat-explain" style="font-size:0.8rem; color:var(--text-muted); margin:0;">${es
      ? `Con los requisitos oficiales, el sistema reproduce el rango en tiempo real del Target Report en <strong>${c.matches} de ${c.evaluated}</strong> afiliados (${c.matchRate}%). ${c.paperAhead} cumplen en papel sin que el reporte los suba: casi siempre falta una pierna realmente independiente en la línea frontal o hay volumen comprimido. Esos casos se marcan con ⚠️ y no cuentan como "listos".`
      : `Official requirements reproduce the real-time rank for ${c.matches} of ${c.evaluated} affiliates (${c.matchRate}%).`}</p>`;
}

function renderForecastModelCard(es) {
  const fm = store.forecastModel;
  if (!fm) return '';
  const bt = fm.backtest || {};
  const hz = bt.horizons || {};
  const rows = ['1', '3', '6'].filter(h => hz[h] && hz[h].validation).map(h => {
    const v = hz[h].validation;
    return `<tr>
      <td><strong>${h} ${es ? (h === '1' ? 'mes' : 'meses') : 'mo'}</strong></td>
      <td>${v.n.toLocaleString()}</td>
      <td>${v.baseRate}%</td>
      <td><strong>${v.auc}</strong> <span style="color:var(--text-muted); font-size:0.72rem;">(${es ? 'solo LP3' : 'LP3 only'}: ${v.aucBaselineLP3})</span></td>
      <td>${v.top10pctCapturesAdvances}%</td>
      <td>${v.brier} <span style="color:var(--text-muted); font-size:0.72rem;">(${es ? 'ingenuo' : 'naive'}: ${v.brierNaive})</span></td>
    </tr>`;
  }).join('');
  const stats = fm.rankStats || [];
  const cx = { 1: '#10b981', 2: '#22c55e', 3: '#f59e0b', 4: '#f97316', 5: '#ef4444' };
  const rankRows = stats.map(r => {
    const lp3 = r.shareActiveMeetingLP3, ov = r.shareActiveMeetingOV;
    const rarity = Math.min(lp3, ov);
    const level = rarity >= 60 ? 1 : rarity >= 25 ? 2 : rarity >= 8 ? 3 : rarity >= 1.5 ? 4 : 5;
    return `<tr>
      <td><strong>${r.name}</strong></td>
      <td>${r.observedMonthlyAdvanceRate == null ? '—' : r.observedMonthlyAdvanceRate + '%'}</td>
      <td>${r.typicalMonths == null ? '—' : '~' + r.typicalMonths}</td>
      <td>${lp3}%</td><td>${ov}%</td>
      <td><span class="badge" style="background:${cx[level]}22; color:${cx[level]};">${'●'.repeat(level)}${'○'.repeat(5 - level)}</span></td>
    </tr>`;
  }).join('');
  // Qué modelo quedó en cada horizonte y cómo les fue a los candidatos en el periodo más reciente
  const compRows = ['1', '3', '6'].flatMap(h => ((hz[h] && hz[h].comparison) || []).map(c => `<tr>
      <td>${h} ${es ? (h === '1' ? 'mes' : 'meses') : 'mo'}</td><td>${c.name}</td><td>${c.aucPrev}</td><td>${c.auc}</td><td>${c.brier}</td>
      <td>${c.chosen ? `<span class="badge badge-success">${es ? 'En uso' : 'In use'}</span>` : ''}</td></tr>`)).join('');
  const compare = compRows ? `<h4 style="margin:18px 0 6px; font-size:0.9rem;">${es ? 'Comparación de modelos' : 'Model comparison'}</h4>
      <p class="stat-explain" style="font-size:0.78rem; color:var(--text-muted); margin:0 0 8px;">${es ? 'Se prueban en dos periodos distintos. Un candidato reemplaza al actual solo si mejora en ambos; así que es normal que a veces gane el de siempre.' : 'Tested on two separate periods. A candidate replaces the current model only if it improves on both.'}</p>
      <div class="table-scroll"><table class="data-table">
        <thead><tr><th>${es ? 'Horizonte' : 'Horizon'}</th><th>${es ? 'Modelo' : 'Model'}</th><th>AUC ${es ? 'periodo anterior' : 'earlier'}</th><th>AUC ${es ? 'reciente' : 'recent'}</th><th>Brier</th><th></th></tr></thead>
        <tbody>${compRows}</tbody>
      </table></div>` : '';
  return `
    <details class="card" style="margin-top:20px;">
      <summary style="cursor:pointer; font-weight:700; font-size:0.95rem;">📐 ${es ? 'Precisión del modelo (backtest) y complejidad real por rango' : 'Model accuracy (backtest) & real rank complexity'}</summary>
      <p class="stat-explain" style="font-size:0.8rem; color:var(--text-muted); margin:10px 0;">
        ${es ? 'La probabilidad se entrena con tu historial de 12 meses (Distributor Performance) y se valida en los meses más recientes que el modelo no vio. AUC 0.5 = azar; 1.0 = perfecto. "Top 10%" = porcentaje de los avances reales que quedaron dentro del 10% con mayor probabilidad.' : 'Probability is trained on your 12-month history and validated on later months.'}
      </p>
      <div class="table-scroll"><table class="data-table">
        <thead><tr><th>${es ? 'Horizonte' : 'Horizon'}</th><th>${es ? 'Casos validación' : 'Validation n'}</th><th>${es ? 'Tasa real' : 'Base rate'}</th><th>AUC</th><th>Top 10%</th><th>Brier</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      ${compare}
      <h4 style="margin:18px 0 6px; font-size:0.9rem;">${es ? 'Complejidad real por rango (datos de Colombia)' : 'Real complexity by rank (Colombia data)'}</h4>
      <p class="stat-explain" style="font-size:0.78rem; color:var(--text-muted); margin:0 0 8px;">${es ? 'Avance mensual real = % de afiliados que alcanzaron ese rango como nuevo máximo cada mes. "% cumplen" = proporción de afiliados activos (VP ≥ 100) que ya tiene el LP3 / OV exigido: mientras menos lo cumplen, más difícil es el requisito.' : ''}</p>
      <div class="table-scroll"><table class="data-table">
        <thead><tr><th>${es ? 'Rango objetivo' : 'Target rank'}</th><th>${es ? 'Avance mensual real' : 'Monthly advance'}</th><th>${es ? 'Meses típicos' : 'Typical months'}</th><th>% ${es ? 'cumplen LP3' : 'meet LP3'}</th><th>% ${es ? 'cumplen OV' : 'meet OV'}</th><th>${es ? 'Complejidad' : 'Complexity'}</th></tr></thead>
        <tbody>${rankRows}</tbody>
      </table></div>
      ${renderConsistency(es)}
      ${renderLiveAccuracy(es)}
    </details>`;
}

function renderPredictionsPage() {
  const hasData = store.affiliates.length > 0;

  if (!hasData) {
    return `
      <div class="page-header"><div><h1 class="page-title-icon">${uiIcon('predictions', 24)} ${t('predictions')}</h1></div></div>
      <div class="empty-state">
        <div class="empty-icon">${uiIcon('predictions', 38)}</div>
        <h3>${t('noData')}</h3>
        <p>${t('noDataDesc')}</p>
        <button class="btn btn-primary" onclick="navigateTo('import')">${uiIcon('import', 16)} ${t('importData')}</button>
      </div>
    `;
  }

  const es = AppState.currentLang === 'es';
  AppState._pdCache = new WeakMap();      // valores derivados de los filtros: se recalculan en cada render
  const confidence = store.getConfidenceLevel();
  const monthCount = store.getMonthKeys().length;

  // Clasificación oficial 4Life con regla HighRank:
  // "si en highrank ya aparece con su rango, el rango a obtener debe ser superior;
  // si está aplicando a uno menor no aplica como potencial"
  const readyList = store.affiliates.filter(a => a.advancementEval?.isReady || (a.isPotentialAdvancement && a.predictionScore >= 100));
  const hasFc = (a) => a.forecast && a.forecast.eligible;
  const closeList = store.affiliates.filter(a => a.isPotentialAdvancement && !a.advancementEval?.isReady && (hasFc(a) ? a.predictionScore >= 50 : (a.advancementEval?.isClose || (a.predictionScore >= 70 && a.predictionScore < 100))));
  const atRiskList = store.affiliates.filter(a => a.isPotentialAdvancement && (hasFc(a) ? (a.predictionScore >= 20 && a.predictionScore < 50) : (a.advancementEval?.status === 'atRisk' || (a.predictionScore >= 40 && a.predictionScore < 70))));
  const allPotentials = store.affiliates.filter(a => a.isPotentialAdvancement);
  const multiJumpList = store.affiliates.filter(a => a.inTargetReport && a.rankId !== 'preferred_customer' && ((a.ranksAhead || 1) >= 2 || (a.multiRankTargets && a.multiRankTargets.length >= 2)));
  const targetReportList = store.affiliates.filter(a => a.inTargetReport);
  const belowHighRankList = store.affiliates.filter(a => a.advancementEval?.status === 'below_highrank' || a.status === 'below_highrank');

  let confidenceMsg = t('lowConfidence');
  if (confidence.level === 'medium') confidenceMsg = t('medConfidence');
  if (confidence.level === 'high') confidenceMsg = t('highConfidence');

  const circumference = 2 * Math.PI * 48;
  const dashVal = (confidence.dots / 5) * circumference;

  // Filtro activo de predicciones (default: 'potentials')
  const activeTab = AppState.predFilterTab || 'potentials';
  let filteredList = [];

  if (activeTab === 'potentials') {
    filteredList = allPotentials.length > 0 ? allPotentials : store.affiliates.filter(a => a.predictionScore >= 50);
  } else if (activeTab === 'multiJump') {
    filteredList = multiJumpList;
  } else if (activeTab === 'ready') {
    filteredList = readyList;
  } else if (activeTab === 'close') {
    filteredList = closeList;
  } else if (activeTab === 'atRisk') {
    filteredList = atRiskList;
  } else if (activeTab === 'targets') {
    filteredList = targetReportList;
  } else if (activeTab === 'belowHighRank') {
    filteredList = belowHighRankList;
  } else {
    filteredList = store.affiliates;
  }

  // Filtros por columna (se combinan con la pestaña activa)
  const tabList = filteredList;
  const predFilterOpts = predBuildFilterOptions(tabList, es);
  filteredList = predApplyFilters(tabList);

  // Ordenar por puntaje de avance descendente
  filteredList = filteredList.slice().sort((a, b) => (b.predictionScore || 0) - (a.predictionScore || 0));
  AppState._predExportList = filteredList;

  // Paginación ágil de la tabla de predicciones
  const page = AppState.predPage || 1;
  const pageSize = 50;
  const totalPages = Math.ceil(filteredList.length / pageSize) || 1;
  const currentPage = Math.min(page, totalPages);
  const pagedList = filteredList.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title-icon">${uiIcon('predictions', 24)} ${t('predictions')}</h1>
        <p>${es ? 'Motor de pronóstico de avance de rango oficial 4Life. Prioriza únicamente a quienes cumplen los requisitos de un rango superior a su HighRank.' : 'Official 4Life AI rank progression engine. Focuses strictly on affiliates meeting criteria for ranks superior to HighRank.'}</p>
      </div>
      <div style="display:flex; gap:8px;">
        <button class="btn btn-secondary btn-sm" onclick="exportPredictionsXlsx()">${uiIcon('table', 15)} Excel</button>
        <button class="btn btn-secondary btn-sm" onclick="exportData()">${uiIcon('upload', 15)} ${t('export')}</button>
      </div>
    </div>

    <!-- Banner Informativo de Regla HighRank -->
    <div class="ai-insight slide-enter stat-explain" style="margin-bottom:20px;">
      <div class="ai-icon">${uiIcon('target', 22)}</div>
      <div class="ai-text">
        <div class="ai-title">${es ? 'Regla Oficial de Calificación y Avance 4Life' : 'Official 4Life Advancement Rule'}</div>
        <div class="ai-desc">
          ${es
            ? `El rango a obtener <strong>debe ser estrictamente superior</strong> al rango más alto alcanzado (HighRank), pero un afiliado <strong>sí puede saltar 2 o más rangos</strong> si ya cumple el volumen y requisitos para una meta superior (por ejemplo, de Asociado directo a Constructor Élite). Hay <strong>${allPotentials.length} afiliados</strong> con avance real y <strong>${multiJumpList.length}</strong> con alcance a salto múltiple (+2 o más rangos).`
            : `The target rank <strong>must be strictly superior</strong> to HighRank, and an affiliate <strong>can jump 2+ ranks</strong> when they meet volume and criteria for a higher tier. Currently <strong>${allPotentials.length}</strong> real potentials and <strong>${multiJumpList.length}</strong> with multi-rank jump reach.`}
        </div>
      </div>
    </div>

    <!-- Bento Metric Cards -->
    <div class="grid-auto" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); margin-bottom:20px;">
      <div class="card tier-card" style="border-top:3px solid var(--success); cursor:pointer;" onclick="setPredTab('ready')">
        <div class="card-title" style="color:var(--success)">🏆 ${es ? 'Listos para Avanzar' : 'Ready to Advance'}</div>
        <div style="font-size:2.2rem; font-weight:800; margin:8px 0 4px; color:var(--success);">${readyList.length}</div>
        <div style="font-size:0.8rem; color:var(--text-muted)">100% ${es ? 'requisitos cumplidos' : 'criteria fulfilled'}</div>
      </div>

      <div class="card tier-card" style="border-top:3px solid var(--primary); cursor:pointer;" onclick="setPredTab('close')">
        <div class="card-title" style="color:var(--primary)">⚡ ${es ? 'En Camino (Cerca)' : 'On Track (Close)'}</div>
        <div style="font-size:2.2rem; font-weight:800; margin:8px 0 4px; color:var(--primary);">${closeList.length}</div>
        <div style="font-size:0.8rem; color:var(--text-muted)">${es ? '≥ 50% prob. de avanzar en 3 meses' : '≥ 50% chance within 3 months'}</div>
      </div>

      <div class="card tier-card" style="border-top:3px solid var(--amber); cursor:pointer;" onclick="setPredTab('atRisk')">
        <div class="card-title" style="color:var(--amber)">⚠️ ${es ? 'Potencial Medio / Riesgo' : 'At Risk / Mid Prob'}</div>
        <div style="font-size:2.2rem; font-weight:800; margin:8px 0 4px; color:var(--amber);">${atRiskList.length}</div>
        <div style="font-size:0.8rem; color:var(--text-muted)">${es ? '20% – 49% prob. en 3 meses' : '20% – 49% chance in 3 months'}</div>
      </div>

      <div class="card tier-card" style="border-top:3px solid var(--text-muted); cursor:pointer;" onclick="setPredTab('belowHighRank')">
        <div class="card-title" style="color:var(--text-muted)">🛡️ ${es ? 'En Recalificación' : 'In Recalification'}</div>
        <div style="font-size:2.2rem; font-weight:800; margin:8px 0 4px; color:var(--text-secondary);">${belowHighRankList.length}</div>
        <div style="font-size:0.8rem; color:var(--text-muted)">${es ? 'Menores a su HighRank' : 'Below HighRank'}</div>
      </div>
    </div>

    <!-- Tabla Principal de Pronóstico de Avances -->
    <div class="card" style="padding:0;">
      <div class="card-header" style="padding:18px 22px; margin-bottom:0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div>
          <div class="card-title">${es ? 'Pronóstico de Avance de Rangos Oficiales 4Life' : '4Life Official Advancement Forecasting'}</div>
          <div class="card-subtitle" style="font-size:0.8rem; color:var(--text-muted); margin-top:2px;">
            ${es ? `Mostrando ${filteredList.length.toLocaleString()} afiliados · Página ${currentPage} de ${totalPages}` : `Showing ${filteredList.length.toLocaleString()} affiliates · Page ${currentPage} of ${totalPages}`}
          </div>
        </div>

        <div class="filter-group" style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="btn btn-xs ${activeTab === 'potentials' ? 'btn-primary' : 'btn-secondary'}" onclick="setPredTab('potentials')">
            🚀 ${es ? 'Potenciales de Avance' : 'Advancement Potentials'} (${allPotentials.length})
          </button>
          <button class="btn btn-xs ${activeTab === 'multiJump' ? 'btn-primary' : 'btn-secondary'}" onclick="setPredTab('multiJump')">
            ⚡ ${es ? 'Salto Múltiple (+2/+3)' : 'Multi-Jump (+2/+3)'} (${multiJumpList.length})
          </button>
          <button class="btn btn-xs ${activeTab === 'ready' ? 'btn-primary' : 'btn-secondary'}" onclick="setPredTab('ready')">
            🏆 ${es ? 'Listos' : 'Ready'} (${readyList.length})
          </button>
          <button class="btn btn-xs ${activeTab === 'close' ? 'btn-primary' : 'btn-secondary'}" onclick="setPredTab('close')">
            ⚡ ${es ? 'En Camino ≥50%' : 'Close ≥50%'} (${closeList.length})
          </button>
          <button class="btn btn-xs ${activeTab === 'atRisk' ? 'btn-primary' : 'btn-secondary'}" onclick="setPredTab('atRisk')">
            ⚠️ ${es ? 'En Riesgo' : 'At Risk'} (${atRiskList.length})
          </button>
          <button class="btn btn-xs ${activeTab === 'targets' ? 'btn-primary' : 'btn-secondary'}" onclick="setPredTab('targets')">
            🎯 ${es ? 'Target Report' : 'Target Report'} (${targetReportList.length})
          </button>
          <button class="btn btn-xs ${activeTab === 'all' ? 'btn-primary' : 'btn-secondary'}" onclick="setPredTab('all')">
            🌐 ${es ? 'Todos' : 'All'} (${store.affiliates.length})
          </button>
        </div>
      </div>

      ${renderPredFilterBar(predFilterOpts, tabList.length, filteredList.length, es)}

      <div class="table-scroll">
        <table class="data-table stack-table">
          <thead>
            <tr>
              <th>#</th>
              <th>${t('name')}</th>
              <th>${es ? 'Rango Actual / HighRank' : 'Current / HighRank'}</th>
              <th>${es ? 'Meta Superior' : 'Target Rank'}</th>
              <th title="${es ? 'Probabilidad calibrada con backtest de 12 meses' : 'Backtest-calibrated probability'}">${es ? 'Probabilidad (3 meses)' : 'Probability (3 mo)'}</th>
              <th>${es ? 'Tiempo y Complejidad' : 'ETA & Complexity'}</th>
              <th>${t('status')}</th>
              <th>${es ? 'Requisitos Faltantes' : 'Missing Criteria'}</th>
              <th>${t('actionPlan')}</th>
            </tr>
          </thead>
          <tbody>
            ${pagedList.length === 0 ? `
              <tr class="stack-empty"><td colspan="9" style="text-align:center; padding:32px; color:var(--text-muted);">${predActiveFilterCount() ? (es ? 'Ningún afiliado coincide con los filtros.' : 'No affiliates match the filters.') : t('noData')}</td></tr>
            ` : pagedList.map((a, idx) => {
              const globalIdx = (currentPage - 1) * pageSize + idx + 1;
              const currRank = RANKS.find(r => r.id === a.rankId) || RANKS[0];
              const highRank = RANKS.find(r => r.id === a.highestRank) || currRank;
              
              // Meta superior
              let targetRankName = a.targetRank;
              if (!targetRankName) {
                const baseLvl = Math.max(currRank.level, highRank.level);
                const nextR = RANKS.find(r => r.level === baseLvl + 1);
                targetRankName = nextR ? getRankName(nextR.id) : 'Platino Élite';
              }

              const fc = hasFc(a) ? a.forecast : null;
              const prog = fc ? (a.predictionScore || 0) : (a.predictionScore || a.advancementEval?.progress || 0);
              const reqProg = Math.round(a.advancementEval?.progress || 0);
              const scoreColor = getScoreColor(fc ? Math.min(100, prog * 1.6) : prog);
              const cxColors = { 1: '#10b981', 2: '#22c55e', 3: '#f59e0b', 4: '#f97316', 5: '#ef4444' };
              const confMap = {
                alta:  { c: '#10b981', es: 'Alta', en: 'High', tipEs: 'Predicción confiable: hay 6 o más meses de historial y se conocen los requisitos del rango.', tipEn: 'Reliable: 6+ months of history and requirements known.' },
                media: { c: '#f59e0b', es: 'Media', en: 'Medium', tipEs: 'Predicción aproximada: hay poco historial o faltan datos de estructura. Tómala como guía.', tipEn: 'Approximate: limited history or missing structure data.' },
                baja:  { c: '#ef4444', es: 'Baja', en: 'Low', tipEs: 'Predicción poco segura: casi no hay historial de este afiliado. Puede cambiar mucho.', tipEn: 'Uncertain: very little history for this affiliate.' }
              };
              const cf = fc ? (confMap[fc.confidence] || confMap.media) : null;
              const etaHtml = fc ? `
                <div style="font-size:0.85rem; font-weight:700;">⏱️ ${fc.etaLabel}</div>
                <div style="margin-top:5px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;" title="${es ? 'Qué tan difícil es cumplir lo que le falta, según su ritmo actual' : 'How hard it is to meet the missing requirements at the current pace'}">
                  <span style="font-size:0.68rem; color:var(--text-muted);">${es ? 'Dificultad' : 'Difficulty'}:</span>
                  <span class="badge" style="background:${cxColors[fc.complexity]}22; color:${cxColors[fc.complexity]}; font-weight:700;">${fc.complexityLabel} <span style="letter-spacing:1px; font-size:0.6rem;">${'●'.repeat(fc.complexity)}${'○'.repeat(5 - fc.complexity)}</span></span>
                </div>
                ${fc.bottleneck ? `<div style="font-size:0.72rem; margin-top:5px; line-height:1.3;" title="${es ? 'El requisito que más lo retrasa' : 'The requirement slowing them down most'}"><span style="color:var(--text-muted);">${es ? 'Lo que más lo frena' : 'Main blocker'}:</span> <b>${fc.bottleneck.label}</b></div>` : ''}
                <div style="font-size:0.7rem; margin-top:5px; display:flex; align-items:center; gap:5px; cursor:help;" title="${es ? cf.tipEs : cf.tipEn}">
                  <span style="width:8px; height:8px; border-radius:50%; background:${cf.c}; display:inline-block;"></span>
                  <span style="color:var(--text-muted);">${es ? 'Seguridad de la predicción' : 'Prediction certainty'}: <b style="color:${cf.c};">${es ? cf.es : cf.en}</b></span>
                </div>
              ` : '<span style="font-size:0.75rem; color:var(--text-muted);">—</span>';

              // Requisitos faltantes
              const missingList = a.advancementEval?.missingRequirements || [];
              const missingHtml = missingList.length > 0
                ? `<div style="font-size:0.75rem; color:var(--danger); line-height:1.3;">
                     ${missingList.slice(0, 2).map(m => `<div>• ${m}</div>`).join('')}
                   </div>`
                : (a.advancementEval?.isReady || prog >= 100
                    ? `<span style="font-size:0.75rem; color:var(--success); font-weight:700;">✅ ¡100% Cumplido!</span>`
                    : `<span style="font-size:0.75rem; color:var(--text-muted);">—</span>`);

              // Acción comercial
              const actionText = a.advancementEval?.reason || a.actionPlan?.[AppState.currentLang] || (prog >= 70 ? 'Llamar para cierre de volumen este mes' : 'Seguimiento de calificación');

              return `
                <tr onclick="navigateTo('affiliate-detail', '${a.id}')">
                  <td data-label="#" class="stack-rank" style="font-weight:700; color:${globalIdx <= 3 ? 'var(--primary)' : 'var(--text-muted)'}">${globalIdx}</td>
                  <td data-label="${t('name')}" class="stack-main">
                    <div class="user-cell">
                      <div class="avatar" style="background:${highRank.color}; color:white;">${a.name.charAt(0)}</div>
                      <div>
                        <div class="user-name">${a.name}</div>
                        <div class="user-id">ID: ${a.id} ${a.department ? `· ${a.department}` : ''}</div>
                      </div>
                    </div>
                  </td>
                  <td data-label="${es ? 'Rango actual / HighRank' : 'Current / HighRank'}">
                    <span class="badge" style="background:${highRank.color}18; color:${highRank.color}">
                      ${highRank.icon} ${getRankName(highRank.id)}
                    </span>
                    ${currRank.level !== highRank.level ? `
                      <div style="font-size:0.7rem; color:var(--text-muted); margin-top:2px;">
                        ${es ? 'Actual mes:' : 'Current:'} ${currRank.icon} ${getRankName(currRank.id)}
                      </div>
                    ` : ''}
                  </td>
                  <td data-label="${es ? 'Meta superior' : 'Target rank'}">
                    <span class="badge badge-primary" style="font-weight:700;">
                      🎯 ${targetRankName}
                    </span>
                    ${(a.ranksAhead || 1) >= 2 ? `<span class="badge" style="background:rgba(16,185,129,0.14); color:var(--success); font-weight:700; margin-left:4px;">⚡ +${a.ranksAhead} ${es ? 'rangos' : 'ranks'}</span>` : ''}
                    ${a.multiRankTargets && a.multiRankTargets.length > 1 ? `
                      <div style="font-size:0.69rem; color:var(--text-muted); margin-top:3px; line-height:1.3;">
                        ${a.multiRankTargets.filter(m => m.rankId !== a.targetRankId).slice(0, 2).map(m => `${m.ranksAhead >= 2 ? '+' + m.ranksAhead : '+1'} ${m.rankName} (${Math.round(m.progress)}%${m.volumeMet ? '·Vol✓' : ''})`).join(' · ')}
                      </div>
                    ` : ''}
                  </td>
                  <td data-label="${es ? 'Probabilidad (3 meses)' : 'Probability (3 mo)'}">
                    <div class="prob-cell" style="min-width:110px;">
                      <div style="display:flex; justify-content:space-between; font-size:0.75rem; font-weight:700; margin-bottom:3px;">
                        <span>${prog}%</span>
                        <span style="color:${scoreColor}">${prog >= 100 ? 'Listo' : (prog >= 50 ? 'Alta' : (prog >= 20 ? 'Media' : 'Baja'))}</span>
                      </div>
                      <div class="progress-bar" style="height:7px;">
                        <div class="progress-fill" style="width:${Math.min(prog, 100)}%; background:${scoreColor};"></div>
                      </div>
                      ${fc ? `<div style="font-size:0.68rem; color:var(--text-muted); margin-top:3px;">1m ${fc.probability['1']}% · 6m ${fc.probability['6']}% · ${es ? 'requisitos' : 'reqs'} ${reqProg}%</div>` : ''}
                    </div>
                  </td>
                  <td data-label="${es ? 'Tiempo y complejidad' : 'ETA & complexity'}" style="min-width:150px;">${etaHtml}</td>
                  <td data-label="${t('status')}">${renderStatusBadge(a.status || (prog >= 100 ? 'promoted' : (prog >= 70 ? 'onTrack' : (prog >= 40 ? 'atRisk' : 'maintaining'))))}</td>
                  <td data-label="${es ? 'Requisitos faltantes' : 'Missing criteria'}" style="max-width:240px;">${missingHtml}</td>
                  <td data-label="${t('actionPlan')}" style="max-width:260px;">
                    <div class="action-plan-text" style="font-size:0.78rem;" title="${actionText}">
                      💡 ${actionText}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <!-- Paginación de Predicciones -->
      <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 20px; border-top:1px solid var(--border); flex-wrap:wrap; gap:12px;">
        <span style="font-size:0.85rem; color:var(--text-secondary);">
          ${es
            ? `Mostrando ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filteredList.length)} de ${filteredList.length.toLocaleString()} afiliados`
            : `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filteredList.length)} of ${filteredList.length.toLocaleString()} affiliates`}
        </span>
        <div style="display:flex; gap:8px; align-items:center;">
          <button class="btn btn-secondary btn-sm" ${currentPage <= 1 ? 'disabled' : ''} onclick="AppState.predPage=${currentPage - 1}; navigateTo('predictions')">
            ◀ ${es ? 'Anterior' : 'Previous'}
          </button>
          <span style="font-size:0.85rem; font-weight:700; padding:0 8px;">
            ${currentPage} / ${totalPages}
          </span>
          <button class="btn btn-secondary btn-sm" ${currentPage >= totalPages ? 'disabled' : ''} onclick="AppState.predPage=${currentPage + 1}; navigateTo('predictions')">
            ${es ? 'Siguiente' : 'Next'} ▶
          </button>
        </div>
      </div>
    </div>

    <!-- Modelo: precisión y complejidad por rango -->
    ${renderForecastModelCard(es)}

    <!-- Guía Oficial de los 15 Rangos -->
    <details class="card" style="margin-top:20px;">
      <summary style="cursor:pointer; list-style:none; display:flex; align-items:center; justify-content:space-between; gap:12px; font-weight:700; font-size:0.95rem;">
        <span>📖 ${es ? 'Matriz Oficial de Requisitos 4Life (15 Rangos Oficiales)' : 'Official 4Life Qualification Matrix (15 Ranks)'}</span>
        <span class="badge badge-primary">15 Rangos ▾</span>
      </summary>
      <p style="font-size:0.8rem; color:var(--text-muted); margin:10px 0 14px;">
        ${es ? 'Plan Tu Proyecto de Vida 4Life Colombia: Requisitos exactos de LP personal, inscritos totales, inscritos frontales, GLP en 3 niveles, piernas calificadas por rango y OV organizacional.' : 'Official 4Life Colombia requirements table.'}
      </p>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>${t('currentRank')}</th>
              <th>LP (VP)</th>
              <th>${es ? 'Inscritos Totales' : 'Total Enrolled'}</th>
              <th>${es ? 'Inscritos Frontales' : 'Frontline Enrolled'}</th>
              <th>GLP 3 Niveles</th>
              <th>${es ? 'Piernas Calificadas' : 'Qualified Legs'}</th>
              <th>OV Organizacional</th>
              <th>${es ? 'Observaciones' : 'Notes'}</th>
            </tr>
          </thead>
          <tbody>
            ${RANKS.filter(r => r.level >= 1).map(r => {
              const q = r.requirements;
              const legRk = q.legRank ? (RANKS.find(x => x.id === q.legRank)?.name.es || q.legRank) : null;
              return `
                <tr>
                  <td><strong>${r.level}</strong></td>
                  <td><span class="badge" style="background:${r.color}18; color:${r.color}">${r.icon} ${getRankName(r.id)}</span></td>
                  <td><strong>${q.vp} LP</strong></td>
                  <td>${q.enrolled}</td>
                  <td>${q.frontlineEnrolled || q.enrolled}</td>
                  <td>${q.lp3 > 0 ? formatNumber(q.lp3) + ' LP' : '—'}</td>
                  <td>${q.legs > 0 ? `${q.legs} × ${legRk}` : '—'}</td>
                  <td>${q.ov > 0 ? formatNumber(q.ov) + ' OV' : '—'}</td>
                  <td style="font-size:0.75rem; color:var(--text-muted);">${q.notes || '—'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </details>
  `;
}

// ───────────── Filtros por columna de la tabla de predicciones ─────────────
const PRED_FILTER_KEYS = ['q', 'current', 'high', 'target', 'prob', 'eta', 'cx', 'status', 'missing', 'plan'];

function predFilters() {
  if (!AppState.predF) AppState.predF = {};
  return AppState.predF;
}

function predActiveFilterCount() {
  const f = predFilters();
  return PRED_FILTER_KEYS.filter(k => f[k]).length;
}

// Valores derivados de un afiliado, iguales a los que muestra la tabla
function predDerive(a) {
  const cache = AppState._pdCache || (AppState._pdCache = new WeakMap());
  const hit = cache.get(a);
  if (hit) return hit;
  const out = predDeriveRaw(a);
  cache.set(a, out);
  return out;
}

function predDeriveRaw(a) {
  const fc = (a.forecast && a.forecast.eligible) ? a.forecast : null;
  const prog = fc ? (a.predictionScore || 0) : (a.predictionScore || a.advancementEval?.progress || 0);
  const status = a.status || (prog >= 100 ? 'promoted' : (prog >= 70 ? 'onTrack' : (prog >= 40 ? 'atRisk' : 'maintaining')));
  let eta = 'none';
  if (fc && fc.etaMonths != null) eta = fc.etaMonths === 0 ? 'now' : (fc.etaMonths <= 3 ? '1-3' : (fc.etaMonths <= 6 ? '4-6' : '7+'));
  let missing = 'none';
  if (fc && fc.bottleneck && fc.bottleneck.key) missing = fc.bottleneck.key;
  else if (a.advancementEval?.isReady || prog >= 100) missing = 'ok';
  const reqs = (a.advancementEval?.missingRequirements || []).join(' ');
  const plan = a.advancementEval?.reason || a.actionPlan?.[AppState.currentLang] || '';
  return { fc, prog, status, eta, cx: fc ? String(fc.complexity) : 'none', missing, text: (reqs + ' ' + plan).toLowerCase(), targetId: a.targetRankId || a.targetRank || '' };
}

function predNorm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function predApplyFilters(list) {
  const f = predFilters();
  if (!predActiveFilterCount()) return list;
  const q = predNorm(f.q).trim();
  const plan = predNorm(f.plan).trim();
  return list.filter(a => {
    const d = predDerive(a);
    if (q && !predNorm(a.name + ' ' + a.id + ' ' + (a.department || '')).includes(q)) return false;
    if (f.current && a.rankId !== f.current) return false;
    if (f.high && a.highestRank !== f.high) return false;
    if (f.target && d.targetId !== f.target) return false;
    if (f.prob) {
      const p = d.prog;
      if (f.prob === 'ready' && p < 100) return false;
      if (f.prob === 'high' && !(p >= 50 && p < 100)) return false;
      if (f.prob === 'mid' && !(p >= 20 && p < 50)) return false;
      if (f.prob === 'low' && !(p < 20)) return false;
    }
    if (f.eta && d.eta !== f.eta) return false;
    if (f.cx && d.cx !== f.cx) return false;
    if (f.status && d.status !== f.status) return false;
    if (f.missing && d.missing !== f.missing) return false;
    if (plan && !predNorm(d.text).includes(plan)) return false;
    return true;
  });
}

// Opciones de los selectores: solo lo que existe en la lista actual, con su conteo
function predBuildFilterOptions(list, es) {
  const count = (fn) => { const m = new Map(); list.forEach(a => { const k = fn(a); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const rankOpts = (m) => RANKS.filter(r => m.has(r.id)).map(r => ({ v: r.id, l: `${getRankName(r.id)} (${m.get(r.id)})` }));
  const cur = count(a => a.rankId), high = count(a => a.highestRank);
  const tgtCount = count(a => predDerive(a).targetId);
  const tgt = RANKS.filter(r => tgtCount.has(r.id)).map(r => ({ v: r.id, l: `${getRankName(r.id)} (${tgtCount.get(r.id)})` }));
  const stLabel = { onTrack: es ? 'En camino' : 'On track', atRisk: es ? 'En riesgo' : 'At risk', stalled: es ? 'Estancado' : 'Stalled', promoted: es ? 'Promovido / listo' : 'Promoted / ready', maintaining: es ? 'Manteniendo' : 'Maintaining', below_highrank: es ? 'Recalificando' : 'Requalifying', preferred_customer: es ? 'Cliente preferente' : 'Preferred customer', no_current_data: es ? 'Sin datos del mes' : 'No data this month' };
  const st = count(a => predDerive(a).status);
  const etaLabel = { now: es ? 'Este mes' : 'This month', '1-3': es ? '1 a 3 meses' : '1-3 months', '4-6': es ? '4 a 6 meses' : '4-6 months', '7+': es ? 'Más de 6 meses' : '6+ months', none: es ? 'Sin tendencia' : 'No trend' };
  const eta = count(a => predDerive(a).eta);
  const cxLabel = { 1: es ? 'Muy fácil' : 'Very easy', 2: es ? 'Fácil' : 'Easy', 3: es ? 'Moderada' : 'Moderate', 4: es ? 'Exigente' : 'Demanding', 5: es ? 'Muy difícil' : 'Very hard', none: es ? 'Sin pronóstico' : 'No forecast' };
  const cx = count(a => predDerive(a).cx);
  const msLabel = { vp: es ? 'VP personal' : 'Personal VP', lp3: es ? 'LP en 3 niveles' : '3-level LP', ov: es ? 'OV organizacional' : 'Org volume', front: es ? 'Inscritos frontales' : 'Frontline enrollees', enrolled: es ? 'Inscritos totales' : 'Total enrollees', legs: es ? 'Piernas' : 'Legs', hidden: es ? 'Requisito no visible' : 'Hidden requirement', ok: es ? 'Cumple todo' : 'All met', none: es ? 'Sin dato' : 'No data' };
  const ms = count(a => predDerive(a).missing);
  const pr = { ready: 0, high: 0, mid: 0, low: 0 };
  list.forEach(a => { const p = predDerive(a).prog; pr[p >= 100 ? 'ready' : p >= 50 ? 'high' : p >= 20 ? 'mid' : 'low']++; });
  const fromMap = (m, labels, order) => order.filter(k => m.has(String(k))).map(k => ({ v: String(k), l: `${labels[k] || k} (${m.get(String(k))})` }));
  return {
    current: rankOpts(cur), high: rankOpts(high), target: tgt,
    prob: [
      { v: 'ready', l: `${es ? 'Listos (100%)' : 'Ready (100%)'} (${pr.ready})` },
      { v: 'high', l: `${es ? 'Alta (50–99%)' : 'High (50–99%)'} (${pr.high})` },
      { v: 'mid', l: `${es ? 'Media (20–49%)' : 'Medium (20–49%)'} (${pr.mid})` },
      { v: 'low', l: `${es ? 'Baja (<20%)' : 'Low (<20%)'} (${pr.low})` }
    ],
    eta: fromMap(eta, etaLabel, ['now', '1-3', '4-6', '7+', 'none']),
    cx: fromMap(cx, cxLabel, [1, 2, 3, 4, 5, 'none']),
    status: fromMap(st, stLabel, ['promoted', 'onTrack', 'atRisk', 'maintaining', 'below_highrank', 'stalled', 'no_current_data', 'preferred_customer']),
    missing: fromMap(ms, msLabel, ['vp', 'lp3', 'ov', 'front', 'enrolled', 'legs', 'hidden', 'ok', 'none'])
  };
}

function renderPredFilterBar(opts, total, shown, es) {
  const f = predFilters();
  const sel = (key, label, items) => `
    <label class="pf-field">
      <span>${label}</span>
      <select class="form-control form-control-sm" onchange="setPredFilter('${key}', this.value)">
        <option value="">${es ? 'Todos' : 'All'}</option>
        ${items.map(o => `<option value="${o.v}" ${f[key] === o.v ? 'selected' : ''}>${o.l}</option>`).join('')}
      </select>
    </label>`;
  const txt = (key, label, ph) => `
    <label class="pf-field pf-wide">
      <span>${label}</span>
      <input id="pf_${key}" type="search" class="form-control form-control-sm" placeholder="${ph}" value="${String(f[key] || '').replace(/"/g, '&quot;')}" oninput="setPredFilterDebounced('${key}', this.value)">
    </label>`;
  const n = predActiveFilterCount();
  return `
    <div class="pred-filters">
      <div class="pf-grid">
        ${txt('q', es ? 'Nombre / ID / depto.' : 'Name / ID / dept.', es ? 'Buscar afiliado…' : 'Search affiliate…')}
        ${sel('current', es ? 'Rango actual' : 'Current rank', opts.current)}
        ${sel('high', 'HighRank', opts.high)}
        ${sel('target', es ? 'Meta superior' : 'Target rank', opts.target)}
        ${sel('prob', es ? 'Probabilidad (3 meses)' : 'Probability (3 mo)', opts.prob)}
        ${sel('eta', es ? 'Tiempo estimado' : 'Estimated time', opts.eta)}
        ${sel('cx', es ? 'Complejidad' : 'Complexity', opts.cx)}
        ${sel('status', es ? 'Estado' : 'Status', opts.status)}
        ${sel('missing', es ? 'Requisito que más retrasa' : 'Main bottleneck', opts.missing)}
        ${txt('plan', es ? 'Requisitos / plan de acción' : 'Requirements / action plan', es ? 'Palabra clave…' : 'Keyword…')}
      </div>
      <div class="pf-foot">
        <span>${es ? `${shown.toLocaleString()} de ${total.toLocaleString()} afiliados` : `${shown.toLocaleString()} of ${total.toLocaleString()} affiliates`}${n ? ` · <b>${n}</b> ${es ? (n === 1 ? 'filtro activo' : 'filtros activos') : (n === 1 ? 'active filter' : 'active filters')}` : ''}</span>
        ${n ? `<button class="btn btn-ghost btn-sm" onclick="clearPredFilters()">✖ ${es ? 'Limpiar filtros' : 'Clear filters'}</button>` : ''}
      </div>
    </div>`;
}

let _predFilterTimer = null;
function setPredFilterDebounced(key, val) {
  clearTimeout(_predFilterTimer);
  _predFilterTimer = setTimeout(() => setPredFilter(key, val), 250);
}

function setPredFilter(key, val) {
  predFilters()[key] = val;
  AppState.predPage = 1;
  const area = document.getElementById('contentArea');
  if (!area) return;
  const focusId = (key === 'q' || key === 'plan') ? 'pf_' + key : null;
  area.innerHTML = renderPredictionsPage();
  if (focusId) {                       // al escribir, conserva el cursor en el campo
    const el = document.getElementById(focusId);
    if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) { /* tipo search */ } }
  }
}

function clearPredFilters() {
  AppState.predF = {};
  AppState.predPage = 1;
  const area = document.getElementById('contentArea');
  if (area) area.innerHTML = renderPredictionsPage();
}

function setPredTab(tab) {
  AppState.predFilterTab = tab;
  AppState.predPage = 1;
  const contentArea = document.getElementById('contentArea');
  if (contentArea) {
    contentArea.innerHTML = renderPredictionsPage();
  }
}

// ============= IMPORT PAGE =============
function renderImportPage() {
  const importHistory = store.importHistory || [];
  const es = AppState.currentLang === 'es';

  // Resumen de datos importados
  const monthCount = Object.keys(store.monthlyData || {}).length;
  const affCount = store.affiliates.length;

  // Iniciar consulta de estado de archivos en segundo plano
  if (typeof setTimeout !== 'undefined' && typeof pollServerStatus === 'function') {
    setTimeout(pollServerStatus, 50);
  }

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title-icon">${uiIcon('import', 24)} ${es ? 'Importar y Procesar Datos' : 'Import and Process Data'}</h1>
        <p>${es
          ? 'Carga y procesa automáticamente los reportes mensuales de 4Life Colombia.'
          : 'Automatically load and process 4Life Colombia monthly reports.'}</p>
      </div>
    </div>

    <!-- GRID HERO: Ingesta Ultra-Rápida con Python + Zona de Carga lado a lado -->
    <div class="import-hero-grid">
      <div class="card" style="border: 1.5px solid rgba(108, 71, 255, 0.35); background: linear-gradient(135deg, rgba(108, 71, 255, 0.08), rgba(6, 214, 184, 0.05)); margin-bottom:0; position:relative; overflow:hidden; display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
            <span class="kpi-glass-icon" style="width:40px; height:40px; border-radius:12px; background:var(--primary-bg); color:var(--primary);">${uiIcon('bolt', 20)}</span>
            <div>
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <h3 style="margin:0; font-size:1.14rem; font-weight:800; color:var(--text-primary);">
                  ${es ? 'Ingesta Ultra-Rápida con Python' : 'Ultra-Fast Python Backend'}
                </h3>
                <span style="font-size:0.72rem; font-weight:800; background:var(--primary); color:#fff; padding:2px 8px; border-radius:999px;">
                  ${es ? 'TARGET-ONLY ~3s · FULL ~7s' : 'TARGET-ONLY ~3s · FULL ~7s'}
                </span>
              </div>
              <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">
                ${es ? 'Caché inteligente de Distributor Performance y progreso en vivo' : 'Smart DP cache & live processing progress'}
              </div>
            </div>
          </div>

          <p style="font-size:0.83rem; color:var(--text-secondary); margin:0 0 12px; line-height:1.45;">
            ${es
              ? 'Detecta <strong>Target Report</strong> y <strong>Distributor Performance</strong> (57 mil+ filas). Si ya procesaste el DP este mes, sube solo el <strong>Target Report</strong> para sincronizar en segundos.'
              : 'Detects <strong>Target Report</strong> & <strong>Distributor Performance</strong> (57k+ rows). When DP is cached, drop just the <strong>Target Report</strong> for fast sync.'}
          </p>

          <div id="serverDetectedBox" style="padding:10px 14px; background:var(--glass-bg-strong); border:1px solid var(--border); border-radius:var(--radius-md); font-size:0.82rem; margin-bottom:12px;">
            <div id="serverDetectedLabel" style="color:var(--text-muted); font-size:0.75rem; font-weight:600; margin-bottom:4px; display:flex; align-items:center; gap:6px;">
              ${uiIcon('folder', 14)} ${es ? 'ARCHIVOS DETECTADOS EN EL SERVIDOR:' : 'FILES DETECTED ON SERVER:'}
            </div>
            <div id="detectedTargetName" style="color:var(--accent); font-weight:600; margin-bottom:2px;">
              🎯 Target Report: <span style="font-weight:400; color:var(--text-secondary);">${es ? 'Buscando...' : 'Searching...'}</span>
            </div>
            <div id="detectedDPName" style="color:var(--primary); font-weight:600;">
              📊 Distributor Performance: <span style="font-weight:400; color:var(--text-secondary);">${es ? 'Buscando...' : 'Searching...'}</span>
            </div>
            <div id="detectedDatasetInfo" style="margin-top:6px; font-size:0.76rem; color:var(--text-muted);"></div>
          </div>
        </div>

        <div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <button id="btnProcessServer" class="btn btn-primary" onclick="triggerServerProcess()" style="padding:11px 20px; font-weight:800; font-size:0.9rem;">
              ${uiIcon('bolt', 16)} ${es ? 'Procesar Archivos del Mes' : 'Process Monthly Files'}
            </button>
            <button class="btn btn-secondary btn-sm" onclick="loadServerDatasetDirectly()">
              ${uiIcon('refresh', 14)} ${es ? 'Cargar Dataset Existente' : 'Load Existing Dataset'}
            </button>
            <button class="btn btn-ghost btn-sm" onclick="iaRetrain(this)" title="${es ? 'Opcional: recalcula los modelos con el backtest de 12 meses. Las cargas normales usan los ya entrenados.' : 'Optional: recomputes the models with the 12-month backtest. Normal uploads use the trained ones.'}">
              🧠 ${es ? 'Reentrenar modelos' : 'Retrain models'}
            </button>
          </div>
          <!-- Barra de progreso o resultado visible junto a la zona de carga -->
          <div id="serverProcessStatus" style="display:none; margin-top:12px; padding:12px 14px; border-radius:var(--radius-md); font-size:0.85rem;"></div>
        </div>
      </div>

      <!-- Subir/arrastrar los reportes al lado derecho para ver el progreso al instante -->
      <div id="iaDrop" class="upload-zone import-drop-side" onclick="iaPickFiles()"
           ondragover="event.preventDefault();this.classList.add('dragover')"
           ondragleave="this.classList.remove('dragover')"
           ondrop="event.preventDefault();this.classList.remove('dragover');iaUploadFiles(event.dataTransfer.files)">
        <div class="upload-icon">${uiIcon('upload', 38)}</div>
        <div class="upload-text">${es ? 'Suelta aquí el Target Report y/o Distributor Performance' : 'Drop Target Report and/or Distributor Performance here'}</div>
        <div class="upload-hint">${es ? 'Los reconozco por su contenido, los convierto a .csv.gz en tu navegador y ves el progreso justo a la izquierda.' : 'Detected by content, compressed to .csv.gz in browser, with live progress beside it.'}</div>
        <div class="upload-hint" style="margin-top:8px; color:var(--primary); font-weight:600;">.csv · .csv.gz · .xlsb · .xls · .xlsx</div>
      </div>
    </div>

    <div id="iaCoverage">${typeof renderCoverageCard === 'function' ? renderCoverageCard() : ''}</div>

    <!-- Banner explicativo de los dos reportes -->
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-bottom:20px;">
      <div class="card" style="border-left:4px solid var(--primary); margin:0;">
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
          <span style="font-size:1.6rem;">📊</span>
          <div>
            <div style="font-weight:700; font-size:0.95rem;">Distributor Performance</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">.csv / .txt / .xlsb / .xlsx</div>
          </div>
        </div>
        <p style="font-size:0.82rem; color:var(--text-secondary); margin:0;">
          ${es
            ? 'Datos históricos de meses cerrados. Alimenta tendencias, promedios y consistencia de rango.'
            : 'Historical closed-month data. Feeds trends, averages and rank consistency.'}
        </p>
      </div>
      <div class="card" style="border-left:4px solid var(--accent); margin:0;">
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
          <span style="font-size:1.6rem;">🎯</span>
          <div>
            <div style="font-weight:700; font-size:0.95rem;">Target Report / Who is Close</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">.csv / .xls / .xlsx</div>
          </div>
        </div>
        <p style="font-size:0.82rem; color:var(--text-secondary); margin:0;">
          ${es
            ? 'Snapshot del mes actual en tiempo real. Muestra quién está cerca de avanzar de rango.'
            : 'Real-time current-month snapshot. Shows who is close to rank advancement.'}
        </p>
      </div>
    </div>

    <!-- Estado actual -->
    ${affCount > 0 ? `
    <div class="card" style="margin-bottom:20px; background:linear-gradient(135deg,rgba(var(--primary-rgb),.07),rgba(var(--accent-rgb),.05));">
      <div style="display:flex; align-items:center; gap:20px; flex-wrap:wrap;">
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-size:1.5rem;">✅</span>
          <div>
            <div style="font-size:1.3rem; font-weight:800; color:var(--primary);">${affCount.toLocaleString()}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">${es ? 'afiliados cargados' : 'affiliates loaded'}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-size:1.5rem;">📅</span>
          <div>
            <div style="font-size:1.3rem; font-weight:800; color:var(--accent);">${monthCount}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">${es ? 'meses de historial' : 'months of history'}</div>
          </div>
        </div>
        <button class="btn btn-ghost" onclick="clearAllData()" style="color:var(--danger); margin-left:auto;">
          🗑️ ${es ? 'Limpiar todo' : 'Clear all'}
        </button>
      </div>
    </div>
    ` : ''}

    <!-- Zona de carga manual alternativa (Navegador) -->
    <details class="card" style="margin-bottom:20px;">
      <summary style="cursor:pointer; font-weight:700; padding:6px 0; font-size:0.95rem;">
        📁 ${es ? 'Importación Manual en el Navegador (Arrastrar archivo)' : 'Manual Browser Import (Drag file)'}
      </summary>
      <div style="margin-top:14px;">
        <div id="uploadZone" class="upload-zone" onclick="document.getElementById('fileInput').click()"
             ondragover="event.preventDefault();this.classList.add('dragover')"
             ondragleave="this.classList.remove('dragover')"
             ondrop="event.preventDefault();this.classList.remove('dragover');if(event.dataTransfer.files[0])processExcelFile(event.dataTransfer.files[0])">
          <div class="upload-icon">📁</div>
          <div class="upload-text">
            ${es ? 'Arrastra aquí tu archivo Excel o CSV' : 'Drop your Excel or CSV file here'}
          </div>
          <div class="upload-hint">
            ${es ? 'o haz clic para seleccionar' : 'or click to browse'}
          </div>
          <div class="upload-hint" style="margin-top:10px; color:var(--primary); font-weight:500;">
            .csv &nbsp;·&nbsp; .xlsb &nbsp;·&nbsp; .xls &nbsp;·&nbsp; .xlsx
          </div>
          <input type="file" id="fileInput"
            accept=".xlsb,.xls,.xlsx,.csv,.txt,.tsv"
            style="display:none"
            onchange="processExcelFile(this.files[0])">
        </div>
        <div id="importLog" style="display:none; margin-top:14px; padding:14px; background:var(--bg-subtle); border-radius:var(--radius-md); font-family:monospace; font-size:0.82rem; max-height:200px; overflow-y:auto;"></div>
        <div id="uploadResult" style="display:none; margin-top:14px;"></div>
      </div>
    </details>

    <!-- Datos demo -->
    <div class="card" style="margin-bottom:20px;">
      <div style="display:flex; align-items:center; flex-wrap:wrap; gap:14px;">
        <div style="flex:1; min-width:200px;">
          <div class="card-title">🎲 ${es ? 'Datos de Demostración' : 'Demo Data'}</div>
          <div class="card-subtitle">${es
            ? '30 afiliados con 6 meses de historial para probar las vistas sin archivos reales.'
            : '30 affiliates with 6 months of history to explore views without real files.'}</div>
        </div>
        <button class="btn btn-secondary" onclick="loadDemo()">
          ${es ? 'Cargar Demo' : 'Load Demo'}
        </button>
      </div>
    </div>
  `;
}

// ============= SERVER PYTHON INTEGRATION (OPTION 1) =============
async function pollServerStatus() {
  const targetBox = document.getElementById('detectedTargetName');
  const dpBox = document.getElementById('detectedDPName');
  const dsBox = document.getElementById('detectedDatasetInfo');
  const hdrLabel = document.getElementById('serverDetectedLabel');
  const btn = document.getElementById('btnProcessServer');
  const es = AppState.currentLang === 'es';

  try {
    const res = await fetch('/api/status');
    if (!res.ok) return;
    const data = await res.json();
    const files = data.detectedFiles || {};
    const remote = Boolean(data.serverless || data.storageEnabled);

    if (hdrLabel) {
      hdrLabel.textContent = remote
        ? (es ? '☁️ ARCHIVOS CARGADOS EN EL SERVIDOR (LISTOS PARA PROCESAR):' : '☁️ UPLOADED FILES ON SERVER:')
        : (es ? '📁 ARCHIVOS DETECTADOS EN TU EQUIPO / SERVIDOR:' : '📁 FILES DETECTED ON MACHINE / SERVER:');
    }

    if (targetBox) {
      if (files.targetReport) {
        const fname = files.targetReport.split(/[\\/]/).pop();
        targetBox.innerHTML = `🎯 Target Report: <span style="font-weight:700; color:var(--success);">✅ ${fname}</span>`;
      } else {
        const miss = remote
          ? (es ? 'Pendiente de subir (arrástralo en el recuadro de abajo)' : 'Pending upload below')
          : (es ? 'No encontrado en Descargas' : 'Not found in Downloads');
        targetBox.innerHTML = `🎯 Target Report: <span style="color:var(--amber, #d97706); font-weight:600;">⏳ ${miss}</span>`;
      }
    }

    if (dpBox) {
      const dpCache = data.dpCache || {};
      if (files.distributorPerformance) {
        const fname = files.distributorPerformance.split(/[\\/]/).pop();
        dpBox.innerHTML = `📊 Distributor Performance: <span style="font-weight:700; color:var(--success);">✅ ${fname}</span>`;
      } else if (dpCache.exists) {
        const cname = dpCache.dpFile || 'Distributor Performance';
        dpBox.innerHTML = `📊 Distributor Performance: <span style="font-weight:700; color:var(--success);">⚡ ${cname} (${es ? 'en caché · listo para Target-only' : 'cached · ready for Target-only'})</span>`;
      } else {
        const miss = remote
          ? (es ? 'Pendiente de subir (arrástralo en el recuadro de abajo)' : 'Pending upload below')
          : (es ? 'No encontrado en Escritorio' : 'Not found in Desktop');
        dpBox.innerHTML = `📊 Distributor Performance: <span style="color:var(--amber, #d97706); font-weight:600;">⏳ ${miss}</span>`;
      }
    }

    if (dsBox) {
      const ds = data.dataset || {};
      if (ds.exists && ds.activeMonth) {
        const totalP = ds.stats && ds.stats.activeFilteredAffiliates ? Number(ds.stats.activeFilteredAffiliates).toLocaleString('es-CO') : '';
        const whenTxt = ds.generatedAt ? bogFormat(ds.generatedAt, es ? 'es-CO' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }, Boolean(data.serverless) && !ds.importedFrom) : '';
        const whoTxt = ds.updatedBy ? (ds.updatedBy === 'local' ? (es ? 'equipo local' : 'local') : ds.updatedBy) : '';
        const srcTxt = ds.importedFrom || [ds.targetFile, ds.dpFile].filter(Boolean).join(' + ');
        const extra = [whenTxt, whoTxt ? `${es ? 'por' : 'by'} ${whoTxt}` : '', srcTxt].filter(Boolean).map(x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))).join(' · ');
        dsBox.innerHTML = `📦 ${es ? 'Dataset ya guardado en el servidor' : 'Dataset already saved on server'}: <strong style="color:var(--success);">${ds.activeMonth}</strong>${totalP ? ` · ${totalP} ${es ? 'personas' : 'people'}` : ''}${extra ? `<div style="margin-top:2px; font-size:0.73rem; color:var(--text-muted);">🕒 ${extra}</div>` : ''}`;
      } else {
        dsBox.textContent = es ? '📦 Aún no hay dataset guardado en el servidor: sube ambos reportes abajo.' : '📦 No saved dataset yet: upload both reports below.';
      }
    }

    if (btn) {
      const dpReady = Boolean(files.distributorPerformance || (data.dpCache && data.dpCache.exists));
      const ready = Boolean(files.targetReport && dpReady);
      btn.disabled = !ready;
      if (!ready) {
        btn.style.opacity = '0.6';
        btn.title = remote
          ? (es ? 'Sube primero los archivos necesarios' : 'Upload required files first')
          : (es ? 'Coloca los archivos en Descargas o Escritorio' : 'Place files in Downloads or Desktop');
      } else {
        btn.style.opacity = '1';
        btn.title = (!files.distributorPerformance && data.dpCache && data.dpCache.exists)
          ? (es ? 'Sincronización rápida Target-only usando el Distributor Performance en caché' : 'Fast Target-only sync using cached Distributor Performance')
          : '';
      }
    }
  } catch (e) {
    console.warn('pollServerStatus error:', e);
  }
}

async function loadServerDatasetDirectly() {
  const es = AppState.currentLang === 'es';
  showToast(es ? 'Cargando dataset desde el servidor...' : 'Loading dataset from server...', 'info');
  const ok = await store.loadFromServerDataset();
  if (ok) {
    showToast(es ? `¡Cargados ${store.affiliates.length.toLocaleString()} afiliados!` : `Loaded ${store.affiliates.length.toLocaleString()} affiliates!`, 'success');
    renderSidebar();
    renderHeader();
    navigateTo('dashboard');
  } else {
    showToast(es ? 'No se encontró dataset guardado en el servidor.' : 'No saved dataset found on server.', 'error');
  }
}

// ============= FILE UPLOAD HANDLING =============
function initUploadZone() {
  // uploadZone is now fully inline in renderImportPage() HTML via onclick/ondrop attributes
  // Nothing to do here — kept for backwards compatibility
}

function handleFileSelect(event) {
  const file = event.target.files[0];
  if (file) processExcelFile(file);
}

/**
 * Procesa un archivo Excel (.xlsb / .xls / .xlsx) usando SheetJS + xlsxparser.js
 */
async function processExcelFile(file) {
  if (!file) return;

  const logEl = document.getElementById('importLog');
  const resultEl = document.getElementById('uploadResult');

  if (logEl) { logEl.style.display = 'block'; logEl.innerHTML = ''; }
  if (resultEl) resultEl.style.display = 'none';

  const es = AppState.currentLang === 'es';

  function log(msg, type) {
    if (!logEl) return;
    const color = type === 'success' ? 'var(--success)' :
                  type === 'error'   ? 'var(--danger)'  : 'var(--text-secondary)';
    logEl.innerHTML += `<div style="color:${color}; margin:2px 0;">${msg}</div>`;
    logEl.scrollTop = logEl.scrollHeight;
  }

  // Verificar que SheetJS está disponible
  if (typeof XLSX === 'undefined') {
    log('❌ SheetJS no está disponible. Verifica tu conexión a internet.', 'error');
    return;
  }

  // Si es CSV → usar el parser CSV clásico
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'csv' || ext === 'txt' || ext === 'tsv') {
    processCsvFile(file);
    return;
  }

  try {
    if (typeof XLSXParser === 'undefined') {
      throw new Error('xlsxparser.js no cargado. Recarga la página.');
    }

    const { type, result } = await XLSXParser.importExcelFile(file, store, log);

    // Registrar en historial
    if (!store.importHistory) store.importHistory = [];
    store.importHistory.unshift({
      date: new Date().toISOString(),
      type: type === 'target_report' ? 'Target Report' : 'Distributor Performance',
      month: result.monthKey || '',
      monthKey: result.monthKey || '',
      recordCount: result.count || result.totalProcessed || 0,
    });
    if (store.importHistory.length > 50) store.importHistory = store.importHistory.slice(0, 50);
    store.save();

    // Correr predicciones con los nuevos datos
    store.runPredictions();

    // Mostrar resultado exitoso
    if (resultEl) {
      resultEl.style.display = 'block';
      const isTarget = type === 'target_report';
      const monthStr = result.monthKey ? ` · ${formatMonthLong(result.monthKey)}` : '';
      resultEl.innerHTML = `
        <div style="text-align:center; padding:20px; background:rgba(var(--success-rgb),.08); border-radius:var(--radius-md);">
          <div style="font-size:2.5rem; margin-bottom:8px;">${isTarget ? '🎯' : '📊'}</div>
          <h3 style="color:var(--success); margin:0 0 6px;">
            ${es ? '¡Importación exitosa!' : 'Import successful!'}
          </h3>
          <p style="color:var(--text-secondary); margin:0 0 16px; font-size:0.88rem;">
            <strong>${isTarget ? 'Target Report' : 'Distributor Performance'}</strong>${monthStr}
            ${isTarget
              ? `<br>${result.count} ${es ? 'afiliados importados' : 'affiliates imported'}`
              : `<br>${result.totalProcessed} ${es ? 'afiliados procesados' : 'affiliates processed'} · ${result.newCount} ${es ? 'nuevos' : 'new'} · ${result.updatedCount} ${es ? 'actualizados' : 'updated'}`
            }
          </p>
          <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
            <button class="btn btn-primary" onclick="navigateTo('dashboard')">
              📊 ${es ? 'Ver Dashboard' : 'View Dashboard'} →
            </button>
            <button class="btn btn-secondary" onclick="navigateTo('predictions')">
              🔮 ${es ? 'Ver Predicciones' : 'View Predictions'}
            </button>
          </div>
        </div>
      `;
    }

    renderSidebar();
    showToast(
      es ? 'Datos importados correctamente ✅' : 'Data imported successfully ✅',
      'success'
    );

    // Re-renderizar la página de importación para mostrar el historial actualizado
    setTimeout(() => navigateTo('import'), 2500);

  } catch (err) {
    log(`❌ Error: ${err.message}`, 'error');
    if (resultEl) {
      resultEl.style.display = 'block';
      resultEl.innerHTML = `
        <div style="text-align:center; padding:16px; background:rgba(var(--danger-rgb),.08); border-radius:var(--radius-md);">
          <div style="font-size:2rem; margin-bottom:8px;">❌</div>
          <h3 style="color:var(--danger); margin:0 0 8px;">${es ? 'Error al importar' : 'Import error'}</h3>
          <p style="color:var(--text-secondary); font-size:0.85rem; margin:0 0 14px;">${err.message}</p>
          <button class="btn btn-secondary" onclick="navigateTo('import')">
            ${es ? 'Intentar de nuevo' : 'Try again'}
          </button>
        </div>
      `;
    }
  }
}

/**
 * Procesa un archivo CSV clásico (formato plantilla del sistema).
 */
function processCsvFile(file) {
  if (!file) return;
  const resultEl = document.getElementById('csvResult') || document.getElementById('uploadResult');
  const es = AppState.currentLang === 'es';

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const records = CSVParser.parse(e.target.result);
      const affiliates = records.map(r => CSVParser.mapToAffiliate(r)).filter(a => a.id && a.name);

      if (affiliates.length === 0) {
        throw new Error(es
          ? 'No se encontraron registros válidos. Verifica que sea un CSV con la plantilla correcta.'
          : 'No valid records found. Please verify your CSV matches the template.');
      }

      const monthInput = document.getElementById('importMonth');
      const monthKey = monthInput ? monthInput.value : bogToday().slice(0, 7);

      store.importMonthlyData(monthKey, affiliates);

      if (!store.importHistory) store.importHistory = [];
      store.importHistory.unshift({
        date: new Date().toISOString(),
        type: 'CSV',
        month: monthKey,
        monthKey,
        recordCount: affiliates.length,
      });
      store.save();

      if (resultEl) {
        resultEl.style.display = 'block';
        resultEl.innerHTML = `
          <div style="text-align:center; padding:20px;">
            <div style="font-size:2.5rem; margin-bottom:8px;">✅</div>
            <h3 style="color:var(--success);">${es ? '¡CSV importado!' : 'CSV imported!'}</h3>
            <p style="color:var(--text-secondary); margin:6px 0 16px;">
              ${affiliates.length} ${es ? 'registros para' : 'records for'} ${formatMonthLong(monthKey)}
            </p>
            <button class="btn btn-primary" onclick="navigateTo('dashboard')">
              ${es ? 'Ir al Dashboard' : 'Go to Dashboard'} →
            </button>
          </div>
        `;
      }

      renderSidebar();
      showToast(es ? 'CSV importado correctamente' : 'CSV imported successfully', 'success');
    } catch (err) {
      if (resultEl) {
        resultEl.style.display = 'block';
        resultEl.innerHTML = `
          <div style="text-align:center; padding:16px;">
            <div style="font-size:2rem;">❌</div>
            <h3 style="color:var(--danger);">Error</h3>
            <p style="color:var(--text-secondary); font-size:0.85rem;">${err.message}</p>
          </div>
        `;
      }
    }
  };
  reader.readAsText(file);
}

// Legacy alias
function processFile(file) { processExcelFile(file); }

// ============= MODERN SVG CHARTS =============
function initDashboardCharts() {
  if (store.affiliates.length === 0) return;
  requestAnimationFrame(() => renderDashboardCharts());
}

function filterFromInsight(target) {
  if (target === 'ready') {
    AppState.predEtaFilter = 'one_month';
    navigateTo('predictions');
  } else if (target === 'churn' || target === 'atRisk') {
    AppState.filters.status = 'atRisk';
    navigateTo('affiliates');
  }
}

function getNiceMax(rawMax) {
  const safe = Math.max(rawMax * 1.12, 4);
  const stepRaw = safe / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const norm = stepRaw / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return niceNorm * mag * 4;
}

function positionChartTooltip(tooltipEl, x, y, chartWidth, html) {
  if (!tooltipEl) return;
  tooltipEl.classList.remove('align-left', 'align-right');
  if (x > chartWidth - 95) {
    tooltipEl.classList.add('align-right');
  } else if (x < 95) {
    tooltipEl.classList.add('align-left');
  }
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
  if (html !== undefined) tooltipEl.innerHTML = html;
}

// Smooth Catmull-Rom cubic bezier path builder
function buildSmoothPath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

// Chart 2: Modern Gradient Capsule Bars on Soft Track ("Top Product" reference style)
function renderRankTrackChart() {
  const container = document.getElementById('rankTrackChart');
  if (!container) return;

  const dist = store.getRankDistribution();
  const activeRanks = RANKS.filter(r => dist[r.id] > 0).slice(0, 7);

  if (activeRanks.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding:48px; color:var(--text-muted)">No data</div>`;
    return;
  }

  const width = Math.max(container.clientWidth || 300, 240);
  const height = 235;
  const pad = { top: 28, right: 10, bottom: 46, left: 10 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;

  const maxVal = Math.max(...activeRanks.map(r => dist[r.id]), 1);
  const trackBg = getComputedStyle(document.documentElement).getPropertyValue('--track-bg').trim() || '#EEF1F7';
  const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#8E95AC';
  const cardBg = getComputedStyle(document.documentElement).getPropertyValue('--bg-subtle').trim() || '#F7F8FC';

  const palettes = [
    ['#22E5C8', '#05B99E'],
    ['#8B6EFF', '#5232E0'],
    ['#FFA94D', '#FF7724'],
    ['#4ADE80', '#16A34A'],
    ['#38BDF8', '#0284C7'],
    ['#E879F9', '#A855F7'],
    ['#FB7185', '#E11D48']
  ];

  const colW = chartW / activeRanks.length;
  const barW = Math.min(24, colW * 0.44);

  let svg = `<svg width="100%" height="${height}" viewBox="0 0 ${width} ${height}" style="overflow:visible;">`;
  svg += `<defs>`;
  activeRanks.forEach((r, idx) => {
    const [c1, c2] = palettes[idx % palettes.length];
    svg += `<linearGradient id="rankBarG${idx}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>`;
  });
  svg += `</defs>`;

  activeRanks.forEach((r, idx) => {
    const count = dist[r.id];
    const cx = pad.left + idx * colW + colW / 2;
    const bx = cx - barW / 2;
    const fillH = Math.max(14, (count / maxVal) * chartH);
    const fillY = pad.top + chartH - fillH;

    // Soft full-height capsule background track
    svg += `<rect x="${bx}" y="${pad.top}" width="${barW}" height="${chartH}" rx="${barW / 2}" fill="${trackBg}"/>`;
    // Gradient filled bar
    svg += `<rect x="${bx}" y="${fillY}" width="${barW}" height="${fillH}" rx="${barW / 2}" fill="url(#rankBarG${idx})"/>`;
    // Pill label above bar
    svg += `<rect x="${cx - 15}" y="${Math.max(2, fillY - 22)}" width="30" height="17" rx="8" fill="${cardBg}"/>`;
    svg += `<text x="${cx}" y="${Math.max(14, fillY - 10)}" text-anchor="middle" fill="var(--text-primary)" font-size="10" font-weight="700">${count}</text>`;

    // Rank icon + readable label below (wrap two-word Elite names cleanly)
    const rankLabel = getRankName(r.id);
    const words = rankLabel.split(' ');
    svg += r.id === 'affiliate' ? `<text x="${cx}" y="${height - 26}" text-anchor="middle" font-size="11">${r.icon}</text>`
      : `<image href="/img/ranks/${r.id}.webp" x="${cx - 9}" y="${height - 41}" width="18" height="18"/>`;
    if (words.length > 1) {
      svg += `<text x="${cx}" y="${height - 14}" text-anchor="middle" fill="${textColor}" font-size="9" font-weight="600">${words[0]}<tspan x="${cx}" dy="10">${words.slice(1).join(' ')}</tspan></text>`;
    } else {
      svg += `<text x="${cx}" y="${height - 10}" text-anchor="middle" fill="${textColor}" font-size="9.5" font-weight="600">${rankLabel}</text>`;
    }
  });

  svg += `</svg>`;
  container.innerHTML = svg;
}

// Inline Mini Sparkline SVG for Affiliate Rows
function renderMiniSparklineSVG(values, color = '#16A34A') {
  if (!values || values.length < 2) {
    return `<svg width="100%" height="100%" viewBox="0 0 72 26"><line x1="4" y1="13" x2="68" y2="13" stroke="${color}" stroke-width="2" stroke-dasharray="3,3" opacity="0.5"/></svg>`;
  }
  const w = 72, h = 26, pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(max - min, 1);
  const pts = values.map((v, i) => ({
    x: pad + (i / (values.length - 1)) * (w - pad * 2),
    y: pad + (h - pad * 2) - ((v - min) / range) * (h - pad * 2)
  }));
  const d = buildSmoothPath(pts);
  const last = pts[pts.length - 1];
  return `
    <svg width="100%" height="100%" viewBox="0 0 ${w} ${h}">
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
      <circle cx="${last.x}" cy="${last.y}" r="2.5" fill="${color}"/>
    </svg>
  `;
}

// Affiliate Detail Smooth Spline Chart
function initAffiliateDetailCharts(affiliateId) {
  requestAnimationFrame(() => renderAffiliateHistoryChart(affiliateId));
}

function renderAffiliateHistoryChart(affiliateId) {
  const container = document.getElementById('affiliateHistoryChart');
  if (!container) return;

  // Un mes en curso cuyo volumen es idéntico al cierre anterior no se grafica como punto nuevo
  const history = store.getAffiliateTimeline(affiliateId).filter(h => !h.mirrored);
  if (history.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding:48px; color:var(--text-muted)">No history data</div>`;
    return;
  }

  const metric = AppState.detailMetric || 'lp3';
  const metricLabels = { lp3: 'LP (3N)', ov: 'OV', vp: 'VP' };
  const metricLabel = metricLabels[metric] || metric.toUpperCase();
  const width = Math.max(container.clientWidth || 380, 260);
  const height = 220;
  const pad = { top: 42, right: 24, bottom: 30, left: 48 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;

  const vals = history.map(h => h[metric] || 0);
  const maxVal = getNiceMax(Math.max(...vals, 1));
  const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#8E95AC';
  const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--border').trim() || '#E6E9F2';

  const points = history.map((h, idx) => {
    const val = h[metric] || 0;
    const x = history.length === 1
      ? pad.left + chartW / 2
      : pad.left + (idx / (history.length - 1)) * chartW;
    const y = pad.top + chartH - (val / maxVal) * chartH;
    return { x, y, val, label: formatMonthShort(h.month) };
  });

  const linePath = buildSmoothPath(points);
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${pad.top + chartH} L ${points[0].x.toFixed(1)} ${pad.top + chartH} Z`;
  const activeIdx = points.length - 1;

  let svg = `<svg width="100%" height="${height}" viewBox="0 0 ${width} ${height}" style="overflow:visible;">`;
  svg += `
    <defs>
      <linearGradient id="detAreaGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#06D6B8" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#06D6B8" stop-opacity="0.0"/>
      </linearGradient>
    </defs>
  `;

  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (chartH / 4) * i;
    const v = Math.round(maxVal - (maxVal / 4) * i);
    svg += `<line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="4,4"/>`;
    svg += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="${textColor}" font-size="10.5">${formatCompact(v)}</text>`;
  }

  svg += `<path d="${areaPath}" fill="url(#detAreaGrad)"/>`;
  svg += `<path d="${linePath}" fill="none" stroke="#06D6B8" stroke-width="3" stroke-linecap="round"/>`;

  points.forEach((p, idx) => {
    const isAct = idx === activeIdx;
    svg += `
      <g class="det-pt" data-idx="${idx}" style="cursor:pointer;">
        <circle cx="${p.x}" cy="${p.y}" r="${isAct ? 9 : 0}" fill="#06D6B8" opacity="0.2" class="pt-halo"/>
        <circle cx="${p.x}" cy="${p.y}" r="${isAct ? 5 : 3.5}" fill="${isAct ? '#06D6B8' : '#FFFFFF'}" stroke="#06D6B8" stroke-width="2.5" class="pt-dot"/>
        <circle cx="${p.x}" cy="${p.y}" r="16" fill="transparent"/>
      </g>
    `;
    svg += `<text x="${p.x}" y="${height - 8}" text-anchor="middle" fill="${isAct ? '#06D6B8' : textColor}" font-size="10.5" font-weight="${isAct ? '700' : '500'}">${p.label}</text>`;
  });

  svg += `</svg>`;

  const lastPt = points[activeIdx];
  container.innerHTML = `
    <div style="position:relative; width:100%;">
      ${svg}
      <div class="chart-tooltip" id="detTooltip"></div>
    </div>
  `;

  const tooltip = document.getElementById('detTooltip');
  positionChartTooltip(tooltip, lastPt.x, lastPt.y - 12, width, `${formatNumber(lastPt.val)} ${metricLabel} · ${lastPt.label}`);

  container.querySelectorAll('.det-pt').forEach(g => {
    g.addEventListener('mouseenter', () => {
      const idx = parseInt(g.dataset.idx);
      const pt = points[idx];
      container.querySelectorAll('.det-pt .pt-halo').forEach((h, i) => h.setAttribute('r', i === idx ? '9' : '0'));
      container.querySelectorAll('.det-pt .pt-dot').forEach((d, i) => {
        d.setAttribute('r', i === idx ? '5' : '3.5');
        d.setAttribute('fill', i === idx ? '#06D6B8' : '#FFFFFF');
      });
      positionChartTooltip(tooltip, pt.x, pt.y - 12, width, `${formatNumber(pt.val)} ${metricLabel} · ${pt.label}`);
    });
  });
}

// ============= HELPERS =============
function getScoreColor(score) {
  if (score >= 80) return 'var(--success)';
  if (score >= 55) return '#06D6B8';
  if (score >= 35) return 'var(--amber)';
  return 'var(--danger)';
}

function renderStatusBadge(status) {
  const configs = {
    onTrack: { class: 'badge-success', label: t('onTrack'), icon: '✅' },
    atRisk: { class: 'badge-warning', label: t('atRisk'), icon: '⚠️' },
    stalled: { class: 'badge-danger', label: t('stalled'), icon: '🔴' },
    promoted: { class: 'badge-info', label: t('promoted'), icon: '🏆' },
    maintaining: { class: 'badge-info', label: 'Manteniendo', icon: '➖' },
    below_highrank: { class: 'badge-warning', label: 'Recalificando', icon: '🔄' },
    preferred_customer: { class: 'badge-info', label: 'Cliente Preferente', icon: '🛒' },
    no_current_data: { class: 'badge-info', label: 'Sin datos del mes', icon: '➖' }
  };
  const config = configs[status] || configs.stalled;
  return `<span class="badge ${config.class}">${config.icon} ${config.label}</span>`;
}

function formatNumber(num) {
  if (typeof num !== 'number') num = parseFloat(num) || 0;
  return num.toLocaleString('es-CO', { maximumFractionDigits: 0 });
}

function formatCompact(num) {
  if (num >= 1000000) return `${(num / 1000000).toFixed(num % 1000000 === 0 ? 0 : 1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(num % 1000 === 0 ? 0 : 1)}k`;
  return String(num);
}

function formatMonthShort(monthStr) {
  if (!monthStr) return '';
  const [, month] = monthStr.split('-');
  const monthNames = AppState.currentLang === 'es'
    ? ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
    : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return monthNames[parseInt(month) - 1] || monthStr;
}

function formatMonthLong(monthStr) {
  if (!monthStr) return '';
  const [year] = monthStr.split('-');
  return `${formatMonthShort(monthStr)} ${year}`;
}

let _searchTimer = null;
function handleAffSearch(query) {
  AppState.filters.search = query;
  AppState.filters.page = 1;
  clearTimeout(_searchTimer);
  _searchTimer = setTimeout(() => {
    const contentArea = document.getElementById('contentArea');
    if (contentArea && AppState.currentPage === 'affiliates') {
      contentArea.innerHTML = renderAffiliatesPage();
      const inp = document.getElementById('affSearchInput');
      if (inp) { inp.focus(); inp.setSelectionRange(query.length, query.length); }
    }
  }, 140);
}

function handleGlobalSearch(query) {
  AppState.filters.search = query;
  AppState.filters.page = 1;
  clearTimeout(_searchTimer);
  _searchTimer = setTimeout(() => {
    if (AppState.currentPage !== 'affiliates' && query.length >= 2) {
      navigateTo('affiliates');
    } else if (AppState.currentPage === 'affiliates') {
      const contentArea = document.getElementById('contentArea');
      if (contentArea) contentArea.innerHTML = renderAffiliatesPage();
    }
  }, 140);
}

// ───────────── Buscador en pantallas pequeñas: ventana completa con resultados al escribir ─────────────
const SEARCH_MODAL_MAX = 30;
function searchModalEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function openSearchModal() {
  if (document.getElementById('searchModal')) return;
  const es = AppState.currentLang === 'es';
  const m = document.createElement('div');
  m.id = 'searchModal';
  m.className = 'search-modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.setAttribute('aria-label', es ? 'Buscar' : 'Search');
  m.innerHTML = `<div class="search-modal-panel">
      <form class="search-modal-bar">
        <div class="header-search"><span class="search-icon">${uiIcon('search', 17)}</span>
          <input type="search" id="searchModalInput" enterkeyhint="search" autocomplete="off" placeholder="${t('search')}"></div>
        <button type="button" class="btn btn-ghost btn-sm" data-close>${es ? 'Cerrar' : 'Close'}</button>
      </form>
      <div class="search-modal-results" id="searchModalResults" aria-live="polite"></div></div>`;
  document.body.appendChild(m);
  const inp = m.querySelector('input');
  let timer = null;
  inp.value = AppState.filters.search || '';
  inp.oninput = () => { clearTimeout(timer); timer = setTimeout(renderSearchModalResults, 120); };
  m.querySelector('form').onsubmit = e => { e.preventDefault(); searchModalAll(); };
  m.onclick = e => {
    const row = e.target.closest('[data-id]');
    if (row) { closeSearchModal(); navigateTo('affiliate-detail', row.dataset.id); }
    else if (e.target === m || e.target.closest('[data-close]')) closeSearchModal();
    else if (e.target.closest('[data-all]')) searchModalAll();
  };
  m.onkeydown = e => {
    if (e.key === 'Escape') { closeSearchModal(); return; }
    if (e.key !== 'Tab') return;                                  // el foco no sale de la ventana
    const f = [...m.querySelectorAll('input, button')], first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  inp.focus();
  inp.select();
  renderSearchModalResults();
}
function closeSearchModal() {
  const m = document.getElementById('searchModal');
  if (!m) return;
  m.remove();
  const b = document.querySelector('.search-open-btn');
  if (b) b.focus();
}
function searchModalAll() {
  const q = document.getElementById('searchModalInput').value.trim();
  if (!q) return;
  closeSearchModal();
  AppState.filters.search = q;
  AppState.filters.page = 1;
  navigateTo('affiliates');
}
function renderSearchModalResults() {
  const box = document.getElementById('searchModalResults');
  if (!box) return;
  const es = AppState.currentLang === 'es';
  const q = document.getElementById('searchModalInput').value.trim().toLowerCase();
  const msg = txt => { box.innerHTML = `<p class="search-modal-msg">${txt}</p>`; };
  if (q.length < 2) return msg(es ? 'Escribe al menos 2 letras del nombre, el ID o el matriculador.' : 'Type at least 2 characters of the name, ID or enroller.');
  const found = [];
  let more = false;
  for (const a of store.affiliates) {
    if (!(a._q || `${a.name} ${a.id} ${a.leaderName || ''}`.toLowerCase()).includes(q)) continue;
    if (found.length === SEARCH_MODAL_MAX) { more = true; break; }
    found.push(a);
  }
  if (!found.length) return msg(es ? 'Sin resultados. Revisa la escritura o prueba con el ID.' : 'No results. Check the spelling or try the ID.');
  box.innerHTML = found.map(a => {
    const rank = RANKS.find(r => r.id === (a.highestRank || a.rankId)) || RANKS[0];
    return `<button type="button" class="search-modal-row" data-id="${searchModalEsc(a.id)}">
      <span class="spark-avatar" style="background:${rank.color}">${searchModalEsc((a.name || '?').charAt(0))}</span>
      <span class="search-modal-text"><strong>${searchModalEsc(a.name)}</strong><small>ID ${searchModalEsc(a.id)} · ${getRankName(rank.id)}${a.leaderName ? ' · ' + searchModalEsc(a.leaderName) : ''}</small></span></button>`;
  }).join('') + (more ? `<button type="button" class="btn btn-secondary btn-sm" data-all style="margin:10px auto; display:block;">${es ? 'Ver todos los resultados' : 'See all results'}</button>` : '');
}

function toggleMobileSidebar(forceState = null) {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  if (!sidebar) return;
  const open = forceState !== null ? forceState : !sidebar.classList.contains('mobile-open');
  sidebar.classList.toggle('mobile-open', open);
  if (backdrop) backdrop.classList.toggle('active', open);
}

// ============= ACTIONS =============
function loadDemo() {
  store.loadDemoData();
  renderSidebar();
  navigateTo('dashboard');
  showToast(AppState.currentLang === 'es' ? '¡Datos demo (6 meses) cargados!' : 'Demo data (6 months) loaded!', 'success');
}

function clearAllData() {
  if (confirm(AppState.currentLang === 'es' ? '¿Estás seguro de limpiar todos los datos?' : 'Are you sure you want to clear all data?')) {
    localStorage.removeItem('4life_data');
    if (typeof store.clearServerCache === 'function') store.clearServerCache();
    store.affiliates = [];
    store.leaders = [];
    store.monthlyData = {};
    store.importHistory = [];
    store.predictions = {};
    renderSidebar();
    navigateTo('dashboard');
    showToast(AppState.currentLang === 'es' ? 'Datos eliminados' : 'Data cleared', 'info');
  }
}

function exportData() {
  const affiliates = store.affiliates;
  if (affiliates.length === 0) return;

  const headers = ['ID', 'Name', 'Rank', 'VP', 'LP_3Niveles', 'OV', 'Enrollees', 'Qualified_Legs', 'Prediction_Score', 'Status', 'Leader'];
  let csv = headers.join(',') + '\n';

  affiliates.forEach(a => {
    csv += [
      a.id, `"${a.name}"`, getRankName(a.rankId), a.vp, a.lp3, a.ov, a.enrolled, a.qualifiedLegs || 0,
      a.predictionScore, a.status, `"${a.leaderName || ''}"`
    ].join(',') + '\n';
  });

  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `4Life_Affiliates_${bogToday()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ============= TOAST =============
function showToast(message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.info}</span>
    <span class="toast-message">${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(12px)';
    toast.style.transition = 'all 0.25s ease';
    setTimeout(() => toast.remove(), 250);
  }, 3500);
}


// ============= EMAIL GENERATOR & HTML TEMPLATES =============
function buildEmailHTML(a) {
  const ae = a.advancementEval || {};
  const name = a.name || 'Afiliado';
  const firstName = name.split(' ')[0];
  const currentRank = ae.currentRank || a.rankId || 'Afiliado';
  const targetRank = ae.targetRank || a.targetRank || 'Próximo Rango';
  const progress = ae.progress || a.predictionScore || 0;
  const missing = ae.missingRequirements || [];
  const enroller = a.enrollerName || a.leaderName || '';
  const enrollerId = a.enrollerId || a.leaderId || '';
  const vp = typeof a.vp === 'number' ? a.vp.toLocaleString('es-CO') : (a.vp || 0);
  const lp3 = typeof a.lp3 === 'number' ? a.lp3.toLocaleString('es-CO') : (a.lp3 || 0);

  const now = bogNow();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthsEs = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const monthName = monthsEs[now.getMonth()];

  let missingItemsHtml = '';
  if (missing.length > 0) {
    missingItemsHtml = missing.map(m => `
      <tr>
        <td style="padding: 6px 0; color: #92400e; font-size: 13px; font-weight: 600;">
          <span style="display:inline-block; width:8px; height:8px; background:#f59e0b; border-radius:50%; margin-right:8px;"></span>
          ${m}
        </td>
      </tr>
    `).join('');
  } else {
    missingItemsHtml = `
      <tr>
        <td style="padding: 6px 0; color: #166534; font-size: 13px; font-weight: 700;">
          🎉 ¡Has completado el 100% de los requisitos numéricos para tu calificación!
        </td>
      </tr>
    `;
  }

  const enrollerBox = enroller ? `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; margin-bottom:20px;">
      <tr>
        <td style="padding:14px 18px;">
          <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase; margin-bottom:3px;">Tu Matriculador de Apoyo</div>
          <div style="font-size:14px; font-weight:800; color:#0f172a;">${enroller} ${enrollerId ? `<span style="font-weight:500; color:#64748b; font-size:12px;">(ID: ${enrollerId})</span>` : ''}</div>
          <div style="font-size:12px; color:#475569; margin-top:4px;">Ponte en contacto con tu matriculador para coordinar la estrategia de cierre de mes.</div>
        </td>
      </tr>
    </table>` : '';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>¡Tu Avance a ${targetRank} en 4Life!</title>
</head>
<body style="margin:0; padding:24px 12px; background-color:#f1f5f9; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#1e293b;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px; margin:0 auto; background-color:#ffffff; border-radius:16px; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.06); border:1px solid #e2e8f0;">
    <!-- HEADER -->
    <tr>
      <td style="background:linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding:32px 28px; text-align:center;">
        <div style="display:inline-block; background:rgba(255,255,255,0.15); color:#93c5fd; font-size:11px; font-weight:800; letter-spacing:1.5px; text-transform:uppercase; padding:5px 14px; border-radius:20px; margin-bottom:12px; border:1px solid rgba(255,255,255,0.2);">
          4LIFE INTELLIGENCE HUB · PLAN DE AVANCE
        </div>
        <h1 style="color:#ffffff; font-size:24px; font-weight:800; margin:6px 0 4px; letter-spacing:-0.5px;">
          ¡Tu Próximo Avance de Rango!
        </h1>
        <p style="color:#cbd5e1; font-size:14px; margin:0;">
          Tu Proyecto de Vida · 4Life Colombia
        </p>
      </td>
    </tr>

    <!-- BODY -->
    <tr>
      <td style="padding:28px 28px 12px;">
        <p style="font-size:16px; font-weight:700; color:#1e293b; margin:0 0 14px;">
          Hola, ${firstName} 👋
        </p>
        <p style="font-size:14px; color:#475569; line-height:1.6; margin:0 0 22px;">
          Queremos felicitarte por el trabajo que vienes realizando con tu equipo. Según la evaluación en tiempo real de 4Life Intelligence, estás muy cerca de conquistar un nuevo rango en tu carrera:
        </p>

        <!-- RANK COMPARISON -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; margin-bottom:20px;">
          <tr>
            <td style="padding:18px 20px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td width="44%" align="center" style="padding:8px 4px;">
                    <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase; margin-bottom:4px;">Rango Actual</div>
                    <div style="font-size:15px; font-weight:800; color:#0f172a;">${currentRank}</div>
                  </td>
                  <td width="12%" align="center" style="font-size:20px; color:#2563eb; font-weight:800;">➔</td>
                  <td width="44%" align="center" style="padding:10px 6px; background:#eff6ff; border-radius:8px; border:1px dashed #3b82f6;">
                    <div style="font-size:11px; font-weight:800; color:#1d4ed8; text-transform:uppercase; margin-bottom:4px;">Meta Oficial</div>
                    <div style="font-size:16px; font-weight:900; color:#1e40af;">🏆 ${targetRank}</div>
                  </td>
                </tr>
              </table>

              <!-- PROGRESS BAR -->
              <div style="margin-top:16px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="font-size:12px; font-weight:700; color:#334155;">Progreso de Calificación</td>
                    <td align="right" style="font-size:13px; font-weight:800; color:#2563eb;">${progress}%</td>
                  </tr>
                </table>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e2e8f0; border-radius:6px; overflow:hidden; height:10px; margin-top:6px;">
                  <tr>
                    <td width="${progress}%" style="background:linear-gradient(90deg, #3b82f6, #10b981); height:10px; border-radius:6px;"></td>
                    <td width="${100 - progress}%"></td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>
        </table>

        <!-- METRICS TILES -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
          <tr>
            <td width="48%" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:14px; vertical-align:top;">
              <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Volumen Personal (VP)</div>
              <div style="font-size:20px; font-weight:800; color:#0f172a; margin:4px 0;">${vp} <span style="font-size:12px; color:#64748b; font-weight:500;">LP</span></div>
              <div style="font-size:11px; color:#10b981; font-weight:600;">✓ Calificado al mes</div>
            </td>
            <td width="4%"></td>
            <td width="48%" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:14px; vertical-align:top;">
              <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Volumen 3 Niveles (GLP)</div>
              <div style="font-size:20px; font-weight:800; color:#2563eb; margin:4px 0;">${lp3} <span style="font-size:12px; color:#64748b; font-weight:500;">LP</span></div>
              <div style="font-size:11px; color:#64748b;">Niveles 1 a 3 de tu red</div>
            </td>
          </tr>
        </table>

        <!-- MISSING REQUIREMENTS -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${missing.length ? '#fffbeb' : '#f0fdf4'}; border:1px solid ${missing.length ? '#fde68a' : '#bbf7d0'}; border-radius:12px; margin-bottom:22px;">
          <tr>
            <td style="padding:16px 20px;">
              <div style="font-size:13px; font-weight:800; color:${missing.length ? '#92400e' : '#166534'}; margin-bottom:8px;">
                ${missing.length ? '📋 Requisitos que faltan para consolidar tu avance:' : '✅ ¡Requisitos Completos!'}
              </div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${missingItemsHtml}
              </table>
            </td>
          </tr>
        </table>

        <!-- MATRICULADOR CARD -->
        ${enrollerBox}

        <!-- DEADLINE CALLOUT -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9; border-radius:10px; margin-bottom:24px;">
          <tr>
            <td style="padding:14px 18px; font-size:13px; color:#475569; line-height:1.5;">
              ⏰ <strong>Cierre Oficial:</strong> Tienes hasta el <strong>${lastDay} de ${monthName}</strong> para consolidar las órdenes e inscripciones de tu equipo. ¡Cada LP cuenta!
            </td>
          </tr>
        </table>

        <!-- CTA BUTTON -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:26px;">
          <tr>
            <td align="center">
              <a href="mailto:?subject=Estrategia%20de%20Cierre%20de%20Mes%204Life%20-%20${encodeURIComponent(targetRank)}&body=Hola%20${encodeURIComponent(enroller || 'equipo')}%2C%20estoy%20a%20un%20paso%20de%20calificar%20a%20${encodeURIComponent(targetRank)}%20(${progress}%25%20completado).%20%C2%A1Coordinemos%20el%20cierre!" style="display:inline-block; background:#2563eb; color:#ffffff; font-size:14px; font-weight:700; text-decoration:none; padding:14px 28px; border-radius:8px; box-shadow:0 4px 12px rgba(37,99,235,0.25);">
                🚀 Coordinar Cierre de Mes
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- FOOTER -->
    <tr>
      <td style="background-color:#f8fafc; border-top:1px solid #e2e8f0; padding:20px 28px; text-align:center;">
        <p style="font-size:12px; color:#64748b; margin:0 0 4px;">
          Notificación generada por <strong>4Life Predict Intelligence Hub</strong>
        </p>
        <p style="font-size:11px; color:#94a3b8; margin:0;">
          Afiliado: ${name} · ID: ${a.id} ${a.department ? `· ${a.department}` : ''}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildEmailText(a) {
  const ae = a.advancementEval || {};
  const name = a.name || 'Afiliado';
  const firstName = name.split(' ')[0];
  const currentRank = ae.currentRank || a.rankId || '';
  const targetRank = ae.targetRank || a.targetRank || '';
  const progress = ae.progress || a.predictionScore || 0;
  const missing = ae.missingRequirements || [];
  const enroller = a.enrollerName || a.leaderName || '';
  const enrollerId = a.enrollerId || a.leaderId || '';
  const vp = typeof a.vp === 'number' ? a.vp.toLocaleString('es-CO') : (a.vp || 0);
  const lp3 = typeof a.lp3 === 'number' ? a.lp3.toLocaleString('es-CO') : (a.lp3 || 0);

  const now = bogNow();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthsEs = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const monthName = monthsEs[now.getMonth()];

  let missingLines = '';
  if (missing.length) {
    missingLines = '\n📋 Requisitos que aún te faltan:\n';
    missing.forEach(req => {
      missingLines += `   • ${req}\n`;
    });
  } else {
    missingLines = '\n✅ ¡Ya cumples todos los requisitos numéricos para calificar!\n';
  }

  return `Hola ${firstName},

Espero que estés muy bien. Te escribimos desde 4Life (Tu Proyecto de Vida) para compartirte una gran noticia:

🏆 Estás a un paso de avanzar al rango ${targetRank}.

📊 Tu progreso actual hacia ${targetRank}: ${progress}%
   • Rango actual: ${currentRank}
   • VP este mes: ${vp} LP
   • LP 3 Niveles: ${lp3} LP
${missingLines}
⏰ Este mes tienes hasta el ${lastDay} de ${monthName} para cerrar fuerte y lograr tu avance.

¡Cada punto que sumas esta semana puede hacer la diferencia! Si necesitas apoyo o tienes preguntas sobre cómo acelerar tu avance, comunícate con tu equipo.

${enroller ? `Tu matriculador: ${enroller} ${enrollerId ? `(ID: ${enrollerId})` : ''}\n` : ''}
¡Mucho éxito! Creemos en tu potencial. 🚀

— Equipo 4Life Intelligence Hub`;
}

// Global state for email views
AppState.emailViews = AppState.emailViews || {};
AppState.emailSearch = AppState.emailSearch || '';
AppState.emailFilter = AppState.emailFilter || 'all'; // 'all' | 'ready' | 'ontrack'

function renderEmailGeneratorPage() {
  const affiliates = store.affiliates;

  if (!affiliates.length) {
    return `<div class="page-wrapper"><div class="card text-center" style="max-width:520px;margin:60px auto;padding:40px;">
      <div style="font-size:3rem;margin-bottom:1rem;">📧</div>
      <h2 style="margin-bottom:.5rem;">Generador de Emails</h2>
      <p style="color:var(--text-muted);margin-bottom:1.5rem;">Importa los datos del mes para generar emails personalizados.</p>
      <button class="btn btn-primary" onclick="navigateTo('import')">📥 ${t('importData')}</button>
    </div></div>`;
  }

  const allTargets = affiliates.filter(a =>
    a.isPotentialAdvancement && (a.predictionScore || 0) >= 40
  ).sort((a, b) => (b.predictionScore || 0) - (a.predictionScore || 0));

  const readyTargets = allTargets.filter(a => (a.predictionScore || 0) >= 70);
  const onTrackTargets = allTargets.filter(a => (a.predictionScore || 0) < 70);

  // Filter
  const q = (AppState.emailSearch || '').trim().toLowerCase();
  const currentFilter = AppState.emailFilter || 'all';

  const filteredTargets = allTargets.filter(a => {
    if (q) {
      const matchName = (a.name || '').toLowerCase().includes(q);
      const matchId = String(a.id || '').toLowerCase().includes(q);
      const matchEnroller = (a.enrollerName || a.leaderName || '').toLowerCase().includes(q);
      if (!matchName && !matchId && !matchEnroller) return false;
    }
    if (currentFilter === 'ready') return (a.predictionScore || 0) >= 70;
    if (currentFilter === 'ontrack') return (a.predictionScore || 0) < 70;
    return true;
  });

  const cards = filteredTargets.map((a, idx) => {
    const ae = a.advancementEval || {};
    const progress = ae.progress || a.predictionScore || 0;
    const isReady = (a.predictionScore || 0) >= 70;
    const badgeColor = isReady ? '#10b981' : '#3b82f6';
    const badgeLabel = isReady ? '🚀 Listo' : '📈 En Camino';
    const mode = AppState.emailViews[a.id] || 'preview';
    const emailHtml = buildEmailHTML(a);
    const emailText = buildEmailText(a);

    // Escape for embedding
    const escapedHtmlForAttr = emailHtml.replace(/"/g, '&quot;');

    return `
    <div class="card" style="margin-bottom:1.5rem; padding:20px;" id="email-card-${a.id}">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px; flex-wrap:wrap;">
        <div style="min-width:220px; flex:1;">
          <div style="font-weight:800; font-size:1.05rem; color:var(--text);">${a.name}</div>
          <div style="color:var(--text-muted); font-size:0.82rem;">
            ID: <strong>${a.id}</strong> ${a.department ? `· ${a.department}` : ''}
            ${a.enrollerName || a.leaderName ? `· Matriculador: <strong>${a.enrollerName || a.leaderName}</strong>` : ''}
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span style="background:${badgeColor}; color:#fff; padding:4px 12px; border-radius:999px; font-size:0.8rem; font-weight:700;">
            ${badgeLabel} ${progress}%
          </span>
          <span class="badge badge-secondary" style="font-size:0.82rem;">
            ${ae.currentRank || a.rankId || ''} ➔ <strong>${ae.targetRank || ''}</strong>
          </span>
        </div>
      </div>

      <!-- VIEW MODE SWITCHER -->
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px; border-bottom:1px solid var(--border); padding-bottom:8px;">
        <div style="display:flex; gap:6px;">
          <button class="btn btn-xs ${mode === 'preview' ? 'btn-primary' : 'btn-ghost'}" onclick="setEmailViewMode('${a.id}', 'preview')">
            👁️ Vista Previa (Diseño Gráfico)
          </button>
          <button class="btn btn-xs ${mode === 'html' ? 'btn-primary' : 'btn-ghost'}" onclick="setEmailViewMode('${a.id}', 'html')">
            📄 Código HTML (CMS / Email Marketing)
          </button>
          <button class="btn btn-xs ${mode === 'text' ? 'btn-primary' : 'btn-ghost'}" onclick="setEmailViewMode('${a.id}', 'text')">
            📝 Texto Plano (WhatsApp / Mensaje)
          </button>
        </div>
        <div style="font-size:0.75rem; color:var(--text-muted);">
          Plantilla HTML responsive compatible con Gmail, Outlook y CMS
        </div>
      </div>

      <!-- VIEW CONTENT -->
      <div style="margin-bottom:14px;">
        ${mode === 'preview' ? `
          <div style="border:1px solid var(--border); border-radius:10px; overflow:hidden; background:#f1f5f9; padding:8px;">
            <iframe id="iframe-email-${a.id}" style="width:100%; height:460px; border:none; border-radius:8px; background:#ffffff;" srcdoc="${escapedHtmlForAttr}"></iframe>
          </div>
        ` : (mode === 'html' ? `
          <div style="position:relative;">
            <textarea id="html-source-${a.id}" class="form-control" readonly style="width:100%; height:320px; font-family:Consolas, Monaco, monospace; font-size:0.75rem;">${emailHtml}</textarea>
          </div>
        ` : `
          <div style="position:relative;">
            <textarea id="text-source-${a.id}" class="form-control" readonly style="width:100%; height:300px;">${emailText}</textarea>
          </div>
        `)}
      </div>

      <!-- ACTIONS BAR -->
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <button class="btn btn-primary btn-sm" onclick="copyEmailHtmlAction('${a.id}')">
          📋 Copiar HTML para CMS
        </button>
        <button class="btn btn-secondary btn-sm" onclick="copyEmailTextAction('${a.id}')">
          📋 Copiar Texto Plano
        </button>
        <button class="btn btn-secondary btn-sm" onclick="openMailClient('${a.id}')">
          ✉️ Abrir en Correo
        </button>
        <button class="btn btn-ghost btn-sm" onclick="downloadEmailSingle('${a.id}')">
          ⬇️ Descargar .html
        </button>
      </div>
    </div>`;
  }).join('');

  return `
  <div class="page-wrapper">
    <div class="page-header">
      <div>
        <h1 class="page-title">📧 Generador de Emails & Plantillas HTML</h1>
        <p class="page-subtitle">Plantillas gráficas responsivas listas para copiar en CMS propios, plataformas de correo (SendGrid, Mailchimp, CRM) o enviar directamente.</p>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-primary btn-sm" onclick="downloadAllHtmlZip()">⬇️ Descargar Todos en HTML</button>
        <button class="btn btn-secondary btn-sm" onclick="downloadAllEmails()">⬇️ Descargar Todos (.txt)</button>
        <button class="btn btn-ghost btn-sm" onclick="navigateTo('predictions')">← Predicciones</button>
      </div>
    </div>

    <div id="emailAutomation">${renderEmailAutomationPanel()}</div>

    <h3 style="margin:8px 0 12px;">✍️ ${'Vista individual y plantillas'}</h3>
    <!-- Filtros de búsqueda -->
    <div class="card" style="padding:16px 20px; margin-bottom:20px;">
      <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; margin-bottom:12px;">
        <input type="text" class="form-control" placeholder="Buscar por afiliado, ID o matriculador..." value="${AppState.emailSearch || ''}"
          oninput="AppState.emailSearch=this.value; navigateTo('email-generator')" style="min-width:240px; flex:1; max-width:400px;">
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-xs ${currentFilter === 'all' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.emailFilter='all'; navigateTo('email-generator')">
          Todos con Avance (${allTargets.length})
        </button>
        <button class="btn btn-xs ${currentFilter === 'ready' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.emailFilter='ready'; navigateTo('email-generator')">
          🚀 Prob. ≥ 70% (${readyTargets.length})
        </button>
        <button class="btn btn-xs ${currentFilter === 'ontrack' ? 'btn-primary' : 'btn-secondary'}" onclick="AppState.emailFilter='ontrack'; navigateTo('email-generator')">
          📈 Prob. 40–69% (${onTrackTargets.length})
        </button>
      </div>
    </div>

    ${filteredTargets.length === 0 ? `
    <div class="card text-center" style="padding:40px;">
      <div style="font-size:2.5rem; margin-bottom:1rem;">🎯</div>
      <h3>No se encontraron afiliados con los criterios seleccionados</h3>
      <p style="color:var(--text-muted);">Revisa tus términos de búsqueda o filtros.</p>
    </div>` : cards}
  </div>`;
}


// ============= AUTOMATIZACIÓN DE CORREOS (servidor local) =============
AppState.emailAuto = AppState.emailAuto || { status: null, plan: null, log: null, kind: 'avance', busy: false, result: null, preview: null, error: null };

function escHtmlUI(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function emailApi(path, opts) {
  const resp = await fetch(path, opts);
  let data = {};
  try { data = await resp.json(); } catch (e) { /* respuesta vacía */ }
  if (!resp.ok || data.success === false) throw new Error(data.error || data.message || ('HTTP ' + resp.status));
  return data;
}

function rerenderEmailAutomation() {
  const el = document.getElementById('emailAutomation');
  if (el) el.innerHTML = renderEmailAutomationPanel();
}

async function initEmailAutomation() {
  const st = AppState.emailAuto;
  try {
    st.error = null;
    st.status = await emailApi('/api/email/status');
    st.log = (await emailApi('/api/email/log')).items;
    st.plan = await emailApi('/api/email/plan?kind=' + encodeURIComponent(st.kind));
  } catch (e) {
    st.error = 'No se pudo conectar con el servidor local (¿está corriendo server.py?): ' + e.message;
  }
  rerenderEmailAutomation();
}

async function emailAutoSetKind(kind) {
  AppState.emailAuto.kind = kind;
  AppState.emailAuto.preview = null;
  AppState.emailAuto.result = null;
  try { AppState.emailAuto.plan = await emailApi('/api/email/plan?kind=' + encodeURIComponent(kind)); }
  catch (e) { AppState.emailAuto.error = e.message; }
  rerenderEmailAutomation();
}

async function emailAutoSend(live) {
  const st = AppState.emailAuto;
  if (st.busy) return;
  const n = st.plan ? st.plan.summary.sendable : 0;
  if (live) {
    const lim = st.status.config.limits.maxPerRun;
    if (!confirm(`Vas a ENVIAR correos reales: hasta ${Math.min(n, lim)} mensajes de la campaña "${st.status.kinds[st.kind]}". Esta acción no se puede deshacer. ¿Continuar?`)) return;
  }
  st.busy = true; st.result = null; st.error = null; rerenderEmailAutomation();
  try {
    st.result = await emailApi('/api/email/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: st.kind, live }) });
    st.log = (await emailApi('/api/email/log')).items;
    st.plan = await emailApi('/api/email/plan?kind=' + encodeURIComponent(st.kind));
    st.status = await emailApi('/api/email/status');
  } catch (e) { st.error = e.message; }
  st.busy = false;
  rerenderEmailAutomation();
}

async function emailAutoPreview(id) {
  const st = AppState.emailAuto;
  try { st.preview = await emailApi('/api/email/preview?kind=' + encodeURIComponent(st.kind) + '&id=' + encodeURIComponent(id)); st.error = null; }
  catch (e) { st.error = e.message; }
  rerenderEmailAutomation();
}

async function emailAutoUploadContacts(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const st = AppState.emailAuto;
  try {
    const text = await file.text();
    const r = await emailApi('/api/contacts', { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: text });
    showToast(`Contactos: ${r.added} nuevos, ${r.updated} actualizados, ${r.invalid} inválidos (total ${r.total})`, 'success');
    await initEmailAutomation();
  } catch (e) { st.error = e.message; rerenderEmailAutomation(); }
}

function emailAutoDownloadTemplate() {
  // Plantilla con los afiliados del segmento actual para que solo completes el correo
  const rows = ['id,email,optout'];
  const items = (AppState.emailAuto.plan && AppState.emailAuto.plan.items) || [];
  items.forEach(i => { if (i.skip === 'sin_email') rows.push(`${i.id},,`); });
  if (rows.length === 1) rows.push('5959517,afiliado@ejemplo.com,');
  const blob = new Blob(['﻿' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'contactos_4life.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function emailAutoSaveConfig() {
  const g = (id) => document.getElementById(id);
  const kinds = Array.from(document.querySelectorAll('.sch-kind:checked')).map(c => c.value);
  const body = {
    smtp: { host: g('cfgHost').value.trim(), port: parseInt(g('cfgPort').value, 10) || 587, security: g('cfgSec').value, username: g('cfgUser').value.trim() },
    from: { name: g('cfgFromName').value.trim(), email: g('cfgFromEmail').value.trim() },
    replyTo: g('cfgReply').value.trim(),
    liveSendEnabled: g('cfgLive').checked,
    showProbabilityToAffiliate: g('cfgShowProb').checked,
    limits: { maxPerRun: parseInt(g('cfgMaxRun').value, 10) || 50, maxPerDay: parseInt(g('cfgMaxDay').value, 10) || 200, cooldownDays: parseInt(g('cfgCooldown').value, 10) || 7, secondsBetween: 2 },
    segments: { avance: { minProbability3m: parseInt(g('cfgMinProb').value, 10) || 40 } },
    schedule: { enabled: g('cfgSchEnabled').checked, time: g('cfgSchTime').value || '09:00',
      daysOfMonth: g('cfgSchDays').value.split(',').map(x => parseInt(x.trim(), 10)).filter(x => x >= 1 && x <= 31), kinds, processImportFirst: true }
  };
  try {
    await emailApi('/api/email/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    showToast('Configuración guardada', 'success');
    await initEmailAutomation();
  } catch (e) { AppState.emailAuto.error = e.message; rerenderEmailAutomation(); }
}

async function emailAutoTestSmtp() {
  try { const r = await emailApi('/api/email/test-smtp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); showToast(r.message, 'success'); }
  catch (e) { AppState.emailAuto.error = 'SMTP: ' + e.message; rerenderEmailAutomation(); }
}

function renderEmailAutomationPanel() {
  const st = AppState.emailAuto;
  if (st.error && !st.status) {
    return `<div class="card" style="padding:20px; margin-bottom:20px; border-left:4px solid var(--danger);"><strong>📬 Automatización de correos</strong><p style="margin:8px 0 0; color:var(--text-muted); font-size:0.85rem;">${escHtmlUI(st.error)}</p></div>`;
  }
  if (!st.status) {
    return `<div class="card" style="padding:20px; margin-bottom:20px;"><strong>📬 Automatización de correos</strong><p style="margin:8px 0 0; color:var(--text-muted);">Cargando…</p></div>`;
  }
  const S = st.status, cfg = S.config, plan = st.plan;
  const pill = (ok, okTxt, badTxt) => `<span class="badge ${ok ? 'badge-success' : 'badge-warning'}">${ok ? '✅' : '⚠️'} ${ok ? okTxt : badTxt}</span>`;
  const skipLabels = { sin_email: 'Sin correo', baja: 'Dio de baja', cooldown: 'Ya contactado', email_invalido: 'Correo inválido' };
  const kindsOptions = Object.entries(S.kinds).map(([k, v]) => `<option value="${k}" ${k === st.kind ? 'selected' : ''}>${escHtmlUI(v)}</option>`).join('');
  const planRows = plan ? plan.items.slice(0, 40).map(i => `
    <tr>
      <td>${escHtmlUI(i.name)}<div style="font-size:0.7rem; color:var(--text-muted);">ID ${escHtmlUI(i.id)}</div></td>
      <td>${i.probability3m == null ? '—' : i.probability3m + '%'}</td>
      <td>${i.skip ? `<span class="badge badge-warning">${skipLabels[i.skip] || i.skip}</span>` : `<span class="badge badge-success">Listo · ${escHtmlUI(i.email)}</span>`}</td>
      <td><button class="btn btn-xs btn-ghost" onclick="emailAutoPreview('${escHtmlUI(i.id)}')">👁️ Ver correo</button></td>
    </tr>`).join('') : '';
  const sm = plan ? plan.summary : null;
  const skippedTxt = sm ? Object.entries(sm.skipped).map(([k, v]) => `${v} ${skipLabels[k] || k}`).join(' · ') : '';
  const r = st.result;
  const resultHtml = r ? `<div class="card" style="padding:12px 16px; margin-top:12px; background:var(--surface); border-left:4px solid ${r.failed ? 'var(--danger)' : 'var(--success)'};">
      <strong>${r.live ? '📤 Envío real' : '🧪 Simulación'} · ${escHtmlUI(S.kinds[r.kind])}</strong><br>
      Planificados ${r.planned} · Enviables ${r.sendable} · ${r.live ? `Enviados <strong>${r.sent}</strong> · Fallidos ${r.failed}` : `Simulados <strong>${r.dryRun}</strong> (no se envió nada)`}${r.deferred ? ` · Pendientes por límite: ${r.deferred}` : ''}
      ${r.errors && r.errors.length ? `<div style="color:var(--danger); font-size:0.8rem;">${r.errors.map(escHtmlUI).join('<br>')}</div>` : ''}</div>` : '';
  const logRows = (st.log || []).slice(0, 12).map(l => `
    <tr><td style="white-space:nowrap; font-size:0.75rem;">${escHtmlUI((l.ts || '').replace('T', ' '))}</td><td>${escHtmlUI(l.name)}</td><td style="font-size:0.75rem;">${escHtmlUI(S.kinds[l.kind] || l.kind)}</td>
    <td><span class="badge ${l.status === 'sent' ? 'badge-success' : (l.status === 'failed' ? 'badge-danger' : 'badge-info')}">${l.status === 'sent' ? 'Enviado' : (l.status === 'failed' ? 'Falló' : 'Simulado')}</span></td></tr>`).join('');
  const sch = cfg.schedule;
  const allKinds = Object.keys(S.kinds).map(k => `<label style="margin-right:10px; font-size:0.8rem;"><input type="checkbox" class="sch-kind" value="${k}" ${sch.kinds.includes(k) ? 'checked' : ''}> ${escHtmlUI(S.kinds[k])}</label>`).join('');
  const inp = (id, val, w) => `<input id="${id}" class="form-control form-control-sm" value="${escHtmlUI(val)}" style="${w ? 'width:' + w + ';' : 'width:100%;'}">`;

  return `
  <div class="card" style="padding:20px; margin-bottom:24px;">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
      <h3 style="margin:0;">📬 Automatización de correos</h3>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${pill(S.smtpConfigured, 'SMTP listo', 'SMTP sin configurar')}
        ${S.liveSendEnabled ? '<span class="badge badge-danger">🔴 Envío real habilitado</span>' : '<span class="badge badge-info">🔒 Modo simulación</span>'}
        ${pill(S.contacts.withEmail > 0, S.contacts.withEmail + ' correos cargados', 'Faltan correos de contacto')}
        <span class="badge badge-info">Hoy enviados: ${S.sentToday}</span>
      </div>
    </div>
    ${st.error ? `<div style="color:var(--danger); font-size:0.85rem; margin-bottom:10px;">⚠️ ${escHtmlUI(st.error)}</div>` : ''}
    ${S.configError ? `<div style="color:var(--danger); font-size:0.85rem; margin-bottom:10px;">⚠️ ${escHtmlUI(S.configError)}</div>` : ''}

    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
      <select class="form-control" style="max-width:300px;" onchange="emailAutoSetKind(this.value)">${kindsOptions}</select>
      <button class="btn btn-secondary btn-sm" ${st.busy ? 'disabled' : ''} onclick="emailAutoSend(false)">🧪 Simular envío</button>
      <button class="btn btn-primary btn-sm" ${st.busy || !S.liveSendEnabled || !S.smtpConfigured || !sm || sm.sendable === 0 ? 'disabled' : ''} onclick="emailAutoSend(true)" title="${S.liveSendEnabled ? '' : 'Activa el envío real en Configuración'}">📤 Enviar ahora (${sm ? Math.min(sm.sendable, cfg.limits.maxPerRun) : 0})</button>
      <button class="btn btn-ghost btn-sm" onclick="emailAutoDownloadTemplate()">⬇️ Plantilla de contactos</button>
      <label class="btn btn-ghost btn-sm" style="cursor:pointer; margin:0;">⬆️ Subir contactos (.csv)<input type="file" accept=".csv,text/csv" style="display:none;" onchange="emailAutoUploadContacts(this)"></label>
    </div>
    ${sm ? `<div style="font-size:0.85rem; color:var(--text-secondary);">Segmento: <strong>${sm.total}</strong> afiliados · Con correo y listos: <strong>${sm.sendable}</strong>${skippedTxt ? ` · Omitidos: ${skippedTxt}` : ''}</div>` : ''}
    ${S.contacts.withEmail === 0 ? `<div style="margin-top:10px; padding:10px 14px; background:var(--surface); border-radius:8px; font-size:0.82rem;">ℹ️ Los reportes de 4Life <strong>no incluyen correos</strong>. Descarga la plantilla (ya viene con los IDs del segmento), completa la columna <code>email</code> y súbela. Se guarda solo en tu equipo.</div>` : ''}
    ${resultHtml}

    ${plan && plan.items.length ? `<div class="table-scroll" style="margin-top:14px;"><table class="data-table"><thead><tr><th>Destinatario</th><th>Prob. 3m</th><th>Estado</th><th></th></tr></thead><tbody>${planRows}</tbody></table></div>` : ''}

    ${st.preview ? `<div style="margin-top:14px; border:1px solid var(--border); border-radius:10px; padding:10px; background:#f1f5f9;">
      <div style="font-size:0.8rem; margin-bottom:6px;"><strong>Asunto:</strong> ${escHtmlUI(st.preview.subject)} <button class="btn btn-xs btn-ghost" onclick="AppState.emailAuto.preview=null; rerenderEmailAutomation();">cerrar</button></div>
      <iframe style="width:100%; height:480px; border:none; border-radius:8px; background:#fff;" sandbox="" srcdoc="${escHtmlUI(st.preview.html)}"></iframe></div>` : ''}

    <details style="margin-top:16px;">
      <summary style="cursor:pointer; font-weight:700;">⚙️ Configuración (SMTP, límites, programación)</summary>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:12px; margin-top:12px;">
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Servidor SMTP</label>${inp('cfgHost', cfg.smtp.host)}</div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Puerto</label>${inp('cfgPort', cfg.smtp.port)}</div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Seguridad</label><select id="cfgSec" class="form-control form-control-sm" style="width:100%;">${['starttls', 'ssl', 'none'].map(o => `<option ${cfg.smtp.security === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Usuario SMTP</label>${inp('cfgUser', cfg.smtp.username)}</div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Nombre remitente</label>${inp('cfgFromName', cfg.from.name)}</div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Correo remitente</label>${inp('cfgFromEmail', cfg.from.email)}</div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Responder a</label>${inp('cfgReply', cfg.replyTo)}</div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Prob. mínima "Avance" (%)</label>${inp('cfgMinProb', cfg.segments.avance.minProbability3m)}</div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Máx. por ejecución</label>${inp('cfgMaxRun', cfg.limits.maxPerRun)}</div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">Máx. por día</label>${inp('cfgMaxDay', cfg.limits.maxPerDay)}</div>
        <div><label style="display:block; font-size:0.72rem; font-weight:600; color:var(--text-secondary); margin:0 0 4px 4px;">No repetir a la misma persona (días)</label>${inp('cfgCooldown', cfg.limits.cooldownDays)}</div>
      </div>
      <p style="font-size:0.78rem; color:var(--text-muted); margin:12px 0;">🔐 La contraseña <strong>no se guarda en la app</strong>. Defínela una sola vez en PowerShell (para Gmail usa una "contraseña de aplicación") y reinicia el servidor:<br><code>setx ${escHtmlUI(S.passwordEnv)} "tu-contraseña-de-aplicación"</code></p>
      <label style="display:block; margin:6px 0;"><input type="checkbox" id="cfgLive" ${cfg.liveSendEnabled ? 'checked' : ''}> <strong>Habilitar envío real</strong> (si está apagado, todo es simulación)</label>
      <label style="display:block; margin:6px 0;"><input type="checkbox" id="cfgShowProb" ${cfg.showProbabilityToAffiliate ? 'checked' : ''}> Mostrar el % de probabilidad al afiliado (por defecto solo ve requisitos y tiempo)</label>
      <div style="margin-top:10px; padding-top:10px; border-top:1px solid var(--border);">
        <label style="display:block; margin:6px 0;"><input type="checkbox" id="cfgSchEnabled" ${sch.enabled ? 'checked' : ''}> <strong>Programación automática</strong> (mientras server.py esté corriendo; o usa run_scheduled.py con el Programador de tareas)</label>
        <div style="display:flex; gap:12px; flex-wrap:wrap; align-items:center; font-size:0.8rem;">Hora ${inp('cfgSchTime', sch.time, '90px')} Días del mes ${inp('cfgSchDays', sch.daysOfMonth.join(','), '140px')}</div>
        <div style="margin-top:8px;">${allKinds}</div>
      </div>
      <div style="display:flex; gap:8px; margin-top:12px;">
        <button class="btn btn-primary btn-sm" onclick="emailAutoSaveConfig()">💾 Guardar configuración</button>
        <button class="btn btn-secondary btn-sm" onclick="emailAutoTestSmtp()">🔌 Probar conexión SMTP</button>
      </div>
    </details>

    ${logRows ? `<details style="margin-top:12px;"><summary style="cursor:pointer; font-weight:700;">🧾 Bitácora reciente</summary>
      <div class="table-scroll" style="margin-top:8px;"><table class="data-table"><thead><tr><th>Fecha</th><th>Destinatario</th><th>Campaña</th><th>Estado</th></tr></thead><tbody>${logRows}</tbody></table></div></details>` : ''}
  </div>`;
}

function setEmailViewMode(affiliateId, mode) {
  AppState.emailViews[affiliateId] = mode;
  navigateTo('email-generator');
}

function copyEmailHtmlAction(affiliateId) {
  const aff = store.affiliates.find(a => String(a.id) === String(affiliateId));
  if (!aff) return;
  const html = buildEmailHTML(aff);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(html).then(() => {
      showToast('Código HTML copiado al portapapeles listo para CMS ✓', 'success');
    }).catch(() => {
      _fallbackCopy(html, 'Código HTML copiado al portapapeles listo para CMS ✓');
    });
  } else {
    _fallbackCopy(html, 'Código HTML copiado al portapapeles listo para CMS ✓');
  }
}

function copyEmailTextAction(affiliateId) {
  const aff = store.affiliates.find(a => String(a.id) === String(affiliateId));
  if (!aff) return;
  const text = buildEmailText(aff);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast('Texto plano copiado al portapapeles ✓', 'success');
    }).catch(() => {
      _fallbackCopy(text, 'Texto plano copiado al portapapeles ✓');
    });
  } else {
    _fallbackCopy(text, 'Texto plano copiado al portapapeles ✓');
  }
}

function _fallbackCopy(str, successMsg) {
  const el = document.createElement('textarea');
  el.value = str;
  el.setAttribute('readonly', '');
  el.style.position = 'absolute';
  el.style.left = '-9999px';
  document.body.appendChild(el);
  el.select();
  document.execCommand('copy');
  document.body.removeChild(el);
  showToast(successMsg, 'success');
}

function openMailClient(affiliateId) {
  const aff = store.affiliates.find(a => String(a.id) === String(affiliateId));
  if (!aff) return;
  const targetRank = aff.advancementEval?.targetRank || 'Próximo Rango';
  const progress = aff.advancementEval?.progress || aff.predictionScore || 0;
  const subject = encodeURIComponent(`Estrategia de Cierre de Mes 4Life - Avance a ${targetRank}`);
  const body = encodeURIComponent(buildEmailText(aff));
  window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
}

function downloadEmailSingle(affiliateId) {
  const aff = store.affiliates.find(a => String(a.id) === String(affiliateId));
  if (!aff) return;
  const html = buildEmailHTML(aff);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `email_avance_${aff.id}.html`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Plantilla HTML de ${aff.name} descargada ✓`, 'success');
}

function downloadAllHtmlZip() {
  const targets = store.affiliates.filter(a =>
    a.isPotentialAdvancement && (a.predictionScore || 0) >= 70
  );
  if (!targets.length) {
    showToast('No hay afiliados para exportar', 'warning');
    return;
  }

  // Generar un documento HTML maestro con separadores o archivos
  let combined = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Plantillas HTML de Avance 4Life</title><style>body{background:#f1f5f9;font-family:sans-serif;padding:20px;}.email-sep{margin:40px 0;border-top:3px dashed #cbd5e1;padding-top:20px;text-align:center;font-weight:bold;color:#475569;}</style></head><body>`;
  targets.forEach((a, i) => {
    combined += `<div class="email-sep">PLANTILLA ${i + 1} DE ${targets.length}: ${a.name} (${a.id}) - AVANCE A ${a.advancementEval?.targetRank || ''}</div>`;
    combined += buildEmailHTML(a);
  });
  combined += `</body></html>`;

  const blob = new Blob([combined], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `4life_plantillas_html_todos.html`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`${targets.length} plantillas HTML exportadas en archivo maestro ✓`, 'success');
}

function downloadAllEmails() {
  const affiliates = store.affiliates.filter(a =>
    a.isPotentialAdvancement && (a.predictionScore || 0) >= 70
  ).sort((a, b) => (b.predictionScore || 0) - (a.predictionScore || 0));

  if (!affiliates.length) {
    showToast('No hay afiliados con potencial ≥ 70% para exportar.', 'warning');
    return;
  }

  const fmtNum = n => typeof n === 'number' ? n.toLocaleString('es-CO', {maximumFractionDigits: 0}) : '0';
  const now = bogNow();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthsEs = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const month = monthsEs[now.getMonth()];

  let content = `4LIFE INTELLIGENCE HUB — EMAILS PERSONALIZADOS\nMes: ${month.toUpperCase()} ${now.getFullYear()}\nTotal: ${affiliates.length} afiliados\nGenerado: ${now.toLocaleString('es-CO')}\n\n`;
  content += '='.repeat(60) + '\n\n';

  affiliates.forEach((a, i) => {
    const ae = a.advancementEval || {};
    const name = a.name || 'Afiliado';
    const firstName = name.split(' ')[0];
    const currentRank = ae.currentRank || '';
    const targetRank = ae.targetRank || '';
    const progress = ae.progress || a.predictionScore || 0;
    const missing = ae.missingRequirements || [];
    const enroller = a.enrollerName || a.leaderName || '';
    const enrollerId = a.enrollerId || a.leaderId || '';

    let missingLines = '';
    if (missing.length) {
      missingLines = '\nRequisitos pendientes:\n';
      missing.forEach(req => { missingLines += `   • ${req}\n`; });
    } else {
      missingLines = '\n✅ ¡Cumple todos los requisitos!\n';
    }

    content += `[${i + 1}] PARA: ${name} (${a.id})\n`;
    content += `     Rango: ${currentRank} → ${targetRank} | Progreso: ${progress}%\n`;
    content += `     Matriculador: ${enroller ? `${enroller} (ID: ${enrollerId})` : '—'}\n\n`;
    content += `Hola ${firstName},\n\n`;
    content += `Estás a un paso de avanzar al rango ${targetRank} (progreso: ${progress}%).\n`;
    content += `VP este mes: ${fmtNum(a.vp || 0)} LP | LP 3 Niveles: ${fmtNum(a.lp3 || 0)} LP\n`;
    content += missingLines;
    content += `\nTienes hasta el ${lastDay} de ${month} para cerrar fuerte. ¡Mucho éxito! 🚀\n`;
    if (enroller) content += `\nTu matriculador: ${enroller}\n`;
    content += '\n' + '-'.repeat(60) + '\n\n';
  });

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `4life_emails_${now.getFullYear()}_${String(now.getMonth()+1).padStart(2,'0')}.txt`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`${affiliates.length} emails exportados como .txt ✓`, 'success');
}
