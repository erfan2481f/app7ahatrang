// Chess rules engine: standard chess + Chess960, King of the Hill, Three-check, Atomic,
// pseudo-legal variants (fog of war / chaos / roguelike: king capture ends the game), Pawn Wars.
export const WHITE = 0, BLACK = 1;
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export const F_DOUBLE = 1, F_EP = 2, F_CASTLE = 4, F_CAP = 8;
const FILES = 'abcdefgh';
const PCH = ' PNBRQK';
export const STARTFEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const sqName = s => FILES[s & 7] + ((s >> 3) + 1);
export const sqFromName = n => (n.charCodeAt(0) - 97) + (n.charCodeAt(1) - 49) * 8;
export const mk = (f, t, promo = 0, flag = 0) => f | (t << 6) | (promo << 12) | (flag << 15);
export const mFrom = m => m & 63;
export const mTo = m => (m >> 6) & 63;
export const mPromo = m => (m >> 12) & 7;
export const mFlag = m => m >> 15;

const KN = [], KG = [], RAYS = [], PATT = [[], []];
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
for (let s = 0; s < 64; s++) {
  const f = s & 7, r = s >> 3, kn = [], kg = [];
  for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
    const nf = f + df, nr = r + dr;
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) kn.push(nr * 8 + nf);
  }
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    if (!df && !dr) continue;
    const nf = f + df, nr = r + dr;
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) kg.push(nr * 8 + nf);
  }
  KN[s] = Int8Array.from(kn); KG[s] = Int8Array.from(kg);
  RAYS[s] = DIRS.map(([df, dr]) => {
    const a = []; let nf = f + df, nr = r + dr;
    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) { a.push(nr * 8 + nf); nf += df; nr += dr; }
    return Int8Array.from(a);
  });
  for (const c of [0, 1]) {
    const dr = c === 0 ? 1 : -1, a = [];
    for (const df of [-1, 1]) { const nf = f + df, nr = r + dr; if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) a.push(nr * 8 + nf); }
    PATT[c][s] = Int8Array.from(a);
  }
}
export const KNIGHT_TARGETS = KN, KING_TARGETS = KG, RAY_TABLE = RAYS, PAWN_ATTACKS = PATT;

let seed = 0x9e3779b9;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const Z1 = [], Z2 = [];
for (let p = 0; p < 16; p++) { Z1[p] = new Int32Array(64); Z2[p] = new Int32Array(64); for (let s = 0; s < 64; s++) { Z1[p][s] = rnd(); Z2[p][s] = rnd(); } }
const ZS1 = rnd(), ZS2 = rnd();
const ZC1 = new Int32Array(16), ZC2 = new Int32Array(16), ZE1 = new Int32Array(8), ZE2 = new Int32Array(8);
for (let i = 0; i < 16; i++) { ZC1[i] = rnd(); ZC2[i] = rnd(); }
for (let i = 0; i < 8; i++) { ZE1[i] = rnd(); ZE2[i] = rnd(); }

const STACK = 8192;
export class Position {
  constructor(v = {}) {
    this.board = new Int8Array(64);
    this.turn = 0; this.castle = 0; this.ep = -1; this.half = 0; this.full = 1;
    this.kingSq = [-1, -1]; this.h1 = 0; this.h2 = 0;
    this.rookSq = [-1, -1, -1, -1]; this.kingHome = [-1, -1];
    this.cmask = new Uint8Array(64).fill(15);
    this.is960 = false; this.checks = [0, 0];
    this.v = Object.assign({ atomic: false, koth: false, check3: false, pseudo: false, pawnWars: false, promoRank: null }, v);
    this.vSpecial = !!(this.v.koth || this.v.check3 || this.v.pawnWars);
    this.sp = 0;
    this.sM = new Int32Array(STACK); this.sCap = new Int8Array(STACK); this.sPc = new Int8Array(STACK);
    this.sCastle = new Uint8Array(STACK); this.sEp = new Int8Array(STACK); this.sHalf = new Int16Array(STACK);
    this.sH1 = new Int32Array(STACK); this.sH2 = new Int32Array(STACK); this.sChk = new Uint8Array(STACK);
    this.sX = new Array(STACK).fill(null);
  }
  static fromFen(fen, v = {}) {
    const pos = new Position(v), parts = fen.trim().split(/\s+/), rows = parts[0].split('/');
    for (let i = 0; i < 8; i++) {
      let f = 0;
      for (const ch of rows[i]) {
        if (ch >= '0' && ch <= '9') f += +ch;
        else {
          const idx = PCH.indexOf(ch.toUpperCase()), c = ch === ch.toUpperCase() ? 0 : 1, sq = (7 - i) * 8 + f;
          pos.board[sq] = idx | (c << 3); if (idx === 6) pos.kingSq[c] = sq; f++;
        }
      }
    }
    pos.turn = parts[1] === 'b' ? 1 : 0;
    const cs = parts[2] || '-';
    for (const ch of cs) {
      if (ch === '-') continue;
      const c = ch === ch.toUpperCase() ? 0 : 1, rank = c === 0 ? 0 : 56, kf = pos.kingSq[c], lc = ch.toLowerCase();
      let rf = -1, side = 0;
      if (kf < 0 || (kf >> 3) !== (rank >> 3)) continue;
      if (lc === 'k') { for (let s = rank + 7; s > kf; s--) if (pos.board[s] === (ROOK | (c << 3))) { rf = s; break; } side = 0; }
      else if (lc === 'q') { for (let s = rank; s < kf; s++) if (pos.board[s] === (ROOK | (c << 3))) { rf = s; break; } side = 1; }
      else { const f = lc.charCodeAt(0) - 97; rf = rank + f; side = f > (kf & 7) ? 0 : 1; if (pos.board[rf] !== (ROOK | (c << 3))) rf = -1; }
      if (rf >= 0) { const bit = c * 2 + side; pos.castle |= 1 << bit; pos.rookSq[bit] = rf; pos.kingHome[c] = kf; }
    }
    for (let c = 0; c < 2; c++) if (pos.kingHome[c] >= 0 && (pos.kingHome[c] & 7) !== 4) pos.is960 = true;
    for (let b = 0; b < 4; b++) if ((pos.castle >> b) & 1) { const f = pos.rookSq[b] & 7; if (f !== 0 && f !== 7) pos.is960 = true; }
    if (parts[3] && parts[3] !== '-') pos.ep = sqFromName(parts[3]);
    pos.half = parseInt(parts[4]) || 0; pos.full = parseInt(parts[5]) || 1;
    pos.buildMask(); pos.rehash();
    return pos;
  }
  buildMask() {
    this.cmask.fill(15);
    for (let b = 0; b < 4; b++) if ((this.castle >> b) & 1) this.cmask[this.rookSq[b]] &= ~(1 << b) & 15;
    for (let c = 0; c < 2; c++) if (this.kingHome[c] >= 0 && (this.castle >> (c * 2)) & 3) this.cmask[this.kingHome[c]] &= ~(3 << (c * 2)) & 15;
  }
  rehash() {
    let a = 0, b = 0;
    for (let s = 0; s < 64; s++) { const p = this.board[s]; if (p) { a ^= Z1[p][s]; b ^= Z2[p][s]; } }
    if (this.turn) { a ^= ZS1; b ^= ZS2; }
    a ^= ZC1[this.castle]; b ^= ZC2[this.castle];
    if (this.ep >= 0) { a ^= ZE1[this.ep & 7]; b ^= ZE2[this.ep & 7]; }
    this.h1 = a; this.h2 = b;
  }
  toFen() {
    let s = '';
    for (let r = 7; r >= 0; r--) {
      let e = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.board[r * 8 + f];
        if (!p) e++; else { if (e) { s += e; e = 0; } const ch = PCH[p & 7]; s += (p >> 3) ? ch.toLowerCase() : ch; }
      }
      if (e) s += e; if (r) s += '/';
    }
    let cs = '';
    for (let b = 0; b < 4; b++) if ((this.castle >> b) & 1) {
      const ch = this.is960 ? FILES[this.rookSq[b] & 7] : 'KQkq'[b];
      cs += b < 2 ? ch.toUpperCase() : ch.toLowerCase();
    }
    return `${s} ${this.turn ? 'b' : 'w'} ${cs || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }
  put(s, p) { this.board[s] = p; this.h1 ^= Z1[p][s]; this.h2 ^= Z2[p][s]; if ((p & 7) === 6) this.kingSq[p >> 3] = s; }
  rem(s) {
    const p = this.board[s]; this.h1 ^= Z1[p][s]; this.h2 ^= Z2[p][s]; this.board[s] = 0;
    if ((p & 7) === 6 && this.kingSq[p >> 3] === s) this.kingSq[p >> 3] = -1;
    return p;
  }
  raw(s, p) { this.board[s] = p; if (p && (p & 7) === 6) this.kingSq[p >> 3] = s; }

  attacked(sq, by) {
    const b = this.board, bc = by << 3;
    let a = PATT[by ^ 1][sq];
    for (let i = 0; i < a.length; i++) if (b[a[i]] === (bc | 1)) return true;
    a = KN[sq]; for (let i = 0; i < a.length; i++) if (b[a[i]] === (bc | 2)) return true;
    a = KG[sq]; for (let i = 0; i < a.length; i++) if (b[a[i]] === (bc | 6)) return true;
    const R = RAYS[sq];
    for (let d = 0; d < 8; d++) {
      const ray = R[d];
      for (let i = 0; i < ray.length; i++) {
        const p = b[ray[i]];
        if (p) { if ((p >> 3) === by) { const t = p & 7; if (t === 5 || (d < 4 ? t === 4 : t === 3)) return true; } break; }
      }
    }
    return false;
  }
  inCheck(c = this.turn) {
    const k = this.kingSq[c]; if (k < 0) return false;
    if (this.v.atomic) { const o = this.kingSq[c ^ 1]; if (o >= 0 && Math.abs((k & 7) - (o & 7)) <= 1 && Math.abs((k >> 3) - (o >> 3)) <= 1) return false; }
    return this.attacked(k, c ^ 1);
  }
  gen(list, caps = false) {
    const b = this.board, us = this.turn, them = us ^ 1, atomic = this.v.atomic;
    const dir = us === 0 ? 8 : -8, startR = us === 0 ? 1 : 6;
    const promoR = this.v.promoRank ? this.v.promoRank[us] : (us === 0 ? 7 : 0);
    for (let s = 0; s < 64; s++) {
      const p = b[s]; if (!p || (p >> 3) !== us) continue;
      const t = p & 7;
      if (t === 1) {
        const one = s + dir;
        if (one >= 0 && one < 64 && !b[one]) {
          if ((one >> 3) === promoR) { list.push(mk(s, one, 5), mk(s, one, 4), mk(s, one, 3), mk(s, one, 2)); }
          else if (!caps) { list.push(mk(s, one)); if ((s >> 3) === startR && !b[one + dir]) list.push(mk(s, one + dir, 0, F_DOUBLE)); }
        }
        const pa = PATT[us][s];
        for (let i = 0; i < pa.length; i++) {
          const to = pa[i], tp = b[to];
          if (tp && (tp >> 3) === them) {
            if ((to >> 3) === promoR) list.push(mk(s, to, 5, F_CAP), mk(s, to, 4, F_CAP), mk(s, to, 3, F_CAP), mk(s, to, 2, F_CAP));
            else list.push(mk(s, to, 0, F_CAP));
          } else if (!tp && to === this.ep) list.push(mk(s, to, 0, F_EP | F_CAP));
        }
      } else if (t === 2 || t === 6) {
        const a = t === 2 ? KN[s] : KG[s];
        for (let i = 0; i < a.length; i++) {
          const to = a[i], tp = b[to];
          if (!tp) { if (!caps) list.push(mk(s, to)); }
          else if ((tp >> 3) === them && !(atomic && t === 6)) list.push(mk(s, to, 0, F_CAP));
        }
      } else {
        const d0 = t === 3 ? 4 : 0, d1 = t === 4 ? 4 : 8, R = RAYS[s];
        for (let d = d0; d < d1; d++) {
          const ray = R[d];
          for (let i = 0; i < ray.length; i++) {
            const to = ray[i], tp = b[to];
            if (!tp) { if (!caps) list.push(mk(s, to)); }
            else { if ((tp >> 3) === them) list.push(mk(s, to, 0, F_CAP)); break; }
          }
        }
      }
    }
    if (!caps && this.castle) this.genCastle(list);
    return list;
  }
  genCastle(list) {
    const us = this.turn, b = this.board, kf = this.kingHome[us], rank = us === 0 ? 0 : 56;
    if (kf < 0 || this.kingSq[us] !== kf) return;
    for (let side = 0; side < 2; side++) {
      const bit = us * 2 + side;
      if (!((this.castle >> bit) & 1)) continue;
      const rf = this.rookSq[bit];
      if (b[rf] !== (ROOK | (us << 3))) continue;
      const kt = rank + (side === 0 ? 6 : 2), rt = rank + (side === 0 ? 5 : 3);
      const lo = Math.min(kf, kt, rf, rt), hi = Math.max(kf, kt, rf, rt);
      let ok = true;
      for (let s = lo; s <= hi; s++) if (s !== kf && s !== rf && b[s]) { ok = false; break; }
      if (!ok) continue;
      if (!this.v.pseudo) {
        const kp = b[kf], rp = b[rf]; b[kf] = 0; b[rf] = 0;
        for (let s = Math.min(kf, kt); s <= Math.max(kf, kt); s++) if (this.attacked(s, us ^ 1)) { ok = false; break; }
        b[kf] = kp; b[rf] = rp;
        if (!ok) continue;
      }
      list.push(mk(kf, kt, 0, F_CASTLE));
    }
  }
  make(m) {
    const b = this.board, from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, fl = m >> 15;
    const us = this.turn, them = us ^ 1, sp = this.sp, piece = b[from];
    this.sM[sp] = m; this.sCastle[sp] = this.castle; this.sEp[sp] = this.ep; this.sHalf[sp] = this.half;
    this.sH1[sp] = this.h1; this.sH2[sp] = this.h2; this.sChk[sp] = this.checks[us]; this.sPc[sp] = piece;
    if (this.v.atomic) this.sX[sp] = null;
    this.h1 ^= ZC1[this.castle]; this.h2 ^= ZC2[this.castle];
    if (this.ep >= 0) { this.h1 ^= ZE1[this.ep & 7]; this.h2 ^= ZE2[this.ep & 7]; }
    this.ep = -1;
    let cap = 0;
    if (fl & F_CASTLE) {
      const short = (to & 7) === 6, bit = us * 2 + (short ? 0 : 1), rFrom = this.rookSq[bit], rTo = (us === 0 ? 0 : 56) + (short ? 5 : 3);
      const k = this.rem(from), r = this.rem(rFrom);
      this.put(to, k); this.put(rTo, r);
      this.sCap[sp] = 0; this.half++;
    } else {
      if (fl & F_EP) cap = this.rem(to + (us === 0 ? -8 : 8)); else if (b[to]) cap = this.rem(to);
      this.sCap[sp] = cap;
      this.rem(from);
      this.put(to, promo ? (promo | (us << 3)) : piece);
      if (fl & F_DOUBLE) {
        const f = to & 7, e = (from + to) >> 1, ep = (f > 0 && b[to - 1] === (1 | (them << 3))) || (f < 7 && b[to + 1] === (1 | (them << 3)));
        if (ep) { this.ep = e; this.h1 ^= ZE1[e & 7]; this.h2 ^= ZE2[e & 7]; }
      }
      this.half = ((piece & 7) === 1 || cap) ? 0 : this.half + 1;
      if (cap && this.v.atomic) {
        const ex = []; this.rem(to); const a = KG[to];
        for (let i = 0; i < a.length; i++) { const n = a[i], p = b[n]; if (p && (p & 7) !== 1) { ex.push(n, p); this.rem(n); } }
        this.sX[sp] = ex;
      }
    }
    this.castle &= this.cmask[from] & this.cmask[to];
    this.h1 ^= ZC1[this.castle]; this.h2 ^= ZC2[this.castle];
    this.turn = them; this.h1 ^= ZS1; this.h2 ^= ZS2;
    if (us === 1) this.full++;
    this.sp = sp + 1;
    if (this.v.check3 && this.inCheck(them)) this.checks[us]++;
  }
  unmake() {
    const sp = --this.sp, m = this.sM[sp], from = m & 63, to = (m >> 6) & 63, fl = m >> 15;
    const mover = this.turn ^ 1;
    this.turn = mover; if (mover === 1) this.full--;
    if (fl & F_CASTLE) {
      const short = (to & 7) === 6, bit = mover * 2 + (short ? 0 : 1), rFrom = this.rookSq[bit], rTo = (mover === 0 ? 0 : 56) + (short ? 5 : 3);
      const k = this.board[to], r = this.board[rTo];
      this.board[to] = 0; this.board[rTo] = 0; this.raw(from, k); this.raw(rFrom, r);
    } else {
      this.board[to] = 0; this.raw(from, this.sPc[sp]);
      const cap = this.sCap[sp];
      if (cap) this.raw((fl & F_EP) ? to + (mover === 0 ? -8 : 8) : to, cap);
      if (this.v.atomic) { const ex = this.sX[sp]; if (ex) { for (let i = 0; i < ex.length; i += 2) this.raw(ex[i], ex[i + 1]); this.sX[sp] = null; } }
    }
    this.castle = this.sCastle[sp]; this.ep = this.sEp[sp]; this.half = this.sHalf[sp];
    this.h1 = this.sH1[sp]; this.h2 = this.sH2[sp]; this.checks[mover] = this.sChk[sp];
  }
  tryMove(m) {
    this.make(m);
    if (this.v.pseudo) return true;
    const us = this.turn ^ 1;
    if (this.v.atomic) {
      if (this.kingSq[us] < 0) { this.unmake(); return false; }
      if (this.kingSq[us ^ 1] < 0) return true;
    }
    if (this.inCheck(us)) { this.unmake(); return false; }
    return true;
  }
  legalMoves() {
    const list = []; this.gen(list);
    if (this.v.pseudo) return list;
    const out = [];
    for (let i = 0; i < list.length; i++) if (this.tryMove(list[i])) { out.push(list[i]); this.unmake(); }
    return out;
  }
  movesFrom(sq) { return this.legalMoves().filter(m => (m & 63) === sq); }
  uiTarget(m) {
    if ((m >> 15) & F_CASTLE && this.is960) { const short = ((m >> 6) & 7) === 6; return this.rookSq[this.turn * 2 + (short ? 0 : 1)]; }
    return (m >> 6) & 63;
  }
  find(from, to, promo = 0) {
    const ms = this.legalMoves();
    for (const m of ms) {
      if ((m & 63) !== from || mPromo(m) !== promo) continue;
      if (mTo(m) === to || this.uiTarget(m) === to) return m;
    }
    return 0;
  }
  isCapture(m) { return !!((m >> 15) & F_CAP); }
  variantWinner() {
    if (this.kingSq[0] < 0 && this.kingSq[1] >= 0) return 1;
    if (this.kingSq[1] < 0 && this.kingSq[0] >= 0) return 0;
    const v = this.v;
    if (v.koth) for (let c = 0; c < 2; c++) { const k = this.kingSq[c]; if (k === 27 || k === 28 || k === 35 || k === 36) return c; }
    if (v.check3) { if (this.checks[0] >= 3) return 0; if (this.checks[1] >= 3) return 1; }
    if (v.pawnWars) for (let s = 0; s < 64; s++) { const p = this.board[s]; if ((p & 7) === 5) return p >> 3; }
    return -1;
  }
  repCount() {
    let n = 1; const lim = Math.max(0, this.sp - this.half);
    for (let i = this.sp - 2; i >= lim; i -= 2) if (this.sH1[i] === this.h1 && this.sH2[i] === this.h2) n++;
    return n;
  }
  insufficient() {
    if (this.v.pseudo || this.v.atomic) return false;
    let minors = 0, bc = 0, nonB = 0;
    for (let s = 0; s < 64; s++) {
      const t = this.board[s] & 7; if (!t || t === 6) continue;
      if (t === 1 || t === 4 || t === 5) return false;
      minors++; if (t === 3) bc |= 1 << (((s >> 3) + (s & 7)) & 1); else nonB++;
    }
    return minors <= 1 || (nonB === 0 && (bc === 1 || bc === 2));
  }
  status() {
    const w = this.variantWinner();
    if (w >= 0) {
      const lost = this.kingSq[w ^ 1] < 0;
      return { over: true, winner: w, reason: lost ? (this.v.atomic ? 'explosion' : 'kingcapture') : this.v.koth && !this.v.check3 && this.kingInCenter(w) ? 'koth' : this.v.check3 && this.checks[w] >= 3 ? 'check3' : this.v.pawnWars ? 'promotion' : 'koth' };
    }
    const moves = this.legalMoves();
    if (!moves.length) {
      if (this.v.pseudo) return { over: true, winner: -1, reason: 'stalemate' };
      if (this.inCheck()) return { over: true, winner: this.turn ^ 1, reason: 'checkmate' };
      return { over: true, winner: -1, reason: 'stalemate' };
    }
    if (this.half >= 100) return { over: true, winner: -1, reason: 'fifty' };
    if (this.repCount() >= 3) return { over: true, winner: -1, reason: 'threefold' };
    if (this.insufficient()) return { over: true, winner: -1, reason: 'insufficient' };
    return { over: false, check: !this.v.pseudo && this.inCheck() };
  }
  kingInCenter(c) { const k = this.kingSq[c]; return k === 27 || k === 28 || k === 35 || k === 36; }
  isRep() { return this.repCount() >= 2; }
  uci(m) { return sqName(m & 63) + sqName((m >> 6) & 63) + (mPromo(m) ? ' nbrq'[mPromo(m) - 1] ?? 'q' : ''); }
  san(m) {
    const from = m & 63, to = (m >> 6) & 63, promo = mPromo(m), fl = m >> 15, t = this.board[from] & 7;
    let s;
    if (fl & F_CASTLE) s = (to & 7) === 6 ? 'O-O' : 'O-O-O';
    else {
      const cap = fl & F_CAP;
      if (t === 1) s = (cap ? FILES[from & 7] + 'x' : '') + sqName(to) + (promo ? '=' + PCH[promo] : '');
      else {
        s = PCH[t];
        const others = this.legalMoves().filter(o => o !== m && mTo(o) === to && (this.board[o & 63] & 7) === t);
        if (others.length) {
          const sf = others.some(o => (o & 7) === (from & 7)), sr = others.some(o => ((o & 63) >> 3) === (from >> 3));
          if (!sf) s += FILES[from & 7]; else if (!sr) s += (from >> 3) + 1; else s += sqName(from);
        }
        s += (cap ? 'x' : '') + sqName(to);
      }
    }
    if (!this.v.pseudo) {
      this.make(m);
      if (this.kingSq[this.turn] >= 0 && this.inCheck()) s += this.legalMoves().length ? '+' : '#';
      this.unmake();
    }
    return s;
  }
  perft(d) {
    if (d === 0) return 1;
    const ms = this.legalMoves(); if (d === 1) return ms.length;
    let n = 0; for (const m of ms) { this.make(m); n += this.perft(d - 1); this.unmake(); }
    return n;
  }
  pieces() {
    const out = [];
    for (let s = 0; s < 64; s++) { const p = this.board[s]; if (p) out.push({ sq: s, type: p & 7, color: p >> 3 }); }
    return out;
  }
}

export function fen960(n = Math.floor(Math.random() * 960)) {
  const rank = Array(8).fill(null); let r = n;
  rank[(r % 4) * 2 + 1] = 'b'; r = Math.floor(r / 4);
  rank[(r % 4) * 2] = 'b'; r = Math.floor(r / 4);
  const q = r % 6; r = Math.floor(r / 6);
  const empt = () => rank.map((x, i) => x ? -1 : i).filter(i => i >= 0);
  rank[empt()[q]] = 'q';
  const KT = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];
  const e = empt(), [a, b] = KT[r]; rank[e[a]] = 'n'; rank[e[b]] = 'n';
  const e2 = empt(); rank[e2[0]] = 'r'; rank[e2[1]] = 'k'; rank[e2[2]] = 'r';
  const row = rank.join('');
  return `${row}/pppppppp/8/8/8/8/PPPPPPPP/${row.toUpperCase()} w KQkq - 0 1`;
}

export const VARIANTS = {
  standard: { v: {}, fen: () => STARTFEN },
  chess960: { v: {}, fen: () => fen960() },
  koth: { v: { koth: true }, fen: () => STARTFEN },
  check3: { v: { check3: true }, fen: () => STARTFEN },
  atomic: { v: { atomic: true }, fen: () => STARTFEN },
  fog: { v: { pseudo: true }, fen: () => STARTFEN },
  chaos: { v: { pseudo: true }, fen: () => STARTFEN },
  pawnwars: { v: { pawnWars: true }, fen: () => '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1' },
  ghost: { v: {}, fen: () => STARTFEN },
};
export function newPosition(variantId = 'standard', fen) {
  const d = VARIANTS[variantId] || VARIANTS.standard;
  const f = fen || d.fen();
  return { pos: Position.fromFen(f, d.v), fen: f, v: d.v };
}
