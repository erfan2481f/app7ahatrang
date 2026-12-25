// Turn-based chess controller: standard + variants (960, KOTH, 3-check, atomic, fog, pawn wars, ghost, chaos), vs AI / local / LAN.
import { Position, newPosition, F_CASTLE, F_EP, F_CAP, sqName, mTo, mPromo } from '../engine/chess.js';
import { findBest } from '../engine/ai.js';
import { BoardView } from '../render/boardview.js';
import { GLYPH } from '../render/pieces.js';
import { t, addStrings } from '../core/i18n.js';
import { S, save, addCoins, addXp, stat } from '../core/save.js';
import { sfx, vibrate, music } from '../core/audio.js';
import { sleep, fmtTime, rand, randi, pick, shuffle, esc, bus } from '../core/util.js';
import { TIMES, MODE } from '../data/modes.js';
import { app } from '../ui/app.js';

addStrings({
  'r.checkmate': 'کیش و مات', 'r.stalemate': 'پات؛ بازی مساوی شد', 'r.fifty': 'قانون ۵۰ حرکت', 'r.threefold': 'تکرار سه‌باره', 'r.insufficient': 'مهره‌ی ناکافی برای مات', 'r.timeout': 'وقت تموم شد', 'r.resign': 'تسلیم', 'r.koth': 'شاه به مرکز رسید',
  'r.check3': 'سه کیش کامل شد', 'r.explosion': 'شاه منفجر شد', 'r.kingcapture': 'شاه گرفته شد', 'r.promotion': 'یک پیاده ارتقا گرفت', 'r.disconnect': 'ارتباط قطع شد', 'whiteWon': 'سفید برد', 'blackWon': 'سیاه برد',
  'check': 'کیش!', 'yourTurn': 'نوبت توئه', 'thinking': 'در حال فکر…', 'hintsLeft': 'راهنما', 'undo': 'برگشت', 'flip': 'چرخش دوربین', 'view': 'نمای دوربین', 'peek': 'نگاه سریع', 'promoTitle': 'ارتقای پیاده', 'resumeG': 'ادامه‌ی بازی', 'restart': 'شروع دوباره',
  'earned': 'جایزه', 'connLost': 'ارتباط با حریف قطع شد', 'checks': 'کیش‌ها', 'ev.meteor': '☄️ شهاب‌سنگ!', 'ev.teleport': '🌀 تله‌پورت!', 'ev.quake': '🌋 زلزله! دو مهره جابه‌جا شدن', 'ev.bless': '😇 برکت! یک پیاده ارتقا گرفت', 'ev.plague': '☠️ طاعون! یک پیاده‌ی تیم جلو افتاده از بین رفت', 'ev.clone': '🐑 شبیه‌سازی! یک مهره دو تا شد',
  'h.classic': 'هدف بازی::شاه حریف رو کیش و مات کن؛ یعنی شاه تحت حمله باشه و هیچ راه فراری نداشته باشه. سفید همیشه اول بازی می‌کنه.\nحرکت دادن::روی مهره‌ات بزن، خونه‌های ممکن نشون داده می‌شن؛ بعد روی مقصد بزن. با کشیدن انگشت روی صفحه دوربین رو بچرخون و با دو انگشت زوم کن.\nمهره‌ها::پیاده یک خونه جلو می‌ره و مورب می‌زنه. رخ مستقیم، فیل مورب، وزیر هر دو، اسب L شکل می‌پره و شاه یک خونه حرکت می‌کنه.\nقانون‌های ویژه::قلعه‌رفتن (شاه و رخ)، آن‌پاسان و ارتقای پیاده به وزیر در خونه‌ی آخر هم وجود داره. دکمه‌ی 💡 بهترین حرکت رو نشون می‌ده.',
  'h.chess960': 'چیدمان تصادفی::ردیف پشتی مهره‌ها هر بار به‌صورت تصادفی (از ۹۶۰ حالت) چیده می‌شه؛ دو فیل همیشه روی رنگ‌های مخالف‌اند.\nقلعه‌رفتن::قوانین مثل شطرنج معمولیه؛ برای قلعه‌رفتن روی شاه بزن و بعد روی رخِ همون طرف.',
  'h.koth': 'شاه تپه::علاوه بر مات‌کردن، هر کی شاهش رو به یکی از چهار خونه‌ی مرکزی (d4 d5 e4 e5) برسونه فوراً می‌بره!',
  'h.check3': 'سه کیش::هر کی اول سه بار به شاه حریف کیش بده می‌بره. شمارنده‌ی کیش‌ها بالای صفحه نشون داده می‌شه.',
  'h.atomic': 'شطرنج اتمی::هر بار که مهره‌ای گرفته می‌شه، انفجاری رخ می‌ده: مهره‌ی گیرنده و همه‌ی مهره‌های غیرپیاده‌ی اطرافِ خونه از بین می‌رن.\nشاه نمی‌تونه مهره بگیره. اگه شاه حریف منفجر بشه می‌بری! شاه‌ها می‌تونن کنار هم باشن.',
  'h.fog': 'مه جنگ::فقط خونه‌هایی که مهره‌هات می‌تونن بهشون برن (و خونه‌ی خودشون) دیده می‌شن. مهره‌های حریف توی مه پنهانن.\nکیش وجود نداره؛ شاه رو بگیر تا ببری.',
  'h.pawnwars': 'جنگ پیاده‌ها::هر طرف ۸ پیاده و یک شاه داره. اولین نفری که پیاده‌اش به خونه‌ی آخر برسه و ارتقا بگیره برنده‌ست.',
  'h.ghost': 'شطرنج ارواح::چند ثانیه بعد از هر حرکت همه‌ی مهره‌ها نامرئی می‌شن! دکمه‌ی 👁 یک نگاه کوتاه بهت می‌ده. روی خونه‌ها بزن تا بازی کنی.',
  'h.chaos': 'شطرنج آشوب::قانون کیش نداره؛ هر کی شاه رو بگیره می‌بره. بعد از هر دو حرکت ممکنه یه رویداد آشوب رخ بده: شهاب‌سنگ، تله‌پورت، زلزله، برکت، طاعون یا شبیه‌سازی!',
}, {
  'r.checkmate': 'Checkmate', 'r.stalemate': 'Stalemate — draw', 'r.fifty': '50-move rule', 'r.threefold': 'Threefold repetition', 'r.insufficient': 'Insufficient material', 'r.timeout': 'Time ran out', 'r.resign': 'Resignation', 'r.koth': 'King reached the center',
  'r.check3': 'Third check', 'r.explosion': 'King exploded', 'r.kingcapture': 'King captured', 'r.promotion': 'A pawn promoted', 'r.disconnect': 'Disconnected', 'whiteWon': 'White wins', 'blackWon': 'Black wins',
  'check': 'Check!', 'yourTurn': 'Your move', 'thinking': 'Thinking…', 'hintsLeft': 'Hint', 'undo': 'Undo', 'flip': 'Flip camera', 'view': 'Camera view', 'peek': 'Peek', 'promoTitle': 'Promote pawn', 'resumeG': 'Resume', 'restart': 'Restart',
  'earned': 'Reward', 'connLost': 'Connection to the opponent was lost', 'checks': 'Checks', 'ev.meteor': '☄️ Meteor!', 'ev.teleport': '🌀 Teleport!', 'ev.quake': '🌋 Earthquake! Two pieces swapped', 'ev.bless': '😇 Blessing! A pawn promoted', 'ev.plague': '☠️ Plague! The leading side lost a pawn', 'ev.clone': '🐑 Clone! A piece doubled',
  'h.classic': 'Goal::Checkmate the enemy king: it must be attacked with no escape. White always moves first.\nMoving::Tap one of your pieces to see where it can go, then tap the destination. Drag to rotate the camera, pinch to zoom.\nPieces::Pawns step forward and capture diagonally. Rooks go straight, bishops diagonally, queens both. Knights jump in an L; kings step one square.\nSpecial rules::Castling, en passant and promotion all exist. The 💡 button shows the best move.',
  'h.chess960': 'Random setup::The back rank is shuffled (one of 960 setups); bishops always start on opposite colors.\nCastling::Same rules as normal chess. To castle tap your king, then the rook on that side.',
  'h.koth': 'King of the Hill::Besides checkmate, whoever walks their king onto d4, d5, e4 or e5 wins instantly!',
  'h.check3': 'Three-Check::Give check to the enemy king three times first and you win. The check counter is shown on screen.',
  'h.atomic': 'Atomic::Every capture explodes: the capturing piece and all non-pawn pieces around the square vanish.\nKings cannot capture. Explode the enemy king to win! Kings may stand next to each other.',
  'h.fog': 'Fog of War::You only see squares your pieces can move to (and their own squares). Enemy pieces hide in the fog.\nThere is no check; capture the king to win.',
  'h.pawnwars': 'Pawn Wars::Each side has 8 pawns and a king. The first pawn to reach the last rank and promote wins.',
  'h.ghost': 'Ghost Chess::A few seconds after each move every piece turns invisible! 👁 gives a short peek. Tap squares to play.',
  'h.chaos': 'Chaos Chess::No check rule; capture the king to win. After every two moves a chaos event may strike: meteor, teleport, earthquake, blessing, plague or clone!',
});

// ---------- AI worker bridge ----------
let worker = null, wid = 0; const pend = new Map(); let workerBad = false;
function getWorker() {
  if (workerBad) return null; if (worker) return worker;
  try { worker = new Worker('assets/ai-worker.js'); worker.onmessage = e => { const p = pend.get(e.data.id); if (p) { pend.delete(e.data.id); p(e.data); } }; worker.onerror = () => { workerBad = true; worker = null; for (const [k, p] of pend) { pend.delete(k); p(null); } }; } catch (e) { workerBad = true; worker = null; }
  return worker;
}
export function aiSearch(st, level, timeMs, extra = {}) {
  const w = getWorker();
  if (w) return new Promise(res => { const id = ++wid; const to = setTimeout(() => { if (pend.has(id)) { pend.delete(id); res(null); } }, (timeMs || 5000) + 8000); pend.set(id, r => { clearTimeout(to); res(r); }); w.postMessage({ id, st, level, timeMs, ...extra }); }).then(r => r || localSearch(st, level, timeMs, extra));
  return Promise.resolve().then(() => localSearch(st, level, timeMs, extra));
}
function localSearch(st, level, timeMs, extra) {
  const pos = Position.fromFen(st.fen0, st.v); pos.checks = [...(st.checks0 || [0, 0])]; for (const m of st.moves) pos.make(m);
  const r = findBest(pos, { level, timeMs, ...extra }); return { move: r ? r.move : 0, score: r ? r.score : 0 };
}
const VAL = [0, 1, 3, 3, 5, 9, 0];
export class ChessGame {
  constructor(a, o) { this.app = a; this.o = o; this.stopped = false; this.over = false; this.busy = false; this.sel = -1; this.hintsLeft = 3; this.timers = []; this.offs = []; }
  get stage() { return this.app.stage; }
  variantId() { return this.o.variant || 'standard'; }
  async start() {
    const o = this.o, a = this.app; this.vid = this.variantId(); const meta = MODE[this.vid === 'standard' ? 'classic' : this.vid] || MODE.classic; this.meta = meta;
    const def = o.setup || newPosition(this.vid, o.fen); this.pos = def.pos; this.startFen = def.fen; this.v = def.v; this.checks0 = [...this.pos.checks];
    this.opp = o.opp || 'ai'; this.net = o.net || null; this.level = o.level || 4;
    this.human = this.opp === 'ai' ? (o.color === 'r' || o.color == null ? randi(2) : +o.color) : this.opp === 'lan' ? (this.net ? this.net.myColor : 0) : -1;
    this.moves = []; this.sans = []; this.victims = []; this.caps = [[], []]; this.fogOn = this.vid === 'fog'; this.ghost = this.vid === 'ghost'; this.chaos = this.vid === 'chaos';
    const tm = TIMES[o.time || 0] || TIMES[0]; this.clockOn = tm.b > 0; this.clock = [tm.b, tm.b]; this.inc = tm.i; this.lastTick = performance.now();
    this.view = new BoardView(this.stage, { onTap: sq => this.onTap(sq) }); this.view.setPieces(this.pos.pieces());
    const pov = this.opp === 'local' ? 0 : this.human; this.view.flipView(pov === 1); this.view.cam.yaw = pov === 1 ? Math.PI + 0.5 : 0.5;
    this.buildHud(); this.offs.push(a.pushBack(() => this.pauseMenu()));
    this.updateHud(); this.legal = this.pos.legalMoves();
    if (this.net) this.bindNet();
    await a.firstTimeHowTo(this.howId()); if (this.stopped) return this;
    this.lastTick = performance.now(); if (this.clockOn) this.timers.push(setInterval(() => this.tick(), 250));
    this.afterSetup(); this.turnStart(); return this;
  }
  howId() { return this.vid === 'standard' ? 'classic' : this.vid; }
  afterSetup() {}
  // ---------- HUD ----------
  panel(cls, name, av) { return `<div class="pl ${cls}"><span class="av">${av}</span><span class="nm"><b>${esc(name)}</b><span class="cap"></span></span><span class="clk" ${this.clockOn ? '' : 'hidden'}>--</span></div>`; }
  names() {
    const o = this.opp, me = this.human; const cpu = t('cpu', { n: this.level });
    if (o === 'ai') return me === 0 ? [t('you'), cpu, '🙂', '🤖'] : [cpu, t('you'), '🤖', '🙂'];
    if (o === 'lan') { const my = this.net.myName || t('you'), th = this.net.theirName || t('guest'); return me === 0 ? [my, th, '🙂', '🧑'] : [th, my, '🧑', '🙂']; }
    return [t('p1'), t('p2'), '🙂', '🧑'];
  }
  buildHud() {
    const [wn, bn, wa, ba] = this.names(), flipped = this.opp === 'local' ? false : this.human === 1; this.nm = [wn, bn];
    const top = flipped ? 0 : 1, bot = 1 - top, hud = this.app.$hud; hud.className = 'ingame';
    hud.innerHTML = `<div class="g-top">${this.panel('c' + top, [wn, bn][top], [wa, ba][top])}</div>
    <div class="g-banner" hidden></div><div class="g-think" hidden>${t('thinking')}</div>${this.extraHud ? this.extraHud() : ''}
    <div class="g-side">${this.sideButtons().map(b => `<button class="gbtn" data-g="${b[0]}" title="${b[2] || ''}">${b[1]}</button>`).join('')}</div>
    <div class="g-bot"><div class="g-moves"><div class="ml"></div></div>${this.panel('c' + bot, [wn, bn][bot], [wa, ba][bot])}</div>`;
    this.$ = s => hud.querySelector(s); this.$pl = [hud.querySelector('.c0'), hud.querySelector('.c1')];
    hud.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { sfx('click'); this.gbtn(b.dataset.g); }));
    this.banner = hud.querySelector('.g-banner'); this.thinkEl = hud.querySelector('.g-think');
  }
  sideButtons() {
    const b = []; if (this.opp !== 'lan' && !this.chaos && !this.noUndo) b.push(['undo', '↩️', t('undo')]); if (this.opp === 'ai' && !this.fogOn && !this.noHint) b.push(['hint', '💡<small>' + this.hintsLeft + '</small>', t('hintsLeft')]);
    if (this.ghost) b.push(['peek', '👁', t('peek')]); b.push(['flip', '🔄', t('flip')], ['view', '🎥', t('view')], ['menu', '☰', t('menu')]); return b;
  }
  gbtn(k) {
    if (k === 'menu') return this.pauseMenu(); if (k === 'flip') { this.view.tgt.yaw += Math.PI; return; }
    if (k === 'view') { this.viewMode = ((this.viewMode || 0) + 1) % 3; return this.view.setView(['', 'top', 'low'][this.viewMode]); }
    if (k === 'undo') return this.undo(); if (k === 'hint') return this.hint(); if (k === 'peek') return this.peek();
  }
  say(text, kind = '') { const b = this.banner; b.textContent = text; b.className = 'g-banner ' + kind; b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(this.bt); this.bt = setTimeout(() => { b.hidden = true; }, 1600); }
  updateHud() {
    const pos = this.pos, mat = [0, 0];
    for (let c = 0; c < 2; c++) mat[c] = this.caps[c].reduce((s, p) => s + VAL[p], 0);
    for (let c = 0; c < 2; c++) {
      const el = this.$pl[c]; if (!el) continue; const capEl = el.querySelector('.cap'), d = mat[c] - mat[1 - c];
      capEl.innerHTML = this.caps[c].slice().sort().map(p => `<i class="gl${1 - c}">${GLYPH[p]}</i>`).join('') + (d > 0 ? `<em>+${d}</em>` : '') + (this.v.check3 ? `<em class="chk">${t('checks')} ${pos.checks[c]}/3</em>` : '');
      el.classList.toggle('turn', !this.over && pos.turn === c);
    }
    this.$('.ml').textContent = this.sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s).join('  '); const mv = this.$('.g-moves'); mv.scrollLeft = mv.scrollWidth;
    this.updateClockUi();
  }
  updateClockUi() { if (!this.clockOn) return; for (let c = 0; c < 2; c++) { const e = this.$pl[c] && this.$pl[c].querySelector('.clk'); if (e) { e.textContent = fmtTime(this.clock[c]); e.classList.toggle('low', this.clock[c] < 20); } } }
  tick() {
    const now = performance.now(), dt = (now - this.lastTick) / 1000; this.lastTick = now; if (this.over || this.stopped || !this.clockOn || this.paused) return;
    this.clock[this.pos.turn] -= dt; this.updateClockUi();
    if (this.clock[this.pos.turn] <= 0) { this.clock[this.pos.turn] = 0; this.updateClockUi(); this.finish({ over: true, winner: this.pos.turn ^ 1, reason: 'timeout' }); }
  }
  // ---------- input ----------
  mineToMove() { if (this.opp === 'local') return true; return this.pos.turn === this.human; }
  canAct() { return !this.over && !this.busy && !this.stopped && !this.paused && this.mineToMove(); }
  onTap(sq) {
    if (!this.canAct()) return; const pos = this.pos, p = pos.board[sq];
    if (this.sel >= 0) { const ms = this.movesTo(this.sel, sq); if (ms.length) return this.humanMove(ms); }
    if (p && (p >> 3) === pos.turn && (this.opp === 'local' || (p >> 3) === this.human)) this.select(sq); else this.deselect();
  }
  movesTo(from, to) { return this.legal.filter(m => (m & 63) === from && (mTo(m) === to || this.pos.uiTarget(m) === to)); }
  select(sq) {
    this.sel = sq; this.view.select(sq); sfx('tick'); const seen = new Set(), tg = [];
    for (const m of this.legal) if ((m & 63) === sq) { const to = this.pos.uiTarget(m); if (seen.has(to)) continue; seen.add(to); tg.push({ sq: to, cap: !!((m >> 15) & F_CAP) || (this.pos.board[to] && (this.pos.board[to] >> 3) !== this.pos.turn) }); }
    if (S.settings.assist) this.view.showMoves(tg); else this.view.clearMarks('dot', 'ring');
    if (!tg.length) this.view.setSelectedEmpty && 0;
  }
  deselect() { this.sel = -1; this.view.select(-1); this.view.clearMarks('dot', 'ring'); }
  async humanMove(ms) {
    let m = ms[0];
    if (ms.length > 1) { if (S.settings.autoQueen) m = ms.find(x => mPromo(x) === 5) || ms[0]; else { const pc = await this.askPromotion(); if (!pc) return; m = ms.find(x => mPromo(x) === pc) || ms[0]; } }
    if (!(await this.acceptHuman(m))) return;
    if (this.net) this.net.send({ k: 'mv', m });
    await this.play(m);
  }
  async acceptHuman(m) { return true; }
  async askPromotion() {
    const col = this.pos.turn, r = await this.app.modal({ title: t('promoTitle'), html: `<div class="promo">${[5, 4, 3, 2].map(p => `<button class="pbtn" data-m="${p}"><span class="gl${col}">${GLYPH[p]}</span></button>`).join('')}</div>`, buttons: [], dismissible: true });
    return r ? +r : 0;
  }
  // ---------- playing a move ----------
  async play(m) {
    if (this.stopped) return; this.busy = true; this.deselect(); this.clearHint();
    const pos = this.pos, view = this.view, us = pos.turn, from = m & 63, to = (m >> 6) & 63, fl = m >> 15, promo = mPromo(m), san = pos.san(m);
    const capSq = (fl & F_EP) ? to + (us ? 8 : -8) : to, victim = (fl & F_CAP) ? pos.board[capSq] : 0; let rook = null;
    if (fl & F_CASTLE) { const short = (to & 7) === 6, bit = us * 2 + (short ? 0 : 1); rook = { from: pos.rookSq[bit], to: (us ? 56 : 0) + (short ? 5 : 3) }; }
    pos.make(m); this.moves.push(m); this.sans.push(san); this.victims.push(victim ? victim & 7 : 0); if (victim) { this.caps[us].push(victim & 7); stat('captures'); }
    if (this.clockOn) this.clock[us] += this.inc * (this.moves.length > 1 ? 1 : 0);
    const atomicCap = this.v.atomic && victim;
    if (rook) { sfx('castle'); await view.castleMove(from, to, rook.from, rook.to); }
    else { if (!victim) sfx('move'); await view.movePiece(from, to, { onMid: () => { if (victim) { sfx('capture'); vibrate(25); this.stage.shake(0.12, 0.2); if (!atomicCap) view.removePiece(capSq); } } }); }
    if (this.stopped) return;
    if (promo) { sfx('promote'); view.promote(to, promo); }
    if (atomicCap) { sfx('explosion'); view.explode(to, 1.3); vibrate(60); }
    this.reconcile(); view.setLast(from, to);
    this.busy = false; await this.afterMove(m);
  }
  reconcile() {
    const want = new Map(this.pos.pieces().map(p => [p.sq, p]));
    for (const [sq, m] of [...this.view.pieces]) { const w = want.get(sq); if (!w || w.type !== m.userData.type || w.color !== m.userData.color) { if (!w) this.view.removePiece(sq); } }
    this.view.syncTo(this.pos.pieces());
  }
  async afterMove(m) {
    if (this.stopped) return; const pos = this.pos, st = pos.status();
    this.view.setCheck(st.check ? pos.kingSq[pos.turn] : -1); if (st.check) { sfx('check'); this.say(t('check'), 'warn'); vibrate(40); }
    this.updateHud(); this.onMoveDone && this.onMoveDone(m, st);
    if (st.over) return this.finish(st);
    if (this.chaos && pos.turn === 0 && this.moves.length % 2 === 0 && Math.random() < 0.45) { await this.chaosEvent(); if (this.stopped) return; const s2 = pos.status(); if (s2.over) return this.finish(s2); }
    this.turnStart();
  }
  turnStart() {
    if (this.stopped || this.over) return; const pos = this.pos; this.legal = pos.legalMoves();
    if (this.opp === 'local') { this.view.flipView(pos.turn === 1); }
    if (this.fogOn) this.updateFog();
    if (this.ghost) this.ghostCycle();
    this.updateHud();
    if (this.opp === 'ai' && pos.turn !== this.human) this.thinkAI(); else if (this.opp === 'ai') this.say(t('yourTurn'));
  }
  // ---------- AI ----------
  aiState() { return this.chaos ? { fen0: this.pos.toFen(), v: this.v, moves: [], checks0: this.pos.checks } : { fen0: this.startFen, v: this.v, moves: this.moves, checks0: this.checks0 }; }
  async thinkAI() {
    if (this.thinking) return; this.thinking = true; this.thinkEl.hidden = false; const t0 = performance.now(), st = this.aiState();
    const r = await aiSearch(st, this.level, undefined); await sleep(Math.max(0, 500 - (performance.now() - t0)));
    this.thinking = false; this.thinkEl.hidden = true; if (this.stopped || this.over) return;
    const m = r && r.move; if (!m) { return this.finish({ over: true, winner: this.human, reason: 'stalemate' }); }
    await this.play(m);
  }
  async hint() {
    if (!this.canAct() || this.hintsLeft <= 0 || this.hinting) return; this.hinting = true; this.hintsLeft--; this.$('[data-g=hint] small').textContent = this.hintsLeft;
    const r = await aiSearch(this.aiState(), 9, 1400, { noRand: true }); this.hinting = false; if (!r || !r.move || this.stopped) return;
    this.clearHint(); const f = r.move & 63, to = mTo(r.move); this.view.mark(f, 'tgt'); this.view.mark(to, 'tgt'); this.hintSq = [f, to]; sfx('heal'); this.timers.push(setTimeout(() => this.clearHint(), 5000));
  }
  clearHint() { this.view.clearMarks('tgt'); this.hintSq = null; }
  undo() {
    if (this.busy || this.thinking || this.over || !this.moves.length) return; const n = this.opp === 'ai' ? (this.pos.turn === this.human ? 2 : 1) : 1;
    for (let i = 0; i < n && this.moves.length; i++) { this.pos.unmake(); this.moves.pop(); this.sans.pop(); const v = this.victims.pop(); if (v) { const side = this.pos.turn; this.caps[side].pop(); } }
    this.deselect(); this.clearHint(); this.view.syncTo(this.pos.pieces()); const lm = this.moves[this.moves.length - 1]; this.view.setLast(lm ? lm & 63 : -1, lm ? mTo(lm) : -1);
    this.view.setCheck(this.pos.inCheck() && !this.v.pseudo ? this.pos.kingSq[this.pos.turn] : -1); this.updateHud(); this.legal = this.pos.legalMoves(); sfx('click'); if (this.opp === 'local') this.view.flipView(this.pos.turn === 1);
  }
  // ---------- variants ----------
  visibleSet(c) {
    const pos = this.pos, set = new Set(); for (const p of pos.pieces()) if (p.color === c) set.add(p.sq);
    const t0 = pos.turn; pos.turn = c; const list = []; pos.gen(list); pos.turn = t0; for (const m of list) set.add((m >> 6) & 63); return set;
  }
  updateFog() { this.view.fogViewer = this.human; this.view.setFog(this.visibleSet(this.human)); }
  ghostCycle() { clearTimeout(this.gt); this.view.pg.visible = true; this.gt = setTimeout(() => { if (!this.over && !this.stopped) this.view.pg.visible = false; }, 2600); this.timers.push(this.gt); }
  peek() { this.view.pg.visible = true; clearTimeout(this.gt); this.gt = setTimeout(() => { if (!this.over && !this.stopped) this.view.pg.visible = false; }, 2000); this.timers.push(this.gt); }
  async chaosEvent() {
    const pos = this.pos, view = this.view, all = pos.pieces(), nk = all.filter(p => p.type !== 6), empt = []; for (let s = 0; s < 64; s++) if (!pos.board[s]) empt.push(s);
    const okSq = (type, s) => type !== 1 || ((s >> 3) > 0 && (s >> 3) < 7); const ev = pick(['meteor', 'teleport', 'quake', 'bless', 'plague', 'clone']); let done = false;
    const fix = (...sqs) => { for (const s of sqs) pos.castle &= pos.cmask[s]; pos.ep = -1; pos.rehash(); };
    if (ev === 'meteor' && nk.length) { const p = pick(nk); pos.rem(p.sq); fix(p.sq); sfx('explosion'); view.explode(p.sq, 1.2); done = true; }
    else if (ev === 'teleport' && nk.length) { const p = pick(nk), to = pick(empt.filter(s => okSq(p.type, s))); if (to != null) { const pc = pos.rem(p.sq); pos.put(to, pc); fix(p.sq, to); this.stage.ring(...Object.values(view.pos(p.sq)), { color: '#8a3dff' }); sfx('magic'); await view.movePiece(p.sq, to, { hop: true, dur: 0.7 }); done = true; } }
    else if (ev === 'quake') { const c = randi(2), mine = nk.filter(p => p.color === c); if (mine.length >= 2) { shuffle(mine); const [a, b] = mine; if (okSq(a.type, b.sq) && okSq(b.type, a.sq)) { const pa = pos.rem(a.sq), pb = pos.rem(b.sq); pos.put(b.sq, pa); pos.put(a.sq, pb); fix(a.sq, b.sq); this.stage.shake(0.5, 0.6); sfx('heavy'); done = true; } } }
    else if (ev === 'bless') { const ps = all.filter(p => p.type === 1); if (ps.length) { const p = pick(ps), nt = pick([2, 3]); pos.rem(p.sq); pos.put(p.sq, nt | (p.color << 3)); fix(p.sq); sfx('promote'); view.promote(p.sq, nt); done = true; } }
    else if (ev === 'plague') { const mat = [0, 0]; for (const p of all) mat[p.color] += VAL[p.type]; const c = mat[0] === mat[1] ? randi(2) : mat[0] > mat[1] ? 0 : 1, ps = all.filter(p => p.type === 1 && p.color === c); if (ps.length) { const p = pick(ps); pos.rem(p.sq); fix(p.sq); sfx('death'); view.removePiece(p.sq); done = true; } }
    else if (ev === 'clone') { const ps = all.filter(p => p.type === 2 || p.type === 3); shuffle(ps); for (const p of ps) { const adj = empt.filter(s => Math.abs((s & 7) - (p.sq & 7)) <= 1 && Math.abs((s >> 3) - (p.sq >> 3)) <= 1); if (adj.length) { const to = pick(adj); pos.put(to, p.type | (p.color << 3)); fix(to); sfx('magic'); view.addPiece(to, p.type, p.color, { pop: true }); done = true; break; } } }
    if (!done) return; this.say(t('ev.' + (ev === 'bless' ? 'bless' : ev)), 'chaos'); await sleep(1100); if (this.stopped) return; this.view.syncTo(pos.pieces()); this.view.setCheck(-1);
  }
  // ---------- net ----------
  bindNet() {
    const n = this.net; n.onMsg = (d) => { if (d.k === 'mv' && !this.over) { if (this.legal.includes(d.m) && this.pos.turn !== this.human) this.play(d.m); } else if (d.k === 'resign' && !this.over) this.finish({ over: true, winner: this.human, reason: 'resign' }); };
    n.onClose = () => { if (!this.over && !this.stopped) { this.finish({ over: true, winner: this.human, reason: 'disconnect' }, true); } };
  }
  // ---------- menu / end ----------
  async pauseMenu() {
    if (this.over || this.stopped || this.pausing) return; this.pausing = true; this.paused = true; const lan = this.opp === 'lan';
    const r = await this.app.modal({ title: t('paused'), html: '', buttons: [{ id: 'res', label: t('resumeG'), kind: 'primary' }, ...(I18N_HOW(this.howId()) ? [{ id: 'how', label: t('howto') }] : []), ...(lan || this.o.noRestart ? [] : [{ id: 'rst', label: t('restart') }]), { id: 'rsg', label: t('resign') }, { id: 'home', label: t('home') }] });
    this.pausing = false; this.paused = false; this.lastTick = performance.now();
    if (r === 'how') { this.paused = true; await this.app.howTo(this.howId()); this.paused = false; this.lastTick = performance.now(); }
    else if (r === 'rst') this.restart(); else if (r === 'home') this.app.exitMode();
    else if (r === 'rsg') { if (await this.app.confirm(t('resign.q'))) { if (this.net) this.net.send({ k: 'resign' }); const loser = this.opp === 'local' ? this.pos.turn : this.human; this.finish({ over: true, winner: loser ^ 1, reason: 'resign' }); } }
  }
  restart() { const o = { ...this.o }; if (o.color === 'r') o.color = 'r'; this.app.startMode(this.o.modeId || (this.vid === 'standard' ? 'classic' : this.vid), o); }
  async finish(st, quiet) {
    if (this.over) return; this.over = true; this.busy = false; this.thinking = false; this.thinkEl && (this.thinkEl.hidden = true); this.deselect(); if (this.fogOn) this.view.setFog(new Set(Array.from({ length: 64 }, (_, i) => i))); this.view.pg.visible = true;
    const win = st.winner, ranked = this.opp !== 'local', hw = ranked ? win === this.human : false, draw = win < 0; let coins = 0, xp = 0;
    if (ranked) {
      stat('games'); const lv = this.level, mult = this.vid === 'standard' ? 1 : 1.25;
      if (hw) { coins = Math.round((this.opp === 'ai' ? 18 + lv * 8 : 60) * mult); xp = 30 + (this.opp === 'ai' ? lv * 6 : 30); stat('wins'); if (this.vid !== 'standard') stat('win_variant'); if (this.vid === 'atomic') stat('win_atomic'); if (st.reason === 'checkmate') stat('checkmates'); }
      else if (draw) { coins = 10; xp = 12; } else { coins = 5; xp = 8; }
      if (this.noRewards) { coins = 0; xp = 0; } if (coins) addCoins(coins); if (xp) addXp(xp);
    }
    this.updateHud(); sfx(hw ? 'win' : draw ? 'draw' : ranked ? 'lose' : 'win'); vibrate(hw ? [60, 40, 60] : 80);
    if (hw) { this.stage.particles.emit({ x: 0, y: 2, z: 0, n: 160, speed: 7, up: 5, size: 0.3, life: 1.8, gravity: 5, c1: '#ffd36a', c2: '#ff5a8a', noShrink: true }); }
    this.say(draw ? t('draw') : (ranked ? (hw ? t('win') : t('lose')) : (win === 0 ? t('whiteWon') : t('blackWon'))), hw ? 'win' : draw ? '' : 'lose'); await sleep(quiet ? 200 : 1300); if (this.stopped) return;
    await this.showResult(st, hw, draw, ranked, coins, xp);
  }
  async showResult(st, hw, draw, ranked, coins, xp) {
    const title = draw ? '🤝 ' + t('draw') : ranked ? (hw ? '🏆 ' + t('win') : '💔 ' + t('lose')) : '🏁 ' + (st.winner === 0 ? t('whiteWon') : t('blackWon'));
    const btns = [...(this.opp === 'lan' || this.o.noRestart ? [] : [{ id: 'again', label: t('rematch'), kind: 'primary' }]), ...(this.resultExtra ? this.resultExtra(hw) : []), { id: 'home', label: t('home'), kind: this.opp === 'lan' ? 'primary' : '' }];
    const r = await this.app.modal({ title, html: `<p class="msg">${t('r.' + st.reason)}</p>${coins ? `<p class="reward">${t('earned')}: 🪙 ${coins} · ⭐ ${xp}</p>` : ''}`, buttons: btns, dismissible: false });
    if (this.stopped) return; if (r === 'again') this.restart(); else if (r && r !== 'home' && this.onResultAction) this.onResultAction(r); else this.app.exitMode();
  }
  stop() { this.stopped = true; this.timers.forEach(clearInterval); this.timers.forEach(clearTimeout); this.offs.forEach(f => f()); if (this.net) { this.net.onMsg = null; this.net.onClose = null; this.net.close && this.net.close(); } if (this.view) this.view.dispose(); }
}
const I18N_HOW = id => t('h.' + id) !== 'h.' + id;
export const chessImpl = { start: (a, o) => new ChessGame(a, o).start() };
