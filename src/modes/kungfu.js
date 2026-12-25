// Kung-Fu Chess: real-time chess. No turns; every piece has a cooldown after it moves. First king capture wins.
import * as THREE from 'three';
import { Position, F_CAP, F_EP, mPromo } from '../engine/chess.js';
import { BoardView } from '../render/boardview.js';
import { t, addStrings } from '../core/i18n.js';
import { S, addCoins, addXp, stat } from '../core/save.js';
import { sfx, vibrate } from '../core/audio.js';
import { sleep, rand, esc, randi } from '../core/util.js';
import { GLYPH } from '../render/pieces.js';
addStrings({
  'kf.hint': 'بدون نوبت! هر مهره‌ای که خنک شده رو حرکت بده', 'kf.cool': 'در حال خنک‌شدن', 'kf.opp': 'حریف', 'r.kfking': 'شاه گرفته شد',
  'h.kungfu': 'بدون نوبت::هر دو طرف همزمان بازی می‌کنن! هر مهره‌ی آماده (بدون دایره‌ی نارنجی) رو انتخاب کن و حرکتش بده.\nخنک‌شدن::بعد از هر حرکت اون مهره چند ثانیه قفل می‌شه (پیاده سریع‌تر، وزیر کندتر).\nهدف::کیش و مات وجود نداره. شاه حریف رو بگیر! پیاده در خونه‌ی آخر خودکار وزیر می‌شه و قلعه‌رفتن وجود نداره.\nدو نفره روی یک گوشی::هر بازیکن فقط مهره‌های رنگ خودش رو لمس کنه.',
}, {
  'kf.hint': 'No turns! Move any piece that has cooled down', 'kf.cool': 'Cooling down', 'kf.opp': 'Opponent', 'r.kfking': 'King captured',
  'h.kungfu': 'No turns::Both sides play at the same time! Select any ready piece (no orange disc) and move it.\nCooldown::After a move the piece is locked for a few seconds (pawns fast, queens slow).\nGoal::No check or checkmate. Capture the enemy king! Pawns auto-promote to queens; there is no castling.\nTwo players, one phone::Each player touches only their own color.',
});
const COOL = [0, 2.0, 2.6, 2.8, 3.2, 3.6, 2.4], VK = [0, 1, 3, 3, 5, 9, 100];
const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1';
export class KungFu {
  constructor(a, o) { this.app = a; this.o = o; this.stopped = false; this.over = false; this.timers = []; this.offs = []; this.cdm = new Map(); this.sel = [-1, -1]; this.selAt = [0, 0]; }
  async start() {
    const a = this.app, o = this.o; this.opp = o.opp || 'ai'; this.net = o.net || null; this.level = o.level || 3;
    this.human = this.opp === 'ai' ? (o.color === 'r' || o.color == null ? 0 : +o.color) : this.opp === 'lan' ? this.net.myColor : -1;
    this.pos = Position.fromFen(FEN, { pseudo: true }); this.cd = new Float32Array(64);
    this.view = new BoardView(a.stage, { onTap: sq => this.onTap(sq) }); this.view.setPieces(this.pos.pieces());
    const pov = this.human === 1 ? 1 : 0; this.view.flipView(pov === 1); this.view.cam.yaw = (pov === 1 ? Math.PI : 0) + 0.5;
    this.buildHud(); this.offs.push(a.pushBack(() => this.menu()));
    if (this.net) { this.net.onMsg = d => this.onNet(d); this.net.onClose = () => { if (!this.over && !this.stopped) this.end(this.human, 'disconnect'); }; }
    this.cdMat = () => new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
    this.offs.push(a.stage.addUpdater(dt => this.update(dt)));
    await a.firstTimeHowTo('kungfu'); if (this.stopped) return this; this.aiT = 2.2; this.running = true; return this;
  }
  buildHud() {
    const hud = this.app.$hud; hud.className = 'ingame'; const me = this.human === 1 ? 1 : 0, nm = this.names();
    hud.innerHTML = `<div class="g-top"><div class="pl"><span class="av">${this.opp === 'ai' ? '🤖' : '🧑'}</span><span class="nm"><b>${esc(nm[me ^ 1])}</b></span></div></div><div class="g-banner" hidden></div><div class="g-goal">⚡ ${t('kf.hint')}</div>
    <div class="g-side"><button class="gbtn" data-g="flip">🔄</button><button class="gbtn" data-g="menu">☰</button></div><div class="g-bot"><div class="pl turn"><span class="av">🙂</span><span class="nm"><b>${esc(nm[me])}</b></span></div></div>`;
    hud.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { sfx('click'); if (b.dataset.g === 'menu') this.menu(); else this.view.tgt.yaw += Math.PI; })); this.banner = hud.querySelector('.g-banner');
  }
  names() { if (this.opp === 'ai') return this.human === 1 ? [t('cpu', { n: this.level }), t('you')] : [t('you'), t('cpu', { n: this.level })]; if (this.opp === 'lan') return this.human === 0 ? [this.net.myName, this.net.theirName] : [this.net.theirName, this.net.myName]; return [t('p1'), t('p2')]; }
  say(txt, kind = '') { const b = this.banner; b.textContent = txt; b.className = 'g-banner ' + kind; b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(this.bt); this.bt = setTimeout(() => { b.hidden = true; }, 1600); }
  movesOf(sq) { const pos = this.pos, p = pos.board[sq]; if (!p) return []; pos.turn = p >> 3; pos.ep = -1; const l = []; pos.gen(l); pos.turn = 0; return l.filter(m => (m & 63) === sq && (!mPromo(m) || mPromo(m) === 5)); }
  mine(c) { return this.opp === 'local' || c === this.human; }
  onTap(sq) {
    if (this.over || !this.running || this.paused) return; const p = this.pos.board[sq];
    if (p) { const c = p >> 3; if (this.mine(c)) { if (this.sel[c] >= 0) { const m = this.movesOf(this.sel[c]).find(x => ((x >> 6) & 63) === sq); if (m) return this.request(m); } if (this.cd[sq] > 0) { sfx('error'); return; } this.pick(c, sq); return; } }
    const cand = [0, 1].filter(c => this.sel[c] >= 0 && this.mine(c)).sort((x, y) => this.selAt[y] - this.selAt[x]);
    for (const c of cand) { const m = this.movesOf(this.sel[c]).find(x => ((x >> 6) & 63) === sq); if (m) return this.request(m); }
    for (const c of [0, 1]) this.sel[c] = -1; this.view.select(-1); this.view.clearMarks('dot', 'ring');
  }
  pick(c, sq) { this.sel[c] = sq; this.selAt[c] = performance.now(); this.view.select(sq); const tg = this.movesOf(sq).map(m => ({ sq: (m >> 6) & 63, cap: !!((m >> 15) & F_CAP) })); this.view.showMoves(tg); sfx('tick'); }
  request(m) {
    const from = m & 63, c = this.pos.board[from] >> 3;
    if (this.net) { if (this.net.link.role === 'host') { if (this.valid(m, c)) { this.net.send({ k: 'kfm', m }); this.exec(m); } } else this.net.send({ k: 'kf', m }); }
    else if (this.valid(m, c)) this.exec(m);
    this.sel[c] = -1; this.view.select(-1); this.view.clearMarks('dot', 'ring');
  }
  valid(m, c) { const from = m & 63, p = this.pos.board[from]; return p && (p >> 3) === c && this.cd[from] <= 0 && this.movesOf(from).includes(m); }
  onNet(d) { if (d.k === 'kf' && this.net.link.role === 'host') { const c = this.human ^ 1; if (this.valid(d.m, c)) { this.net.send({ k: 'kfm', m: d.m }); this.exec(d.m); } } else if (d.k === 'kfm' && this.net.link.role !== 'host') this.exec(d.m); else if (d.k === 'resign' && !this.over) this.end(this.human, 'resign'); }
  exec(m) {
    if (this.over || this.stopped) return; const pos = this.pos, from = m & 63, to = (m >> 6) & 63, fl = m >> 15, p = pos.board[from], us = p >> 3, type = p & 7;
    const capSq = (fl & F_EP) ? to + (us ? 8 : -8) : to, victim = (fl & F_CAP) ? pos.board[capSq] : 0;
    pos.turn = us; pos.make(m); pos.turn = 0; pos.ep = -1; pos.sp = 0;
    this.cd[from] = 0; this.cd[to] = COOL[type] * (this.opp === 'ai' && us === 1 ? 1.1 : 1); this.dropCd(from); this.dropCd(to);
    const promo = mPromo(m);
    this.view.movePiece(from, to, { onMid: () => { if (victim) { this.view.removePiece(capSq); sfx('capture'); vibrate(20); } } }).then(() => { if (promo) this.view.promote(to, promo); });
    if (!victim) sfx('move'); this.clearSel(from); if (victim) stat('captures');
    if (pos.kingSq[0] < 0 || pos.kingSq[1] < 0) { this.end(pos.kingSq[1] < 0 ? 0 : 1, 'kfking'); return; }
    clearTimeout(this.healT); this.healT = setTimeout(() => { if (!this.stopped) this.view.syncTo(this.pos.pieces()); }, 900); this.timers.push(this.healT);
  }
  clearSel(sq) { for (const c of [0, 1]) if (this.sel[c] === sq || (this.sel[c] >= 0 && !this.pos.board[this.sel[c]])) { this.sel[c] = -1; this.view.select(-1); this.view.clearMarks('dot', 'ring'); } }
  dropCd(sq) { const m = this.cdm.get(sq); if (m) { this.view.group.remove(m); m.material.dispose(); this.cdm.delete(sq); } }
  update(dt) {
    if (!this.running || this.over || this.paused) return;
    for (let s = 0; s < 64; s++) {
      if (this.cd[s] > 0) {
        this.cd[s] -= dt; let m = this.cdm.get(s);
        if (!m) { m = new THREE.Mesh(new THREE.CircleGeometry(0.44, 24), this.cdMat()); m.geometry.userData.x = 1; m.rotation.x = -Math.PI / 2; const p = this.view.pos(s); m.position.set(p.x, 0.03, p.z); this.view.group.add(m); this.cdm.set(s, m); }
        if (this.cd[s] <= 0) { this.cd[s] = 0; this.dropCd(s); } else { const k = this.cd[s] / COOL[this.pos.board[s] & 7]; m.scale.setScalar(0.4 + 0.6 * Math.min(1, k)); m.material.opacity = 0.25 + 0.4 * k; }
      }
    }
    if (this.opp === 'ai') { this.aiT -= dt; if (this.aiT <= 0) { this.aiT = [2.4, 1.8, 1.3, 0.95, 0.65][Math.min(4, Math.max(0, Math.round(this.level / 2) - 1))] * rand(0.8, 1.2); this.aiMove(); } }
  }
  aiMove() {
    const pos = this.pos, c = 1 - (this.human === 1 ? 1 : 0) === 1 ? 1 : 0, ai = this.human === 1 ? 0 : 1; let best = 0, bs = -1e9;
    for (let sq = 0; sq < 64; sq++) {
      const p = pos.board[sq]; if (!p || (p >> 3) !== ai || this.cd[sq] > 0.05) continue; const type = p & 7, threatened = pos.attacked(sq, ai ^ 1);
      for (const m of this.movesOf(sq)) {
        const to = (m >> 6) & 63, fl = m >> 15, vic = (fl & F_CAP) ? VK[pos.board[(fl & F_EP) ? to + (ai ? 8 : -8) : to] & 7] : 0;
        let s = rand(0, 0.5 + (6 - this.level) * 0.35) + vic * 10; if (pos.attacked(to, ai ^ 1) && vic < VK[type]) s -= VK[type] * 7; if (threatened) s += VK[type] * 4;
        s += (3.5 - Math.abs((to & 7) - 3.5)) * 0.25 + (type === 1 ? (ai ? 7 - (to >> 3) : to >> 3) * 0.4 : 0) + (type === 6 && !threatened ? -3 : 0);
        if (s > bs) { bs = s; best = m; }
      }
    }
    if (best && bs > -2) this.request2(best, ai);
  }
  request2(m, c) { if (this.valid(m, c)) this.exec(m); }
  async menu() {
    if (this.over || this.pausing) return; this.pausing = true; if (!this.net) this.paused = true;
    const r = await this.app.modal({ title: t('paused'), html: '', buttons: [{ id: 'res', label: t('resumeG'), kind: 'primary' }, { id: 'how', label: t('howto') }, ...(this.net ? [] : [{ id: 'rst', label: t('restart') }]), { id: 'home', label: t('home') }] });
    this.pausing = false; this.paused = false; if (r === 'how') { this.paused = true; await this.app.howTo('kungfu'); this.paused = false; } else if (r === 'rst') this.app.startMode('kungfu', this.o); else if (r === 'home') this.app.exitMode();
  }
  async end(winner, reason) {
    if (this.over) return; this.over = true; const ranked = this.opp !== 'local', hw = ranked && winner === this.human; let coins = 0, xp = 0;
    if (ranked) { stat('games'); if (hw) { stat('wins'); stat('win_kungfu'); coins = 40 + this.level * 10; xp = 40; } else { coins = 6; xp = 8; } addCoins(coins); addXp(xp); }
    sfx(hw ? 'win' : 'lose'); this.say(hw ? t('win') : ranked ? t('lose') : (winner === 0 ? t('whiteWon') : t('blackWon')), hw ? 'win' : 'lose'); await sleep(1300); if (this.stopped) return;
    const r = await this.app.modal({ title: hw ? '🏆 ' + t('win') : ranked ? '💔 ' + t('lose') : '🏁 ' + (winner === 0 ? t('whiteWon') : t('blackWon')), html: `<p class="msg">${t(reason === 'resign' || reason === 'disconnect' ? 'r.' + reason : 'r.kfking')}</p>${coins ? `<p class="reward">${t('earned')}: 🪙 ${coins} · ⭐ ${xp}</p>` : ''}`, buttons: [...(this.net ? [] : [{ id: 'again', label: t('rematch'), kind: 'primary' }]), { id: 'home', label: t('home') }], dismissible: false });
    if (this.stopped) return; if (r === 'again') this.app.startMode('kungfu', this.o); else this.app.exitMode();
  }
  stop() { this.stopped = true; this.timers.forEach(clearTimeout); this.offs.forEach(f => f()); for (const m of this.cdm.values()) m.material.dispose(); if (this.net) { this.net.onMsg = null; this.net.onClose = null; this.net.close(); } if (this.view) this.view.dispose(); }
}
export const kungfuImpl = { start: (a, o) => new KungFu(a, o).start() };
