// Mate puzzles: 100 verified "mate in 1/2/3" levels.
import { Position } from '../engine/chess.js';
import { mateMoves, bestDefense } from '../engine/ai.js';
import { ChessGame } from './chessgame.js';
import { t, addStrings } from '../core/i18n.js';
import { S, save, addCoins, addXp, stat } from '../core/save.js';
import { sfx } from '../core/audio.js';
import { sleep } from '../core/util.js';
import { app, SCREENS, ACT, IMPL } from '../ui/app.js';
import PUZ from '../data/puzzles.json';
addStrings({
  'mate.title': 'معمای مات', 'mate.prog': 'مرحله‌ی حل‌شده: {n} از {m}', 'mate.in': 'سفید شروع می‌کنه و در {n} حرکت مات می‌کنه', 'mate.wrong': 'این حرکت مات اجباری نمی‌ده؛ دوباره فکر کن', 'mate.solved': 'حل شد!', 'mate.opp': 'معما', 'mate.next': 'مرحله‌ی بعد', 'mate.list': 'لیست مرحله‌ها', 'mate.cont': 'ادامه از مرحله‌ی {n}', 'mate.stars': 'ستاره‌ها',
  'h.mate': 'معمای مات::سفید به‌نوبت حرکت می‌کنه و باید در تعداد حرکت مشخص‌شده حریف رو مات کنه. هر حرکتی که مات اجباری نیاورد قبول نمی‌شه.\nراهنما::دکمه‌ی 💡 مهره‌ی درست رو نشون می‌ده؛ ولی ستاره‌ی مرحله رو کم می‌کنه. ۳ ستاره یعنی بدون اشتباه و بدون راهنما.',
}, {
  'mate.title': 'Mate Puzzles', 'mate.prog': 'Solved: {n} of {m}', 'mate.in': 'White to move and mate in {n}', 'mate.wrong': 'That does not force mate. Think again', 'mate.solved': 'Solved!', 'mate.opp': 'Puzzle', 'mate.next': 'Next level', 'mate.list': 'Level list', 'mate.cont': 'Continue from level {n}', 'mate.stars': 'Stars',
  'h.mate': 'Mate puzzles::White moves and must checkmate in the given number of moves. Any move that does not force mate is rejected.\nHints::The 💡 button shows the right piece but costs a star. 3 stars means no mistakes and no hints.',
});
const stars = i => (S.prog.mateStars && S.prog.mateStars[i]) || 0;
SCREENS.mate = () => {
  const done = S.prog.mate, cur = Math.min(done, PUZ.length - 1);
  return `<header class="topbar"><button class="btn" data-act="go" data-to="modes">‹ ${t('back')}</button><div class="wallet"><span class="pill">🪙 <b class="js-coins"></b></span><span class="pill">💎 <b class="js-gems"></b></span></div></header>
  <div class="body"><h2 class="ptitle">🧩 ${t('mate.title')}</h2><p class="mdesc">${t('mate.prog', { n: done, m: PUZ.length })}</p>
  <button class="cta" data-act="mate" data-i="${cur}"><span class="cta-ic">▶</span><span class="cta-t"><b>${t('mate.cont', { n: cur + 1 })}</b><small>${t('mate.in', { n: PUZ[cur].n })}</small></span></button>
  <div class="lvgrid">${PUZ.map((p, i) => `<button class="lv ${i < done ? 'done' : i === done ? 'cur' : 'lock'}" data-act="mate" data-i="${i}"><b>${i + 1}</b><small>${i < done ? '★'.repeat(stars(i)) + '☆'.repeat(3 - stars(i)) : 'M' + p.n}</small></button>`).join('')}</div></div>`;
};
ACT.mate = d => app.startMode('mate', { level: +d.i });
class PuzzleGame extends ChessGame {
  constructor(a, o) { super(a, o); this.idx = o.level; this.pz = PUZ[o.level]; this.noUndo = true; this.noRewards = true; this.mistakes = 0; this.hinted = false; this.hintsLeft = 99; }
  async start() { this.o.setup = { pos: Position.fromFen(this.pz.f), fen: this.pz.f, v: {} }; this.o.opp = 'ai'; this.o.color = '0'; this.o.time = 0; this.o.variant = 'standard'; return super.start(); }
  howId() { return 'mate'; }
  names() { return [t('you'), `${t('mate.opp')} ${this.idx + 1}`, '🙂', '🧩']; }
  extraHud() { return `<div class="g-goal">♔ ${t('mate.in', { n: this.pz.n })}</div>`; }
  sideButtons() { return [['hint', '💡', t('hintsLeft')], ['flip', '🔄', t('flip')], ['view', '🎥', t('view')], ['menu', '☰', t('menu')]]; }
  afterSetup() { this.remaining = this.pz.n; this.say(t('mate.in', { n: this.pz.n }), 'win'); }
  turnStart() {
    if (this.over || this.stopped) return; this.legal = this.pos.legalMoves(); this.updateHud();
    if (this.pos.turn === 0) this.good = new Set(mateMoves(this.pos, this.remaining)); else this.defend();
  }
  async acceptHuman(m) {
    if (this.good && this.good.has(m)) { this.remaining--; return true; }
    this.mistakes++; sfx('error'); this.say(t('mate.wrong'), 'warn'); this.deselect(); return false;
  }
  async defend() { await sleep(650); if (this.stopped || this.over) return; const m = bestDefense(this.pos, this.remaining + 1); await this.play(m); }
  async hint() { if (this.busy || this.over || !this.good) return; this.hinted = true; this.clearHint(); const m = [...this.good][0], f = m & 63; this.view.mark(f, 'tgt'); this.view.mark((m >> 6) & 63, 'tgt'); sfx('heal'); this.timers.push(setTimeout(() => this.clearHint(), 4000)); }
  async finish(st) {
    if (this.over) return; this.over = true; this.updateHud(); this.deselect();
    if (st.winner !== 0) return this.app.exitMode();
    const s = this.hinted || this.mistakes > 2 ? 1 : this.mistakes > 0 ? 2 : 3, first = this.idx >= S.prog.mate; S.prog.mateStars = S.prog.mateStars || {}; S.prog.mateStars[this.idx] = Math.max(stars(this.idx), s);
    if (first) S.prog.mate = this.idx + 1; const coins = Math.round((12 + this.pz.n * 10 + s * 6) * (first ? 1 : 0.2)); addCoins(coins); addXp(first ? 10 + this.pz.n * 8 : 3); stat('puzzles'); save();
    sfx('win'); this.say('✔ ' + t('mate.solved'), 'win'); await sleep(1200); if (this.stopped) return;
    const last = this.idx >= PUZ.length - 1;
    const r = await this.app.modal({ title: '🏆 ' + t('mate.solved'), html: `<p class="msg" style="font-size:34px;letter-spacing:6px">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p><p class="reward">🪙 ${coins}</p>`, buttons: [...(last ? [] : [{ id: 'next', label: t('mate.next'), kind: 'primary' }]), { id: 'again', label: t('retry') }, { id: 'list', label: t('mate.list') }], dismissible: false });
    if (this.stopped) return; if (r === 'next') this.app.startMode('mate', { level: this.idx + 1 }); else if (r === 'again') this.app.startMode('mate', { level: this.idx }); else { this.app.exitMode(); this.app.go('mate'); }
  }
}
export const puzzleImpl = { menu: a => { a.go('mate'); }, start: (a, o) => new PuzzleGame(a, o).start() };
