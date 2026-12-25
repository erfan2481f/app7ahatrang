import { Position } from './chess.js';
import { findBest, clearTT } from './ai.js';
let lastV = '';
self.onmessage = (e) => {
  const { id, st, level, timeMs, depth, noRand } = e.data;
  const key = JSON.stringify(st.v); if (key !== lastV) { clearTT(); lastV = key; }
  let move = 0, score = 0, d = 0;
  try {
    const pos = Position.fromFen(st.fen0, st.v); pos.checks = [...(st.checks0 || [0, 0])];
    for (const m of st.moves) pos.make(m);
    const r = findBest(pos, { level, timeMs, depth, noRand });
    if (r) { move = r.move; score = r.score; d = r.depth; }
  } catch (err) { console.error('ai-worker', err); }
  self.postMessage({ id, move, score, depth: d });
};
