// Generates verified "mate in N" puzzles with the engine itself (unique solution). Usage: node gen-puzzles.mjs <n> <count> <seconds> <out.json>
import { Position } from '../src/engine/chess.js';
import { mateMoves } from '../src/engine/ai.js';
import fs from 'fs';
const [n, count, secs, out] = [+process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]];
let seed = 12345 + n * 7919 + (+process.argv[6] || 0);
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const ri = k => Math.floor(rnd() * k);
const pickOf = a => a[ri(a.length)];
const WSETS = [['Q', 'R'], ['Q', 'B'], ['Q', 'N'], ['R', 'R'], ['R', 'B'], ['R', 'N'], ['Q'], ['R', 'R', 'B'], ['Q', 'R', 'N'], ['Q', 'B', 'N'], ['R', 'B', 'N'], ['Q', 'Q'], ['R', 'B', 'B'], ['Q', 'N', 'N']];
const BSETS = [[], [], ['p'], ['p', 'p'], ['p', 'p', 'p'], ['n'], ['b'], ['r'], ['p', 'n'], ['p', 'b'], ['p', 'p', 'b']];
function gen() {
  const b = Array(64).fill(null), used = new Set();
  const place = (ch, filt) => { for (let t = 0; t < 60; t++) { const s = ri(64); if (used.has(s) || (filt && !filt(s))) continue; used.add(s); b[s] = ch; return s; } return -1; };
  const edge = s => Math.min(s & 7, s >> 3, 7 - (s & 7), 7 - (s >> 3)) <= 1;
  const bk = place('k', rnd() < 0.85 ? edge : null); if (bk < 0) return null;
  const wk = place('K', s => Math.max(Math.abs((s & 7) - (bk & 7)), Math.abs((s >> 3) - (bk >> 3))) >= 2); if (wk < 0) return null;
  const pawnOk = s => (s >> 3) >= 1 && (s >> 3) <= 6;
  for (const ch of pickOf(WSETS)) if (place(ch) < 0) return null;
  for (let i = ri(3); i > 0; i--) place('P', pawnOk);
  for (const ch of pickOf(BSETS)) if (place(ch, ch === 'p' ? pawnOk : null) < 0) return null;
  let fen = '';
  for (let r = 7; r >= 0; r--) { let e = 0; for (let f = 0; f < 8; f++) { const c = b[r * 8 + f]; if (!c) e++; else { if (e) { fen += e; e = 0; } fen += c; } } if (e) fen += e; if (r) fen += '/'; }
  return fen + ' w - - 0 1';
}
const res = [], seen = new Set(), t0 = Date.now(); let tried = 0;
while (res.length < count && Date.now() - t0 < secs * 1000) {
  const fen = gen(); if (!fen || seen.has(fen)) continue; seen.add(fen); tried++;
  const pos = Position.fromFen(fen);
  if (pos.inCheck(1) || pos.inCheck(0)) continue;
  const pieces = pos.pieces().length; if (pieces > (n === 3 ? 8 : 10)) continue;
  const king = pos.kingSq[1], kx = king & 7, ky = king >> 3;
  let esc = 0; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const x = kx + dx, y = ky + dy; if ((dx || dy) && x >= 0 && x < 8 && y >= 0 && y < 8) esc++; }
  const legal = pos.legalMoves(); if (legal.length < 12) continue;
  if (n === 1) { const mm = mateMoves(pos, 1); if (mm.length !== 1) continue; res.push({ f: fen, n: 1, k: pos.uci(mm[0]), c: legal.length }); }
  else {
    if (mateMoves(pos, n - 1).length) continue;
    const mm = mateMoves(pos, n); if (mm.length !== 1) continue;
    res.push({ f: fen, n, k: pos.uci(mm[0]), c: legal.length });
  }
}
fs.writeFileSync(out, JSON.stringify(res));
console.log(`n=${n}: ${res.length} puzzles from ${tried} candidates in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
