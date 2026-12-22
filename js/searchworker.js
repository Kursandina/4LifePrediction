// searchworker.js — Índice y filtrado en segundo plano sobre 57k+ afiliados sin congelar la UI.
'use strict';

if (typeof self !== 'undefined' && typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let _version = 0;
  let _rows = [];

  self.onmessage = function (ev) {
    const msg = ev && ev.data;
    if (!msg) return;

    if (msg.type === 'index') {
      _version = msg.version || 0;
      _rows = Array.isArray(msg.rows) ? msg.rows : [];
      self.postMessage({ type: 'indexed', version: _version, count: _rows.length });
      return;
    }

    if (msg.type === 'filter') {
      const q = (msg.q || '').trim().toLowerCase();
      const rank = msg.rank || 'all';
      const status = msg.status || 'all';
      const leader = msg.leader || 'all';
      const indices = [];
      for (let i = 0; i < _rows.length; i++) {
        const r = _rows[i];
        if (rank !== 'all' && r.r !== rank) continue;
        if (status !== 'all' && r.s !== status) continue;
        if (leader !== 'all' && r.l !== leader) continue;
        if (q && !r.q.includes(q)) continue;
        indices.push(r.i);
      }
      self.postMessage({ type: 'result', seq: msg.seq, version: _version, indices });
    }
  };
}
