// Camino de rangos: probabilidad, tiempo y requisitos por cada uno de los próximos rangos de un afiliado.
// Lo usan la vista de detalle y los reportes PDF.
(function () {
  function levels(aff) {
    const rank = RANKS.find(r => r.id === aff.rankId) || RANKS[0];
    const high = RANKS.find(r => r.id === aff.highestRank) || rank;
    const baseLevel = high.level > 0 ? high.level : Math.max(rank.level, high.level);
    const qual = RANKS.find(r => r.id === (aff.qualifyingRankId || aff.rankId)) || rank;
    return { rank, baseLevel, qualLevel: qual.level };
  }

  // Mismo criterio que el backend: promedio penalizado por el requisito más débil
  function pctOf(factors) {
    if (!factors.length) return 0;
    const ps = factors.map(f => Math.min(Math.max(f.progress || 0, 0), 1));
    const mean = ps.reduce((a, b) => a + b, 0) / ps.length;
    return Math.round(mean * (0.5 + 0.5 * Math.min(...ps)) * 100);
  }

  // Pasos del camino: [{rankId, rank, ahead, p:{1,3,6}, etaLabel, complexity, complexityLabel, bottleneck, factors, met, total, progress}]
  window.ladderSteps = function (aff, allowSingle) {
    if (!aff || !aff.inTargetReport) return [];
    const { baseLevel, qualLevel } = levels(aff);
    const fc = aff.forecast && aff.forecast.eligible ? aff.forecast : null;
    const mts = aff.multiRankTargets || [];
    let raw = (fc && fc.ladder) || [];
    if (raw.length < 2 && mts.length >= 2) {
      raw = mts.map(m => ({ rankId: m.rankId, probability: m.probability || {}, etaLabel: m.etaLabel,
        complexity: m.complexity, complexityLabel: m.complexityLabel, bottleneck: m.bottleneck }));
    }
    if (raw.length < 2 && allowSingle && fc && aff.targetRankId) {
      raw = [{ rankId: aff.targetRankId, probability: fc.probability || {}, etaLabel: fc.etaLabel,
        complexity: fc.complexity, complexityLabel: fc.complexityLabel, bottleneck: fc.bottleneck }];
    }
    if (raw.length < (allowSingle ? 1 : 2)) return [];
    return raw.map(s => {
      const rank = RANKS.find(r => r.id === s.rankId);
      if (!rank) return null;
      let ev = null;
      try { ev = store._evalFactorsForRank(aff, rank, baseLevel, qualLevel); } catch (e) { ev = null; }
      const factors = ev ? ev.factors : [];
      return {
        rankId: s.rankId, rank, ahead: Math.max(1, rank.level - baseLevel),
        p: s.probability || {}, etaLabel: s.etaLabel || '', complexity: s.complexity,
        complexityLabel: s.complexityLabel || '', bottleneck: s.bottleneck || null,
        factors, met: factors.filter(f => f.met).length, total: factors.length,
        progress: pctOf(factors)
      };
    }).filter(Boolean);
  };

  const CX = { 1: '#16a34a', 2: '#65a30d', 3: '#d97706', 4: '#ea580c', 5: '#dc2626' };
  const pc = v => (v == null ? '–' : v < 1 ? '&lt;1%' : Math.round(v) + '%');
  const pcol = v => (v >= 60 ? '#16a34a' : v >= 30 ? '#d97706' : '#dc2626');
  const fmt = n => Math.round(Number(n) || 0).toLocaleString('es-CO');

  window.ladToggle = function (el, key) {
    AppState.ladOpen = AppState.ladOpen || {};
    AppState.ladOpen[key] = !AppState.ladOpen[key];
    el.classList.toggle('open', !!AppState.ladOpen[key]);
  };

  window.renderRankLadder = function (aff, selectedRankId) {
    const steps = window.ladderSteps(aff);
    if (steps.length < 2) return '';
    const es = AppState.currentLang === 'es';
    const { rank } = levels(aff);
    const cards = steps.map(s => {
      const sel = s.rankId === selectedRankId;
      const done = s.total > 0 && s.met === s.total;
      const p3 = s.p['3'];
      const cxc = CX[s.complexity] || '#64748b';
      const barCol = done ? '#16a34a' : s.progress >= 70 ? '#d97706' : '#6366f1';
      const reqs = s.factors.map(f => {
        const pct = Math.round(Math.min(f.progress || 0, 1) * 100);
        const gap = Math.max(0, (f.required || 0) - (f.current || 0));
        const label = t(f.name) + (f.key === 'legs' && f.legRank ? ` (${getRankName(f.legRank)})` : '');
        return `<li class="lad-req ${f.met ? 'met' : 'pend'}">
          <div class="lad-rq-top"><span>${f.met ? '✅' : '⬜'} ${label}</span><b>${fmt(f.current)} / ${fmt(f.required)}</b></div>
          <div class="lad-rbar"><i style="width:${pct}%"></i></div>
          <div class="lad-rq-note">${f.met ? (es ? 'Cumplido' : 'Met') : `${pct}% · ${es ? 'te faltan' : 'missing'} <b>${fmt(gap)}</b>`}</div></li>`;
      }).join('');
      const open = !!(AppState.ladOpen && AppState.ladOpen[aff.id + ':' + s.rankId]);
      return `<div class="lad-step${sel ? ' sel' : ''}${done ? ' done' : ''}${open ? ' open' : ''}">
        <div class="lad-sum" onclick="ladToggle(this.parentElement,'${aff.id}:${s.rankId}')" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();ladToggle(this.parentElement,'${aff.id}:${s.rankId}')}">
          <div class="lad-head"><span class="lad-pos">${s.ahead >= 2 ? '+' + s.ahead : '+1'}</span>
            <span class="lad-name">${s.rank.icon} ${getRankName(s.rankId)}</span><span class="lad-chev">▾</span></div>
          <div class="lad-line"><b>${s.progress}%</b><span>${done ? '✅ ' + (es ? 'todo' : 'all met') : s.met + '/' + s.total + ' ✅'}</span><span class="lad-p3" style="color:${pcol(p3)}">${es ? 'Prob.' : 'Prob.'} ${pc(p3)}</span></div>
          <div class="lad-bar"><i style="width:${Math.min(100, Math.max(0, s.progress))}%; background:${barCol}"></i></div>
        </div>
        <div class="lad-detail">
        <div class="lad-big"><span>${es ? 'Llevas' : 'Done'} <b>${s.progress}%</b></span><span>${es ? 'Te falta' : 'Left'} <b>${Math.max(0, 100 - s.progress)}%</b></span></div>
        <ul class="lad-reqs">${reqs}</ul>
        <div class="lad-sep"></div>
        <div class="lad-sub">${es ? 'Probabilidad de lograrlo' : 'Probability'}</div>
        <div class="lad-probs">
          <div><b style="color:${pcol(s.p['1'])}">${pc(s.p['1'])}</b><small>${es ? '1 mes' : '1 month'}</small></div>
          <div><b style="color:${pcol(p3)}">${pc(p3)}</b><small>${es ? '3 meses' : '3 months'}</small></div>
          <div><b style="color:${pcol(s.p['6'])}">${pc(s.p['6'])}</b><small>${es ? '6 meses' : '6 months'}</small></div></div>
        <div class="lad-meta">⏱️ ${s.etaLabel || '–'} · <span style="color:${cxc}; font-weight:700;">● ${es ? 'Dificultad' : 'Difficulty'}: ${s.complexityLabel || '–'}</span></div>
        ${s.bottleneck && s.bottleneck.label ? `<div class="lad-meta lad-bn">🔒 ${es ? 'Lo que más pesa' : 'Main blocker'}: <b>${s.bottleneck.label}</b></div>` : ''}
        <button type="button" class="btn btn-xs ${sel ? 'btn-primary' : 'btn-secondary'}" style="margin-top:8px;width:100%" onclick="setDetailTargetRank('${aff.id}','${s.rankId}')">${sel ? (es ? '✔ Mostrando en requisitos' : '✔ Shown below') : (es ? 'Ver en requisitos ↓' : 'Show in requirements ↓')}</button>
        </div>
      </div>`;
    }).join('');
    return `<div class="lad-box">
      <div class="lad-title">🚀 ${es ? 'Camino de rangos' : 'Rank path'} <span class="lad-from">${es ? 'desde' : 'from'} ${rank.icon} ${getRankName(rank.id)}</span></div>
      <div class="lad-help">${es
        ? '✅ verde = requisito cumplido · "Llevas" = avance en requisitos de ese rango · La probabilidad baja en cada rango porque exige cumplir también los anteriores.'
        : '✅ green = met · "Done" = progress on that rank’s requirements · Probability drops at each rank since it also requires the previous ones.'} ${es ? 'Toca un rango para ver el detalle.' : 'Tap a rank for details.'}</div>
      <div class="lad-row">${cards}</div>
    </div>`;
  };
})();
