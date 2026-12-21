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
        progress: ev ? Math.round(ev.overallProgress) : 0
      };
    }).filter(Boolean);
  };

  const CX = { 1: '#16a34a', 2: '#65a30d', 3: '#d97706', 4: '#ea580c', 5: '#dc2626' };
  const pc = v => (v == null ? '–' : Math.round(v) + '%');
  const pcol = v => (v >= 60 ? '#16a34a' : v >= 30 ? '#d97706' : '#dc2626');

  window.renderRankLadder = function (aff, selectedRankId) {
    const steps = window.ladderSteps(aff);
    if (steps.length < 2) return '';
    const es = AppState.currentLang === 'es';
    const { rank } = levels(aff);
    const cards = steps.map((s, i) => {
      const sel = s.rankId === selectedRankId;
      const p3 = s.p['3'];
      const cxc = CX[s.complexity] || '#64748b';
      return `<button type="button" class="lad-step${sel ? ' sel' : ''}" onclick="setDetailTargetRank('${aff.id}','${s.rankId}')" aria-pressed="${sel}">
        <div class="lad-head"><span class="lad-pos">${s.ahead >= 2 ? '+' + s.ahead : (es ? 'Siguiente' : 'Next')}</span>
          <span class="lad-name">${s.rank.icon} ${getRankName(s.rankId)}</span></div>
        <div class="lad-prob" style="color:${pcol(p3)}">${pc(p3)}<small> ${es ? 'en 3 meses' : 'in 3 months'}</small></div>
        <div class="lad-bar"><i style="width:${Math.min(100, Math.max(0, s.progress))}%"></i></div>
        <div class="lad-meta">${es ? 'Requisitos' : 'Requirements'}: <b>${s.met}/${s.total}</b> · ${s.progress}%</div>
        <div class="lad-meta">1m <b>${pc(s.p['1'])}</b> · 3m <b>${pc(s.p['3'])}</b> · 6m <b>${pc(s.p['6'])}</b></div>
        <div class="lad-meta">⏱️ ${s.etaLabel || '–'}</div>
        <div class="lad-meta"><span style="color:${cxc}; font-weight:700;">● ${s.complexityLabel || ''}</span></div>
        ${s.bottleneck && s.bottleneck.label ? `<div class="lad-meta lad-bn">🔒 ${s.bottleneck.label}</div>` : ''}
      </button>${i < steps.length - 1 ? '<span class="lad-arrow" aria-hidden="true">›</span>' : ''}`;
    }).join('');
    return `<div class="lad-box">
      <div class="lad-title">🚀 ${es ? 'Camino de rangos' : 'Rank path'} <span class="lad-from">${rank.icon} ${getRankName(rank.id)} →</span></div>
      <div class="lad-help">${es
        ? 'Cada rango exige cumplir también los anteriores, por eso la probabilidad baja a medida que se sube. Toca un rango para ver sus requisitos abajo.'
        : 'Each rank also requires the previous ones, so the probability drops as you go up. Tap a rank to see its requirements below.'}</div>
      <div class="lad-row">${cards}</div>
    </div>`;
  };
})();
