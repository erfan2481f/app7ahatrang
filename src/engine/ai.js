// Alpha-beta AI (PVS + TT + killers + history + quiescence) + exact mate search for puzzles.
import { F_CAP } from './chess.js';
const MATE = 30000, INF = 32000, MAXPLY = 64;
const VAL = [0, 100, 320, 330, 500, 900, 0];
const OV = [0, 100, 320, 330, 500, 900, 20000];
const PH = [0, 0, 1, 1, 2, 4, 0];
const PMG = [], PEG = [];
for (let t = 0; t < 7; t++) { PMG[t] = new Int16Array(64); PEG[t] = new Int16Array(64); }
for (let s = 0; s < 64; s++) {
  const f = s & 7, r = s >> 3, c = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5));
  if (r >= 1 && r <= 6) {
    PMG[1][s] = (r - 1) * 4 + ((f === 3 || f === 4) ? (r <= 4 ? 12 : 5) : 0) + ((f === 2 || f === 5) ? 4 : 0) - ((f === 0 || f === 7) ? 5 : 0);
    PEG[1][s] = (r - 1) * 10;
  }
  PMG[2][s] = Math.round(c * 13 - 22); PEG[2][s] = Math.round(c * 9 - 18);
  PMG[3][s] = Math.round(c * 7 - 9); PEG[3][s] = Math.round(c * 5 - 8);
  PMG[4][s] = (r === 6 ? 16 : 0) + ((f === 3 || f === 4) ? 6 : 0) + (r === 0 ? 3 : 0); PEG[4][s] = (r === 6 ? 10 : 0);
  PMG[5][s] = Math.round(c * 4 - 5); PEG[5][s] = Math.round(c * 6 - 8);
  PMG[6][s] = (r === 0 ? 18 : -r * 14) + ((f <= 2 || f >= 6) ? 14 : -10); PEG[6][s] = Math.round(c * 16 - 20);
}
const PASSED = [0, 5, 10, 20, 35, 60, 90, 0];

export function evaluate(pos) {
  const b = pos.board; let mg0 = 0, mg1 = 0, eg0 = 0, eg1 = 0, ph = 0, extra = 0;
  const pf = [new Int8Array(8), new Int8Array(8)], pawns = [[], []], bish = [0, 0], rooks = [[], []];
  for (let s = 0; s < 64; s++) {
    const p = b[s]; if (!p) continue;
    const t = p & 7, c = p >> 3, idx = c ? s ^ 56 : s, mg = VAL[t] + PMG[t][idx], eg = VAL[t] + PEG[t][idx];
    if (c) { mg1 += mg; eg1 += eg; } else { mg0 += mg; eg0 += eg; }
    ph += PH[t];
    if (t === 1) { pf[c][s & 7]++; pawns[c].push(s); } else if (t === 3) bish[c]++; else if (t === 4) rooks[c].push(s);
  }
  let smg = 0, seg = 0;
  for (let c = 0; c < 2; c++) {
    const sg = c ? -1 : 1, P = pf[c];
    for (let f = 0; f < 8; f++) {
      const n = P[f]; if (!n) continue;
      if (n > 1) { smg -= sg * (n - 1) * 12; seg -= sg * (n - 1) * 16; }
      if (!(f > 0 && P[f - 1]) && !(f < 7 && P[f + 1])) { smg -= sg * 10 * n; seg -= sg * 14 * n; }
    }
    for (const s of pawns[c]) {
      const f = s & 7, r = s >> 3; let passed = true;
      for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1) && passed; ff++)
        for (let rr = r + (c ? -1 : 1); rr >= 0 && rr < 8; rr += c ? -1 : 1) if (b[rr * 8 + ff] === (1 | ((c ^ 1) << 3))) { passed = false; break; }
      if (passed) { const adv = c ? 7 - r : r; smg += sg * PASSED[adv] * 0.6; seg += sg * PASSED[adv] * 1.6; }
    }
    if (bish[c] >= 2) { smg += sg * 30; seg += sg * 40; }
    for (const s of rooks[c]) { const f = s & 7; if (!P[f]) { smg += sg * (12 + (pf[c ^ 1][f] ? 0 : 10)); } }
    const k = pos.kingSq[c];
    if (k >= 0) {
      const kr = k >> 3, kf = k & 7;
      if (c ? kr >= 6 : kr <= 1) {
        let sh = 0;
        for (let ff = Math.max(0, kf - 1); ff <= Math.min(7, kf + 1); ff++) for (let d = 1; d <= 2; d++) { const rr = c ? kr - d : kr + d; if (rr >= 0 && rr < 8 && b[rr * 8 + ff] === (1 | (c << 3))) sh++; }
        smg += sg * sh * 7;
      }
    }
  }
  ph = Math.min(24, ph);
  const mg = mg0 - mg1 + smg, eg = eg0 - eg1 + seg;
  const sc = ((mg * ph + eg * (24 - ph)) / 24 + extra) | 0;
  return (pos.turn ? -sc : sc) + 6;
}

const TT_SIZE = 1 << 19, TT_MASK = TT_SIZE - 1;
const ttK1 = new Int32Array(TT_SIZE), ttK2 = new Int32Array(TT_SIZE), ttS = new Int16Array(TT_SIZE), ttD = new Int8Array(TT_SIZE), ttF = new Int8Array(TT_SIZE), ttM = new Int32Array(TT_SIZE);
export function clearTT() { ttF.fill(0); }
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function newCtx(deadline) { return { nodes: 0, stop: false, deadline, killers: new Int32Array(MAXPLY * 2), hist: new Int32Array(2 * 4096) }; }
function scoreMoves(pos, moves, ttMove, ply, ctx) {
  const sc = new Array(moves.length), b = pos.board;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i], fl = m >> 15;
    if (m === ttMove) sc[i] = 1e7;
    else if (fl & F_CAP) sc[i] = 1e6 + OV[(fl & 2) ? 1 : (b[(m >> 6) & 63] & 7)] * 10 - (b[m & 63] & 7);
    else if ((m >> 12) & 7) sc[i] = 9e5 + ((m >> 12) & 7);
    else if (ctx && m === ctx.killers[ply * 2]) sc[i] = 8e5;
    else if (ctx && m === ctx.killers[ply * 2 + 1]) sc[i] = 7e5;
    else sc[i] = ctx ? ctx.hist[(pos.turn << 12) | (m & 4095)] : 0;
  }
  return sc;
}
function pick(moves, sc, i) {
  let bi = i, bs = sc[i];
  for (let j = i + 1; j < moves.length; j++) if (sc[j] > bs) { bs = sc[j]; bi = j; }
  if (bi !== i) { const tm = moves[i]; moves[i] = moves[bi]; moves[bi] = tm; const ts = sc[i]; sc[i] = sc[bi]; sc[bi] = ts; }
}
function terminal(pos, ply) {
  const us = pos.turn;
  if (pos.kingSq[us] < 0) return -MATE + ply;
  if (pos.kingSq[us ^ 1] < 0) return MATE - ply;
  if (pos.vSpecial) { const w = pos.variantWinner(); if (w >= 0) return w === us ? MATE - ply : -MATE + ply; }
  return null;
}
function qsearch(pos, alpha, beta, ply, ctx) {
  if ((ctx.nodes++ & 2047) === 0 && now() > ctx.deadline) ctx.stop = true;
  if (ctx.stop) return 0;
  const tm = terminal(pos, ply); if (tm !== null) return tm;
  const stand = evaluate(pos);
  if (ply >= MAXPLY - 1 || stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  const moves = []; pos.gen(moves, true);
  const sc = scoreMoves(pos, moves, 0, ply, null);
  for (let i = 0; i < moves.length; i++) {
    pick(moves, sc, i);
    const m = moves[i], fl = m >> 15;
    if (!((m >> 12) & 7)) { const v = (fl & 2) ? 1 : (pos.board[(m >> 6) & 63] & 7); if (stand + OV[v] + 200 < alpha && v !== 6) continue; }
    if (!pos.tryMove(m)) continue;
    const s = -qsearch(pos, -beta, -alpha, ply + 1, ctx);
    pos.unmake();
    if (ctx.stop) return 0;
    if (s > alpha) { alpha = s; if (s >= beta) return s; }
  }
  return alpha;
}
function search(pos, depth, alpha, beta, ply, ctx) {
  if ((ctx.nodes++ & 2047) === 0 && now() > ctx.deadline) ctx.stop = true;
  if (ctx.stop) return 0;
  const tm = terminal(pos, ply); if (tm !== null) return tm;
  if (ply > 0 && (pos.half >= 100 || pos.repCount() >= 2)) return 0;
  const us = pos.turn, pseudo = pos.v.pseudo; let inChk = false;
  if (!pseudo) { inChk = pos.inCheck(us); if (inChk) depth++; }
  if (depth <= 0) return qsearch(pos, alpha, beta, ply, ctx);
  if (ply >= MAXPLY - 1) return evaluate(pos);
  const idx = pos.h1 & TT_MASK; let ttMove = 0;
  if (ttF[idx] && ttK1[idx] === pos.h1 && ttK2[idx] === pos.h2) {
    ttMove = ttM[idx];
    if (ply > 0 && ttD[idx] >= depth) {
      let s = ttS[idx]; if (s > MATE - 100) s -= ply; else if (s < -MATE + 100) s += ply;
      const f = ttF[idx];
      if (f === 1 || (f === 2 && s >= beta) || (f === 3 && s <= alpha)) return s;
    }
  }
  const moves = []; pos.gen(moves);
  const sc = scoreMoves(pos, moves, ttMove, ply, ctx);
  let best = -INF, bestMove = 0, legal = 0; const a0 = alpha;
  for (let i = 0; i < moves.length; i++) {
    pick(moves, sc, i);
    const m = moves[i];
    if (!pos.tryMove(m)) continue;
    legal++;
    let s; const quiet = !((m >> 15) & F_CAP) && !((m >> 12) & 7);
    if (legal === 1) s = -search(pos, depth - 1, -beta, -alpha, ply + 1, ctx);
    else {
      const r = (depth >= 3 && legal > 4 && !inChk && quiet) ? (legal > 10 ? 2 : 1) : 0;
      s = -search(pos, depth - 1 - r, -alpha - 1, -alpha, ply + 1, ctx);
      if (s > alpha && r) s = -search(pos, depth - 1, -alpha - 1, -alpha, ply + 1, ctx);
      if (s > alpha && s < beta) s = -search(pos, depth - 1, -beta, -alpha, ply + 1, ctx);
    }
    pos.unmake();
    if (ctx.stop) return 0;
    if (s > best) {
      best = s; bestMove = m;
      if (s > alpha) {
        alpha = s;
        if (alpha >= beta) {
          if (quiet) { if (ctx.killers[ply * 2] !== m) { ctx.killers[ply * 2 + 1] = ctx.killers[ply * 2]; ctx.killers[ply * 2] = m; } ctx.hist[(us << 12) | (m & 4095)] += depth * depth; }
          break;
        }
      }
    }
  }
  if (!legal) return pseudo ? 0 : (inChk ? -MATE + ply : 0);
  let st = best; if (st > MATE - 100) st += ply; else if (st < -MATE + 100) st -= ply;
  ttK1[idx] = pos.h1; ttK2[idx] = pos.h2; ttS[idx] = st; ttD[idx] = depth; ttM[idx] = bestMove;
  ttF[idx] = best >= beta ? 2 : (best > a0 ? 1 : 3);
  return best;
}

export const LEVELS = [
  { depth: 1, time: 150, rand: 0.55, noise: 0 }, { depth: 1, time: 150, rand: 0.25, noise: 140 },
  { depth: 2, time: 250, rand: 0.1, noise: 90 }, { depth: 2, time: 400, rand: 0, noise: 45 },
  { depth: 3, time: 600, rand: 0, noise: 28 }, { depth: 4, time: 900, rand: 0, noise: 0 },
  { depth: 6, time: 1500, rand: 0, noise: 0 }, { depth: 8, time: 2500, rand: 0, noise: 0 },
  { depth: 10, time: 3500, rand: 0, noise: 0 }, { depth: 14, time: 5000, rand: 0, noise: 0 },
];
export function findBest(pos, opts = {}) {
  const level = Math.max(1, Math.min(10, opts.level || 5)), cfg = LEVELS[level - 1];
  const root = pos.legalMoves();
  if (!root.length) return null;
  if (root.length === 1) return { move: root[0], score: 0, depth: 0 };
  const hard = pos.v.atomic || pos.v.pseudo;
  let maxDepth = opts.depth || cfg.depth; if (hard) maxDepth = Math.max(2, maxDepth - (maxDepth > 4 ? 1 : 0));
  const timeMs = opts.timeMs || cfg.time;
  if (!opts.noRand && cfg.rand && Math.random() < cfg.rand) return { move: root[(Math.random() * root.length) | 0], score: 0, depth: 0 };
  const t0 = now(), ctx = newCtx(t0 + timeMs);
  if (cfg.noise && !opts.noRand) {
    let bm = root[0], bs = -1e9;
    for (const m of root) {
      pos.make(m); const s = -search(pos, maxDepth - 1, -INF, INF, 1, ctx); pos.unmake();
      const n = s + (Math.random() * 2 - 1) * cfg.noise; if (n > bs) { bs = n; bm = m; }
    }
    return { move: bm, score: bs, depth: maxDepth };
  }
  let order = root.slice(), best = root[0], bestScore = 0, doneDepth = 0;
  for (let d = 1; d <= maxDepth; d++) {
    let alpha = -INF, bm = 0, complete = true; const res = [];
    for (const m of order) {
      pos.make(m); let s;
      if (!bm) s = -search(pos, d - 1, -INF, -alpha, 1, ctx);
      else { s = -search(pos, d - 1, -alpha - 1, -alpha, 1, ctx); if (s > alpha && !ctx.stop) s = -search(pos, d - 1, -INF, -alpha, 1, ctx); }
      pos.unmake();
      if (ctx.stop) { complete = false; break; }
      res.push([m, s]); if (s > alpha || !bm) { alpha = Math.max(alpha, s); bm = s >= alpha ? m : bm; }
    }
    if (bm) { best = bm; bestScore = alpha; doneDepth = d; }
    if (!complete) break;
    res.sort((x, y) => y[1] - x[1]); order = res.map(r => r[0]);
    if (bestScore > MATE - 100 || now() - t0 > timeMs * 0.5) break;
  }
  return { move: best, score: bestScore, depth: doneDepth, nodes: ctx.nodes };
}

// ---- exact mate search (puzzles) ----
function canMateIn(pos, n) {
  for (const m of pos.legalMoves()) if (winsBy(pos, m, n)) return m;
  return 0;
}
function winsBy(pos, m, n) {
  pos.make(m);
  const rep = pos.legalMoves(); let ok;
  if (!rep.length) ok = pos.inCheck();
  else if (n <= 1) ok = false;
  else { ok = true; for (const r of rep) { pos.make(r); const w = canMateIn(pos, n - 1); pos.unmake(); if (!w) { ok = false; break; } } }
  pos.unmake(); return ok;
}
export function mateMoves(pos, n) { return pos.legalMoves().filter(m => winsBy(pos, m, n)); }
export function mateDistance(pos, maxN) { for (let k = 1; k <= maxN; k++) if (canMateIn(pos, k)) return k; return Infinity; }
export function bestDefense(pos, n) {
  const rep = pos.legalMoves(); let best = rep[0], bd = -1;
  for (const r of rep) { pos.make(r); const d = n > 1 ? mateDistance(pos, n - 1) : 0; pos.unmake(); const sc = d + Math.random() * 0.1; if (sc > bd) { bd = sc; best = r; } }
  return best;
}
