// Royal Gambit: a chess roguelike. Grow an army, collect relics, beat bigger and bigger enemy armies (king capture rules).
import { Position } from '../engine/chess.js';
import { ChessGame } from './chessgame.js';
import { t, addStrings } from '../core/i18n.js';
import { S, save, addCoins, addXp, stat } from '../core/save.js';
import { sfx, music } from '../core/audio.js';
import { randi, rand, pick, shuffle, sleep, esc } from '../core/util.js';
import { GLYPH } from '../render/pieces.js';
addStrings({
  'rg.title': 'گمبیت: سفر سلطنتی', 'rg.floor': 'طبقه {n}', 'rg.new': 'سفر تازه', 'rg.cont': 'ادامه‌ی سفر (طبقه {n})', 'rg.best': 'بهترین طبقه: {n}', 'rg.army': 'ارتش تو', 'rg.relics': 'یادگاری‌ها', 'rg.gold': 'طلا', 'rg.reward': 'یک پاداش انتخاب کن', 'rg.add': 'استخدام {p}', 'rg.upgrade': 'ارتقا: {a} ← {b}', 'rg.relic': 'یادگاری: {n}', 'rg.goldr': '+{n} طلا', 'rg.shop': 'بازار', 'rg.buy': 'خرید', 'rg.leave': 'ادامه‌ی سفر', 'rg.boss': 'نبرد باس!', 'rg.fall': 'سفرت تموم شد', 'rg.reached': 'تا طبقه‌ی {n} پیش رفتی', 'rg.full': 'ارتش پره', 'rg.foe': 'ارتش دشمن', 'rg.noUndo': 'برگشت یک‌بار مصرف',
  'rl.pawns.n': 'تقویتی‌ها', 'rl.pawns.d': 'در هر نبرد ۲ پیاده‌ی اضافه', 'rl.cav.n': 'سواره‌نظام', 'rl.cav.d': 'در هر نبرد یک اسب اضافه', 'rl.vet.n': 'کهنه‌سربازها', 'rl.vet.d': 'پیاده‌هات یک خونه جلوتر شروع می‌کنن', 'rl.favor.n': 'لطف ملکه', 'rl.favor.d': 'پیاده در ردیف ششم وزیر می‌شه', 'rl.greed.n': 'تب طلا', 'rl.greed.d': '۵۰٪ طلای بیشتر', 'rl.wind.n': 'نفس دوباره', 'rl.wind.d': 'در هر نبرد یک بار می‌تونی حرکت رو برگردونی', 'rl.shield.n': 'نگهبان سلطنتی', 'rl.shield.d': 'هوش دشمن یک سطح ضعیف‌تر می‌شه', 'rl.bishop.n': 'فیل متبرک', 'rl.bishop.d': 'در هر نبرد یک فیل اضافه',
  'h.rogue': 'ماجرا::با یک ارتش کوچک شروع می‌کنی و با ارتش‌های بزرگ‌تر دشمن می‌جنگی. قانون: کیش وجود نداره؛ شاه دشمن رو بگیر تا برنده بشی (شاه خودت هم گرفته می‌شه!).\nپاداش‌ها::بعد از هر پیروزی طلا می‌گیری و یکی از سه پاداش رو انتخاب می‌کنی: مهره‌ی جدید، ارتقا، یا یادگاری. در بازار می‌تونی مهره بخری.\nباس::هر ۴ طبقه یک باس با ارتش بزرگ می‌آد. اگه شاه رو از دست بدی سفر تموم می‌شه.',
}, {
  'rg.title': 'Royal Gambit', 'rg.floor': 'Floor {n}', 'rg.new': 'New run', 'rg.cont': 'Continue run (floor {n})', 'rg.best': 'Best floor: {n}', 'rg.army': 'Your army', 'rg.relics': 'Relics', 'rg.gold': 'Gold', 'rg.reward': 'Choose a reward', 'rg.add': 'Recruit {p}', 'rg.upgrade': 'Upgrade: {a} → {b}', 'rg.relic': 'Relic: {n}', 'rg.goldr': '+{n} gold', 'rg.shop': 'Market', 'rg.buy': 'Buy', 'rg.leave': 'Continue the run', 'rg.boss': 'Boss battle!', 'rg.fall': 'Your run has ended', 'rg.reached': 'You reached floor {n}', 'rg.full': 'Army is full', 'rg.foe': 'Enemy army', 'rg.noUndo': 'One-time undo',
  'rl.pawns.n': 'Reinforcements', 'rl.pawns.d': '+2 pawns each battle', 'rl.cav.n': 'Cavalry', 'rl.cav.d': '+1 knight each battle', 'rl.vet.n': 'Veterans', 'rl.vet.d': 'Your pawns start one rank ahead', 'rl.favor.n': "Queen's Favor", 'rl.favor.d': 'Pawns promote on the 6th rank', 'rl.greed.n': 'Gold Fever', 'rl.greed.d': '+50% gold', 'rl.wind.n': 'Second Wind', 'rl.wind.d': 'Undo one move per battle', 'rl.shield.n': 'Royal Guard', 'rl.shield.d': 'Enemy AI plays one level weaker', 'rl.bishop.n': 'Blessed Bishop', 'rl.bishop.d': '+1 bishop each battle',
  'h.rogue': 'The run::You start with a small army and fight ever bigger enemy armies. Rules: no check; capture the enemy king to win (yours can be captured too!).\nRewards::After each victory you earn gold and pick one of three rewards: a new piece, an upgrade or a relic. Buy more pieces in the market.\nBosses::Every 4th floor brings a boss with a large army. Lose your king and the run ends.',
});
const L = ['', 'P', 'N', 'B', 'R', 'Q', 'K'], VAL = { 1: 1, 2: 3, 3: 3, 4: 5, 5: 9 }, PRICE = { 1: 30, 2: 75, 3: 75, 4: 120, 5: 220 };
const RELICS = ['pawns', 'cav', 'vet', 'favor', 'greed', 'wind', 'shield', 'bishop'];
const newRun = () => ({ floor: 1, gold: 40, army: [6, 1, 1, 1, 1, 2, 3], relics: [] });
function genEnemy(floor) {
  const boss = floor % 4 === 0; let budget = 6 + floor * 2.4 + (boss ? 7 : 0); const list = [6]; const pool = [[1, 4], [2, 2], [3, 2]]; if (floor >= 3) pool.push([4, 1.3]); if (floor >= 6) pool.push([5, 0.6]);
  const tot = pool.reduce((s, p) => s + p[1], 0); if (boss) { list.push(5); budget -= 9; } let guard = 0;
  while (budget >= 1 && list.length < 16 && guard++ < 60) { let r = Math.random() * tot, ty = 1; for (const p of pool) { r -= p[1]; if (r <= 0) { ty = p[0]; break; } } if (VAL[ty] <= budget) { list.push(ty); budget -= VAL[ty]; } else if (budget < 3) { list.push(1); budget -= 1; } }
  return list;
}
function buildFen(army, enemy, relics) {
  const b = Array(64).fill(''); const mine = army.filter(x => x !== 6).slice(); if (relics.includes('pawns')) mine.push(1, 1); if (relics.includes('cav')) mine.push(2); if (relics.includes('bishop')) mine.push(3);
  const place = (list, rows, cols, color, ch) => { const free = []; for (const r of rows) for (const c of cols) free.push(r * 8 + c); return free; };
  const put = (side, king, list) => {
    const pr = side === 0 ? [1, 2, 3] : [6, 5, 4], br = side === 0 ? [0, 1, 2] : [7, 6, 5], pawnRows = relics.includes('vet') && side === 0 ? [2, 3] : pr, kc = side === 0 ? 4 : (Math.random() < 0.5 ? 3 : 4); b[br[0] * 8 + kc] = side === 0 ? 'K' : 'k';
    const backCols = [3, 5, 2, 6, 1, 7, 0, 4].filter(c => c !== kc || false), pcols = [3, 4, 2, 5, 1, 6, 0, 7];
    for (const ty of list.filter(x => x !== 1)) { let done = false; for (const r of br) { for (const c of backCols) { if (!b[r * 8 + c]) { b[r * 8 + c] = side === 0 ? L[ty] : L[ty].toLowerCase(); done = true; break; } } if (done) break; } }
    for (const ty of list.filter(x => x === 1)) { let done = false; for (const r of pawnRows) { for (const c of pcols) { if (!b[r * 8 + c]) { b[r * 8 + c] = side === 0 ? 'P' : 'p'; done = true; break; } } if (done) break; } }
  };
  put(0, 6, mine); put(1, 6, enemy.filter(x => x !== 6)); let fen = ''; for (let r = 7; r >= 0; r--) { let e = 0; for (let f = 0; f < 8; f++) { const c = b[r * 8 + f]; if (!c) e++; else { if (e) { fen += e; e = 0; } fen += c; } } if (e) fen += e; if (r) fen += '/'; } return fen + ' w - - 0 1';
}
class RogueBattle extends ChessGame {
  constructor(a, o) { super(a, { ...o, opp: 'ai', color: '0', time: 0, variant: 'standard', modeId: 'rogue', noRestart: true }); this.run = o.run; this.noUndo = true; this.noHint = true; this.noRewards = true; this.windLeft = this.run.relics.includes('wind') ? 1 : 0; }
  async start() {
    const run = this.run, enemy = genEnemy(run.floor); this.enemyArmy = enemy; const fen = buildFen(run.army, enemy, run.relics), v = { pseudo: true, promoRank: [run.relics.includes('favor') ? 5 : 7, 0] };
    this.o.setup = { pos: Position.fromFen(fen, v), fen, v }; this.level = Math.max(1, Math.min(10, 1 + Math.floor(run.floor * 0.9) + (run.floor % 4 === 0 ? 1 : 0) - (run.relics.includes('shield') ? 1 : 0)));
    return super.start();
  }
  howId() { return 'rogue'; }
  names() { return [t('you'), t('rg.foe') + ' · ' + t('rg.floor', { n: this.run.floor }), '🙂', this.run.floor % 4 === 0 ? '👹' : '🤖']; }
  sideButtons() { const b = []; if (this.windLeft) b.push(['undo', '↩️<small>1</small>', t('rg.noUndo')]); b.push(['flip', '🔄', t('flip')], ['view', '🎥', t('view')], ['menu', '☰', t('menu')]); return b; }
  undo() { if (!this.windLeft || this.busy || this.thinking) return; const n = this.moves.length; super.undo(); if (this.moves.length < n) { this.windLeft = 0; const bt = this.$('[data-g=undo]'); if (bt) bt.remove(); } }
  afterSetup() { if (this.run.floor % 4 === 0) this.say(t('rg.boss'), 'warn'); }
  async finish(st) {
    if (this.over) return; this.over = true; this.thinking = false; this.deselect(); const win = st.winner === 0, run = this.run; sfx(win ? 'win' : 'lose'); this.say(win ? t('win') : t('lose'), win ? 'win' : 'lose'); await sleep(1400); if (this.stopped) return;
    if (!win) { const coins = run.floor * 22, best = Math.max(S.prog.rogue.best || 0, run.floor); S.prog.rogue.best = best; S.prog.rogue.run = null; addCoins(coins); addXp(15 + run.floor * 6); stat('games'); save(); await this.app.modal({ title: '💀 ' + t('rg.fall'), html: `<p class="msg">${t('rg.reached', { n: run.floor })}</p><p class="reward">🪙 ${coins}</p>`, buttons: [{ id: 'ok', label: t('home'), kind: 'primary' }], dismissible: false }); if (!this.stopped) this.app.exitMode(); return; }
    stat('rogue_floors'); if (run.floor % 4 === 0) stat('rogue_bosses'); const g = Math.round((25 + run.floor * 9) * (run.relics.includes('greed') ? 1.5 : 1)); run.gold += g; addCoins(10 + run.floor * 3); addXp(25 + run.floor * 8); run.floor++; S.prog.rogue.best = Math.max(S.prog.rogue.best || 0, run.floor - 1); save();
    await this.reward(g); if (this.stopped) return; await this.shop(); if (this.stopped) return; S.prog.rogue.run = run; save(); this.app.startMode('rogue', { run });
  }
  async reward(g) {
    const run = this.run, cards = [], nonK = run.army.filter(x => x !== 6).length; const tp = pick([2, 3, 4, 2, 3, 1, 5].filter(x => x !== 5 || run.floor > 4));
    if (nonK < 15) cards.push({ id: 'add', txt: t('rg.add', { p: GLYPH[tp] + ' ' + t('hero.' + tp) }), f: () => run.army.push(tp) });
    const ups = run.army.map((x, i) => [x, i]).filter(([x]) => x >= 1 && x <= 4); if (ups.length) { const [x, i] = pick(ups), y = x === 1 ? pick([2, 3]) : x === 4 ? 5 : 4; cards.push({ id: 'up', txt: t('rg.upgrade', { a: GLYPH[x], b: GLYPH[y] }), f: () => { run.army[i] = y; } }); }
    const rel = RELICS.filter(r => !run.relics.includes(r)); if (rel.length) { const r = pick(rel); cards.push({ id: 'rel', txt: `🏺 ${t('rg.relic', { n: t('rl.' + r + '.n') })}<br><small>${t('rl.' + r + '.d')}</small>`, f: () => run.relics.push(r) }); }
    cards.push({ id: 'gold', txt: t('rg.goldr', { n: 60 + run.floor * 10 }), f: () => { run.gold += 60 + run.floor * 10; } });
    const sh = shuffle(cards.slice()).slice(0, 3); const r = await this.app.modal({ title: '🎁 ' + t('rg.reward'), html: `<p class="mdesc">${t('rg.gold')}: 🪙 +${g}</p><div class="cards">${sh.map((c, i) => `<button class="rcard" data-m="c${i}">${c.txt}</button>`).join('')}</div>`, buttons: [], dismissible: false }); const c = sh[+String(r).slice(1)] || sh[0]; if (c) c.f(); sfx('buy'); save();
  }
  async shop() {
    const run = this.run;
    for (;;) {
      const r = await this.app.modal({ title: '🏪 ' + t('rg.shop'), html: `<p class="msg">🪙 ${run.gold} · ${t('rg.army')}: ${run.army.map(x => GLYPH[x]).join(' ')}</p><div class="cards">${[1, 2, 3, 4, 5].map(ty => `<button class="rcard" data-m="b${ty}" ${run.gold >= PRICE[ty] && run.army.length < 16 ? '' : 'disabled'}><span class="gl0" style="font-size:30px">${GLYPH[ty]}</span> ${t('hero.' + ty)}<br><small>🪙 ${PRICE[ty]}</small></button>`).join('')}</div>`, buttons: [{ id: 'go', label: t('rg.leave'), kind: 'primary' }], dismissible: false });
      if (r && r.startsWith('b')) { const ty = +r.slice(1); if (run.gold >= PRICE[ty]) { run.gold -= PRICE[ty]; run.army.push(ty); sfx('buy'); } continue; } break;
    }
  }
}
export const rogueImpl = {
  async menu(app) {
    const rg = S.prog.rogue, run = rg.run;
    const r = await app.modal({ title: '🗡️ ' + t('rg.title'), html: `<p class="mdesc">${t('m.rogue.d')}</p><p class="msg">${t('rg.best', { n: rg.best || 0 })}</p>${run ? `<p class="msg">${t('rg.army')}: ${run.army.map(x => GLYPH[x]).join(' ')} · 🪙 ${run.gold}</p>` : ''}`, buttons: [...(run ? [{ id: 'cont', label: t('rg.cont', { n: run.floor }), kind: 'primary' }] : []), { id: 'new', label: t('rg.new'), kind: run ? '' : 'primary' }, { id: 'how', label: t('howto') }, { id: 'x', label: t('back') }] });
    if (r === 'how') { await app.howTo('rogue'); return this.menu(app); } if (r === 'cont') app.startMode('rogue', { run }); else if (r === 'new') { const nr = newRun(); rg.run = nr; save(); app.startMode('rogue', { run: nr }); }
  },
  start: (a, o) => new RogueBattle(a, o).start(),
};
