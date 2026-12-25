// Castle Siege: chess pieces as towers; each attacks the squares it could move to.
import * as THREE from 'three';
import { BoardView } from '../render/boardview.js';
import { createPiece, GLYPH } from '../render/pieces.js';
import { t, addStrings } from '../core/i18n.js';
import { S, save, addCoins, addXp, stat, hi } from '../core/save.js';
import { sfx, vibrate, music } from '../core/audio.js';
import { rand, randi, sleep, clamp } from '../core/util.js';
addStrings({
  'td.lives': 'جان قلعه', 'td.gold': 'طلا', 'td.wave': 'موج {n}', 'td.next': 'موج بعدی ▶', 'td.over': 'قلعه سقوط کرد', 'td.reached': 'تا موج {n} دووم آوردی', 'td.upg': 'ارتقا', 'td.sell': 'فروش', 'td.max': 'حداکثر', 'td.nogold': 'طلای کافی نیست', 'td.boss': 'باس: ملکه‌ی سیاه!', 'td.pick': 'یک مهره انتخاب کن و روی صفحه بزن',
  'h.td': 'محاصره‌ی قلعه::دشمن‌های سیاه از بالای صفحه می‌آن و می‌خوان به پایین صفحه برسن. با طلا مهره‌ها رو به‌عنوان برج بچین. هر مهره خونه‌هایی رو می‌زنه که طبق قانون شطرنج می‌تونه بهشون بره: پیاده جلو و دو مورب جلو، اسب خونه‌های L، فیل مورب، رخ مستقیم، وزیر هر دو و شاه همسایه‌ها.\nارتقا و فروش::روی برج‌ات بزن تا ارتقا یا بفروشی. با کشتن دشمن‌ها طلا می‌گیری. اگه ۱۵ جان تموم بشه می‌بازی. هر ۱۰ موج یک باس می‌آد.',
}, {
  'td.lives': 'Castle lives', 'td.gold': 'Gold', 'td.wave': 'Wave {n}', 'td.next': 'Next wave ▶', 'td.over': 'The castle has fallen', 'td.reached': 'You survived to wave {n}', 'td.upg': 'Upgrade', 'td.sell': 'Sell', 'td.max': 'MAX', 'td.nogold': 'Not enough gold', 'td.boss': 'Boss: the Black Queen!', 'td.pick': 'Pick a piece, then tap the board',
  'h.td': 'Castle Siege::Black enemies march from the top of the board to the bottom. Spend gold to place pieces as towers. Each piece hits the squares it could move to: pawns the square ahead and the two diagonals ahead, knights the L squares, bishops diagonals, rooks lines, queens both, kings neighbours.\nUpgrade & sell::Tap a tower to upgrade or sell it. Kills give gold. Lose all 15 lives and the castle falls. Every 10th wave brings a boss.',
});
const COLS = 7, ROWS = 10, TW = { 1: { cost: 25, dmg: 8, cd: 0.7, n: 1 }, 2: { cost: 60, dmg: 16, cd: 1.1, n: 2 }, 3: { cost: 70, dmg: 10, cd: 0.8, n: 2 }, 4: { cost: 95, dmg: 13, cd: 0.9, n: 3 }, 5: { cost: 230, dmg: 22, cd: 0.65, n: 4 }, 6: { cost: 150, dmg: 15, cd: 1.0, n: 2 } };
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
function attackSet(type, sq) {
  const f = sq % COLS, r = (sq / COLS) | 0, out = []; const add = (x, y) => { if (x >= 0 && y >= 0 && x < COLS && y < ROWS) out.push(y * COLS + x); };
  if (type === 1) { add(f, r + 1); add(f - 1, r + 1); add(f + 1, r + 1); } else if (type === 2) for (const [a, b] of KN) add(f + a, r + b); else if (type === 6) for (const [a, b] of D8) add(f + a, r + b);
  else { const dirs = type === 3 ? D8.slice(4) : type === 4 ? D8.slice(0, 4) : D8, len = type === 3 ? 3 : 4; for (const [a, b] of dirs) for (let k = 1; k <= len; k++) add(f + a * k, r + b * k); }
  return out;
}
class TD {
  constructor(a, o) { this.app = a; this.o = o; this.stopped = false; this.offs = []; this.towers = new Map(); this.en = []; this.wave = 0; this.lives = 15; this.gold = 130; this.sel = 2; this.queue = []; this.spT = 0; this.breakT = 6; this.phase = 'break'; this.over = false; this.coinsE = 0; }
  async start() {
    const a = this.app; this.view = new BoardView(a.stage, { cols: COLS, rows: ROWS, onTap: sq => this.onTap(sq) }); this.view.tgt.pitch = 1.05; music('battle'); this.buildHud(); this.offs.push(a.pushBack(() => this.menu()));
    this.offs.push(a.stage.addUpdater(dt => this.update(dt))); for (let c = 0; c < COLS; c++) { this.view.mark((ROWS - 1) * COLS + c, 'bad'); }
    await a.firstTimeHowTo('td'); this.refresh(); return this;
  }
  buildHud() {
    const hud = this.app.$hud; hud.className = 'ingame'; hud.innerHTML = `<div class="g-top"><div class="pl turn"><span class="av">🏰</span><span class="nm"><b class="tdw"></b><span class="cap tdi"></span></span></div></div><div class="g-banner" hidden></div><div class="g-side"><button class="gbtn" data-g="next">▶</button><button class="gbtn" data-g="view">🎥</button><button class="gbtn" data-g="menu">☰</button></div><div class="g-bot"><div class="td-pal">${[1, 2, 3, 4, 5, 6].map(i => `<button class="tdb" data-p="${i}"><span class="gl0">${GLYPH[i]}</span><small>🪙${TW[i].cost}</small></button>`).join('')}</div></div>`;
    hud.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { sfx('click'); this.sel = +b.dataset.p; this.refresh(); this.view.clearMarks('mark'); }));
    hud.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { sfx('click'); const g = b.dataset.g; if (g === 'menu') this.menu(); else if (g === 'next') { if (this.phase === 'break') this.breakT = 0; } else { this.vm = ((this.vm || 0) + 1) % 3; this.view.setView(['', 'top', 'low'][this.vm]); } }));
    this.banner = hud.querySelector('.g-banner');
  }
  say(txt, kind = '') { const b = this.banner; b.textContent = txt; b.className = 'g-banner ' + kind; b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(this.bt); this.bt = setTimeout(() => { b.hidden = true; }, 1600); }
  refresh() { this.app.$hud.querySelector('.tdw').textContent = t('td.wave', { n: Math.max(1, this.wave) }); this.app.$hud.querySelector('.tdi').innerHTML = `<em>❤ ${this.lives}</em><em>🪙 ${Math.floor(this.gold)}</em>`; this.app.$hud.querySelectorAll('[data-p]').forEach(b => { b.classList.toggle('on', +b.dataset.p === this.sel); b.classList.toggle('poor', TW[+b.dataset.p].cost > this.gold); }); }
  dmgOf(tw) { return TW[tw.type].dmg * (1 + 0.5 * (tw.lvl - 1)); }
  async onTap(sq) {
    if (this.over || this.busy) return; const tw = this.towers.get(sq), r = (sq / COLS) | 0;
    if (tw) { this.view.clearMarks('mark'); for (const s of attackSet(tw.type, sq)) this.view.mark(s, 'mark'); this.busy = true; const upc = Math.round(TW[tw.type].cost * 0.7 * tw.lvl), sell = Math.round(TW[tw.type].cost * 0.6 * tw.lvl); const res = await this.app.modal({ title: `${GLYPH[tw.type]} ${t('hero.' + tw.type)} · ${t('level')} ${tw.lvl}`, html: '', buttons: [...(tw.lvl < 4 ? [{ id: 'up', label: `${t('td.upg')} 🪙${upc}`, kind: 'primary' }] : [{ id: 'mx', label: t('td.max') }]), { id: 'sell', label: `${t('td.sell')} 🪙${sell}` }, { id: 'x', label: t('close') }] }); this.busy = false; this.view.clearMarks('mark');
      if (res === 'up') { if (this.gold >= upc) { this.gold -= upc; tw.lvl++; sfx('buy'); const p = this.view.pos(sq); this.app.stage.ring(p.x, 0, p.z, { color: '#ffd36a', r1: 1.8 }); } else this.app.toast(t('td.nogold'), 'bad'); } else if (res === 'sell') { this.gold += sell; this.towers.delete(sq); this.view.removePiece(sq, { fx: false }); sfx('coin'); } this.refresh(); return; }
    if (r >= ROWS - 1) return; const c = TW[this.sel].cost; if (this.gold < c) { sfx('error'); this.app.toast(t('td.nogold'), 'bad'); return; }
    this.gold -= c; this.towers.set(sq, { type: this.sel, lvl: 1, cdT: 0, set: new Set(attackSet(this.sel, sq)) }); this.view.addPiece(sq, this.sel, 0, { pop: true }); sfx('place'); this.refresh();
  }
  startWave() {
    this.wave++; this.phase = 'wave'; const w = this.wave, n = 4 + Math.round(w * 1.9), q = []; for (let i = 0; i < n; i++) { const r = Math.random(); q.push(w >= 5 && r < 0.2 ? 4 : w >= 3 && r < 0.4 ? 2 : 1); } if (w % 10 === 0) q.push(5); this.queue = q; this.say(t('td.wave', { n: w }) + (w % 10 === 0 ? ' · ' + t('td.boss') : ''), w % 10 === 0 ? 'warn' : ''); sfx('boss'); this.refresh();
  }
  spawn(type) {
    const w = this.wave, hpBase = { 1: 22, 2: 15, 4: 90, 5: 650 }[type], hp = hpBase * (1 + w * 0.22), sp = { 1: 0.8, 2: 1.5, 4: 0.5, 5: 0.42 }[type] * (1 + Math.min(0.5, w * 0.012));
    const m = createPiece(type, 1, S.eq.set, 1, 0); m.scale.setScalar(type === 5 ? 0.95 : 0.62); const lane = randi(COLS), bar = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.09), new THREE.MeshBasicMaterial({ color: '#ff4a3a', toneMapped: false })); bar.position.y = type === 5 ? 1.7 : 1.15; m.add(bar); m.userData.shared = false;
    this.view.pg.add(m); const e = { type, lane, y: ROWS - 0.5, hp, maxHp: hp, sp, m, bar, gold: { 1: 5, 2: 6, 4: 14, 5: 90 }[type] * (1 + w * 0.04), cost: type === 5 ? 6 : 1 }; this.en.push(e); const p = this.view.pos(((ROWS - 1) * COLS) + lane); m.position.set(p.x, 0, p.z);
  }
  update(dt) {
    if (this.over || this.paused) return;
    if (this.phase === 'break') { this.breakT -= dt; if (this.breakT <= 0) this.startWave(); } else { this.spT -= dt; if (this.queue.length && this.spT <= 0) { this.spT = Math.max(0.45, 1.2 - this.wave * 0.025); this.spawn(this.queue.shift()); } if (!this.queue.length && !this.en.length) { stat('td_waves'); const g = 25 + this.wave * 5; this.gold += g; this.coinsE += 6 + this.wave; addCoins(6 + this.wave); this.phase = 'break'; this.breakT = 7; sfx('win'); this.refresh(); } }
    const cam = this.app.stage.camera;
    for (let i = this.en.length - 1; i >= 0; i--) {
      const e = this.en[i]; e.y -= e.sp * dt; const p = this.view.pos(clamp(Math.round(e.y), 0, ROWS - 1) * COLS + e.lane), z0 = this.view.pos(e.lane).z - 0; e.m.position.x = p.x; e.m.position.z = (ROWS - 1) / 2 - e.y; e.bar.scale.x = Math.max(0.02, e.hp / e.maxHp); e.bar.lookAt(cam.position);
      if (e.y < -0.45) { this.lives -= e.cost; this.removeEn(i); sfx('hurt'); this.app.stage.shake(0.25, 0.3); vibrate(40); this.refresh(); if (this.lives <= 0) return this.finish(); }
    }
    for (const [sq, tw] of this.towers) {
      tw.cdT -= dt; if (tw.cdT > 0) continue; const hits = this.en.filter(e => tw.set.has(clamp(Math.round(e.y), 0, ROWS - 1) * COLS + e.lane)).sort((a, b) => a.y - b.y).slice(0, TW[tw.type].n + (tw.lvl > 2 ? 1 : 0));
      if (!hits.length) continue; tw.cdT = TW[tw.type].cd / (1 + 0.12 * (tw.lvl - 1)); const tp = this.view.pos(sq), d = this.dmgOf(tw); sfx('shoot');
      for (const e of hits) { e.hp -= d; const ep = e.m.position; this.app.stage.beam(new THREE.Vector3(tp.x, 1.1, tp.z), new THREE.Vector3(ep.x, 0.7, ep.z), { color: '#ffd36a', w: 0.06, dur: 0.15 }); this.app.stage.burst(ep.x, 0.7, ep.z, { n: 3, speed: 2, size: 0.2, life: 0.3, c1: '#ffe9a0', c2: '#ff9a4a', gravity: 4 }); if (e.hp <= 0) { this.gold += e.gold; this.refresh(); this.app.stage.captureFx(ep.x, 0.4, ep.z, S.eq.fx); sfx('capture'); const k = this.en.indexOf(e); if (k >= 0) this.removeEn(k); } }
    }
  }
  removeEn(i) { const e = this.en[i]; this.view.pg.remove(e.m); this.en.splice(i, 1); }
  async finish() {
    if (this.over) return; this.over = true; const w = Math.max(0, this.wave - (this.phase === 'wave' ? 1 : 0)); S.prog.td.best = Math.max(S.prog.td.best || 0, this.wave); stat('games'); addXp(10 + w * 5); save(); sfx('lose'); this.say(t('td.over'), 'lose'); await sleep(2200); if (this.stopped) return;
    const r = await this.app.modal({ title: '🏰 ' + t('td.over'), html: `<p class="msg">${t('td.reached', { n: this.wave })}</p><p class="reward">${t('best')}: ${S.prog.td.best} · 🪙 ${this.coinsE}</p>`, buttons: [{ id: 'again', label: t('rematch'), kind: 'primary' }, { id: 'home', label: t('home') }], dismissible: false }); if (this.stopped) return; if (r === 'again') this.app.startMode('td', this.o); else this.app.exitMode();
  }
  async menu() { if (this.pausing || this.stopped) return; this.pausing = true; this.paused = true; const r = await this.app.modal({ title: t('paused'), html: '', buttons: [{ id: 'res', label: t('resumeG'), kind: 'primary' }, { id: 'how', label: t('howto') }, { id: 'home', label: t('home') }] }); if (r === 'how') await this.app.howTo('td'); this.pausing = false; this.paused = false; if (r === 'home') this.app.exitMode(); }
  stop() { this.stopped = true; this.offs.forEach(f => f()); if (this.view) this.view.dispose(); }
}
export const tdImpl = { start: (a, o) => new TD(a, o).start() };
