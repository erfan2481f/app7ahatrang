// Piece Quests: gem collecting with a chess piece, knight's tour, N-queens. All levels verified solvable by search.
import * as THREE from 'three';
import { BoardView } from '../render/boardview.js';
import { t, addStrings } from '../core/i18n.js';
import { S, save, addCoins, addXp, stat } from '../core/save.js';
import { sfx, vibrate } from '../core/audio.js';
import { rng, hashStr, sleep, shuffle } from '../core/util.js';
import { GLYPH } from '../render/pieces.js';
import { app, SCREENS, ACT } from '../ui/app.js';
addStrings({
  'qs.title': 'ماجراجویی مهره‌ها', 'qs.gems': 'جمع‌آوری جواهر', 'qs.tour': 'گشت اسب', 'qs.queens': 'وزیرها', 'qs.moves': 'حرکت', 'qs.par': 'بهینه', 'qs.left': 'جواهر باقی‌مانده', 'qs.deadend': 'بن‌بست! یک حرکت برگرد', 'qs.done': 'مرحله تموم شد!', 'qs.next': 'مرحله‌ی بعد', 'qs.list': 'لیست مرحله‌ها', 'qs.conf': 'وزیرها همدیگه رو تهدید می‌کنن', 'qs.visited': 'خونه‌ی دیده‌شده', 'qs.undo': 'برگشت', 'qs.reset': 'از اول',
  'h.quest': 'جمع‌آوری جواهر::مهره‌ی داده‌شده رو طبق قانون حرکتش جابه‌جا کن و همه‌ی جواهرها رو (با فرود روی‌شون) جمع کن. دیوارها راه رو می‌بندن. با حرکت کمتر، ستاره‌ی بیشتر می‌گیری.\nگشت اسب::اسب باید روی هر خونه دقیقاً یک بار بره. خونه‌های دیده‌شده بسته می‌شن. اگه بن‌بست شد با دکمه‌ی برگشت اصلاح کن.\nوزیرها::وزیرها رو روی صفحه بچین طوری که هیچ دو تایی همدیگه رو تهدید نکنن (نه هم‌ردیف، نه هم‌ستون، نه هم‌قطر). وزیرهای ثابت جابه‌جا نمی‌شن.',
}, {
  'qs.title': 'Piece Quests', 'qs.gems': 'Gem Quest', 'qs.tour': "Knight's Tour", 'qs.queens': 'Queens', 'qs.moves': 'Moves', 'qs.par': 'Par', 'qs.left': 'Gems left', 'qs.deadend': 'Dead end! Take a move back', 'qs.done': 'Level complete!', 'qs.next': 'Next level', 'qs.list': 'Level list', 'qs.conf': 'Queens are attacking each other', 'qs.visited': 'Visited square', 'qs.undo': 'Undo', 'qs.reset': 'Restart',
  'h.quest': 'Gem Quest::Move the given piece by its chess rules and collect every gem by landing on it. Walls block the way. Fewer moves means more stars.\nKnight\'s Tour::The knight must visit every square exactly once. Visited squares close. If you get stuck use undo.\nQueens::Place queens so that no two attack each other (no shared row, column or diagonal). Fixed queens cannot be moved.',
});
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], KG = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
function movesFor(type, sq, N, wall) {
  const f = sq % N, r = (sq / N) | 0, out = [], ok = (x, y) => x >= 0 && y >= 0 && x < N && y < N && !wall.has(y * N + x);
  if (type === 2 || type === 6) { for (const [dx, dy] of type === 2 ? KN : KG) if (ok(f + dx, r + dy)) out.push((r + dy) * N + f + dx); }
  else { const dirs = type === 3 ? KG.slice(4) : type === 4 ? KG.slice(0, 4) : KG; for (const [dx, dy] of dirs) { let x = f + dx, y = r + dy; while (ok(x, y)) { out.push(y * N + x); x += dx; y += dy; } } }
  return out;
}
function solve(type, N, wall, start, gems) {
  const full = (1 << gems.length) - 1, gi = new Map(gems.map((g, i) => [g, i])), m0 = gi.has(start) ? 1 << gi.get(start) : 0, seen = new Map([[start * 32 + m0, 0]]); let q = [[start, m0]];
  for (let d = 0; q.length; d++) { const nq = []; for (const [p, m] of q) { if (m === full) return d; for (const to of movesFor(type, p, N, wall)) { const nm = gi.has(to) ? m | (1 << gi.get(to)) : m, k = to * 32 + nm; if (!seen.has(k)) { seen.set(k, d + 1); nq.push([to, nm]); } } } q = nq; if (d > 14) break; }
  return -1;
}
export function genGem(level) {
  const tier = Math.floor(level / 12), type = [2, 3, 4, 5, 6][Math.min(4, tier)] === 5 ? 5 : [2, 3, 4, 5, 6][Math.min(4, tier)], N = tier < 1 ? 6 : tier < 3 ? 7 : 8;
  for (let at = 0; at < 200; at++) {
    const r = rng(hashStr('gem' + level + ':' + at)), walls = new Set(), nw = 3 + Math.floor(level / 6) + Math.floor(r() * 3), ng = Math.min(5, 2 + Math.floor((level % 12) / 4) + (tier > 1 ? 1 : 0));
    const free = []; for (let i = 0; i < N * N; i++) free.push(i); shuffle(free.map(x => x)); const pool = free.slice().sort(() => r() - 0.5);
    const start = pool.pop(); for (let i = 0; i < nw; i++) walls.add(pool.pop()); const gems = []; for (let i = 0; i < ng; i++) { const g = pool.pop(); if (!walls.has(g)) gems.push(g); }
    const par = solve(type, N, walls, start, gems); if (par >= 3 && par <= 11) return { type, N, walls: [...walls], gems, start, par };
  }
  return { type: 2, N: 6, walls: [8, 20], gems: [14, 27, 33], start: 0, par: 5 };
}
function tourStart(N) { const tryStarts = [0, N - 1, N * (N - 1), N * N - 1, (N >> 1) * N + (N >> 1)]; for (const s of tryStarts) { if (tourExists(N, s)) return s; } return 0; }
function tourExists(N, s) {
  const vis = new Uint8Array(N * N), nb = i => movesFor(2, i, N, new Set()), deg = i => nb(i).filter(x => !vis[x]).length; let cnt = 0, steps = 0;
  const dfs = (p, k) => { if (k === N * N) return true; if (++steps > 60000) return false; vis[p] = 1; const c = nb(p).filter(x => !vis[x]).sort((a, b) => deg(a) - deg(b)); for (const x of c) if (dfs(x, k + 1)) { return true; } vis[p] = 0; return false; };
  return dfs(s, 1);
}
function queensPuzzle(level) {
  const ns = [4, 5, 6, 6, 7, 7, 8, 8], N = ns[level % ns.length], r = rng(hashStr('q' + level)); const sol = []; const rows = shuffle(Array.from({ length: N }, (_, i) => i).sort(() => r() - 0.5));
  const place = (c, cols, d1, d2, acc) => { if (c === N) return acc; const order = rows.slice(); for (const rw of order) { if (cols.has(rw) || d1.has(c - rw) || d2.has(c + rw)) continue; cols.add(rw); d1.add(c - rw); d2.add(c + rw); const res = place(c + 1, cols, d1, d2, [...acc, rw]); if (res) return res; cols.delete(rw); d1.delete(c - rw); d2.delete(c + rw); } return null; };
  const s = place(0, new Set(), new Set(), new Set(), []) || [1, 3, 0, 2]; const fixedN = Math.max(1, Math.floor(N / 2) - (level >= 4 ? 1 : 0)), idx = shuffle(Array.from({ length: N }, (_, i) => i).sort(() => r() - 0.5)).slice(0, fixedN);
  return { N, fixed: idx.map(c => s[c] * N + c) };
}
const TABS = ['gems', 'tour', 'queens'], COUNT = { gems: 60, tour: 8, queens: 8 };
let tab = 'gems';
const stars = (k, i) => (S.prog[k === 'gems' ? 'quest' : k] || {})[i] || 0;
SCREENS.quest = () => {
  const k = tab, cnt = COUNT[k], bag = k === 'gems' ? S.prog.quest : S.prog[k]; let firstOpen = 0; while (firstOpen < cnt && bag[firstOpen]) firstOpen++;
  return `<header class="topbar"><button class="btn" data-act="go" data-to="modes">‹ ${t('back')}</button><div class="wallet"><span class="pill">🪙 <b class="js-coins"></b></span><span class="pill">💎 <b class="js-gems"></b></span></div></header><div class="body"><h2 class="ptitle">💎 ${t('qs.title')}</h2><div class="tabs3">${TABS.map(x => `<button class="${tab === x ? 'on' : ''}" data-act="qtab" data-k="${x}">${t('qs.' + x)}</button>`).join('')}</div><div class="lvgrid">${Array.from({ length: cnt }, (_, i) => { const s = bag[i] || 0, open = k !== 'gems' || i <= firstOpen; return `<button class="lv ${s ? 'done' : i === firstOpen ? 'cur' : open ? '' : 'lock'}" data-act="qplay" data-k="${k}" data-i="${i}"><b>${i + 1}</b><small>${s ? '★'.repeat(s) + '☆'.repeat(3 - s) : ''}</small></button>`; }).join('')}</div></div>`;
};
ACT.qtab = d => { tab = d.k; app.render(); }; ACT.qplay = d => app.startMode('quest', { kind: d.k, level: +d.i });
class QuestGame {
  constructor(a, o) { this.app = a; this.o = o; this.kind = o.kind || 'gems'; this.level = o.level || 0; this.stopped = false; this.offs = []; this.hist = []; this.moves = 0; this.done = false; this.items = []; }
  async start() {
    const a = this.app, k = this.kind; let N;
    if (k === 'gems') { this.d = genGem(this.level); N = this.d.N; this.pos = this.d.start; this.wall = new Set(this.d.walls); this.gems = new Set(this.d.gems); this.par = this.d.par; }
    else if (k === 'tour') { N = [5, 5, 6, 6, 7, 7, 8, 8][this.level % 8]; this.pos = tourStart(N); this.wall = new Set(); this.vis = new Set([this.pos]); this.par = N * N - 1; }
    else { this.qd = queensPuzzle(this.level); N = this.qd.N; this.q = new Set(this.qd.fixed); this.fixed = new Set(this.qd.fixed); this.wall = new Set(); }
    this.N = N; this.view = new BoardView(a.stage, { cols: N, rows: N, onTap: sq => this.onTap(sq) }); this.type = k === 'gems' ? this.d.type : 2;
    if (k !== 'queens') this.view.addPiece(this.pos, this.type, 0); else for (const s of this.q) this.view.addPiece(s, 5, 0);
    for (const w of this.wall) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.7, 0.92), new THREE.MeshStandardMaterial({ color: '#3a3050', roughness: 0.6, metalness: 0.2 })); const p = this.view.pos(w); m.position.set(p.x, 0.35, p.z); m.castShadow = true; this.view.group.add(m); }
    if (k === 'gems') for (const g of this.gems) this.addGem(g); if (k === 'tour') this.view.mark(this.pos, 'mark');
    this.buildHud(); this.offs.push(a.pushBack(() => this.menu())); this.offs.push(a.stage.addUpdater((dt, tm) => { for (const [g, m] of this.items) { m.rotation.y += dt * 1.6; m.position.y = 0.55 + Math.sin(tm * 2 + g) * 0.08; } }));
    this.select(); await a.firstTimeHowTo('quest'); this.refresh(); return this;
  }
  addGem(g) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), new THREE.MeshStandardMaterial({ color: '#5af0ff', emissive: '#18b8d8', emissiveIntensity: 1.2, roughness: 0.15, metalness: 0.3 })); const p = this.view.pos(g); m.position.set(p.x, 0.55, p.z); this.view.group.add(m); this.items.push([g, m]); }
  buildHud() {
    const hud = this.app.$hud; hud.className = 'ingame'; hud.innerHTML = `<div class="g-top"><div class="pl turn"><span class="av">${this.kind === 'gems' ? GLYPH[this.type] : this.kind === 'tour' ? '♞︎' : '♛︎'}</span><span class="nm"><b>${t('qs.' + this.kind)} · ${this.level + 1}</b><span class="cap qinfo"></span></span></div></div><div class="g-banner" hidden></div><div class="g-side">${this.kind !== 'queens' ? '<button class="gbtn" data-g="undo">↩️</button>' : ''}<button class="gbtn" data-g="reset">🔁</button><button class="gbtn" data-g="view">🎥</button><button class="gbtn" data-g="menu">☰</button></div>`;
    hud.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { sfx('click'); const g = b.dataset.g; if (g === 'menu') this.menu(); else if (g === 'undo') this.undo(); else if (g === 'reset') this.app.startMode('quest', this.o); else { this.vm = ((this.vm || 0) + 1) % 3; this.view.setView(['', 'top', 'low'][this.vm]); } }));
    this.banner = hud.querySelector('.g-banner'); this.qi = hud.querySelector('.qinfo');
  }
  say(txt, kind = '') { const b = this.banner; b.textContent = txt; b.className = 'g-banner ' + kind; b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(this.bt); this.bt = setTimeout(() => { b.hidden = true; }, 1600); }
  targets() { if (this.kind === 'tour') return movesFor(2, this.pos, this.N, new Set()).filter(s => !this.vis.has(s)); return movesFor(this.type, this.pos, this.N, this.wall); }
  select() { if (this.kind === 'queens') return; this.view.showMoves(this.targets().map(sq => ({ sq, cap: this.kind === 'gems' && this.gems.has(sq) }))); }
  refresh() { const info = this.kind === 'gems' ? `${t('qs.moves')} ${this.moves} / ${t('qs.par')} ${this.par} · 💎 ${this.gems.size}` : this.kind === 'tour' ? `${this.vis.size} / ${this.N * this.N}` : `♛ ${this.q.size} / ${this.N}`; this.qi.textContent = info; }
  async onTap(sq) {
    if (this.done || this.busy) return;
    if (this.kind === 'queens') return this.tapQueen(sq);
    if (!this.targets().includes(sq)) { sfx('error'); return; } this.busy = true; this.hist.push({ pos: this.pos, gems: this.kind === 'gems' ? new Set(this.gems) : null, vis: this.kind === 'tour' ? sq : null }); const from = this.pos; this.pos = sq; this.moves++; sfx('move'); this.view.clearMarks('dot', 'ring');
    if (this.kind === 'tour') { this.vis.add(sq); this.view.mark(sq, 'mark'); }
    await this.view.movePiece(from, sq, { hop: this.type === 2 });
    if (this.kind === 'gems' && this.gems.has(sq)) { this.gems.delete(sq); const it = this.items.find(x => x[0] === sq); if (it) { this.view.group.remove(it[1]); this.items = this.items.filter(x => x !== it); } sfx('coin'); const p = this.view.pos(sq); this.stage().burst(p.x, 0.6, p.z, { n: 24, speed: 3, up: 2, size: 0.3, life: 0.7, c1: '#5af0ff', c2: '#fff', gravity: 4 }); }
    this.busy = false; this.refresh(); this.select();
    if (this.kind === 'gems' && !this.gems.size) return this.win(); if (this.kind === 'tour') { if (this.vis.size === this.N * this.N) return this.win(); if (!this.targets().length) { this.say(t('qs.deadend'), 'warn'); sfx('error'); } }
  }
  stage() { return this.app.stage; }
  undo() { if (this.busy || this.done || !this.hist.length) return; const h = this.hist.pop(), from = this.pos; if (this.kind === 'tour') { this.view.mark(from, 'mark', false); this.vis.delete(from); } if (this.kind === 'gems') { for (const g of h.gems) if (!this.gems.has(g)) { this.gems.add(g); this.addGem(g); } } this.pos = h.pos; this.moves = Math.max(0, this.moves - 1); this.view.syncTo([{ sq: this.pos, type: this.type, color: 0 }]); this.refresh(); this.select(); }
  tapQueen(sq) {
    if (this.fixed.has(sq)) { sfx('error'); return; } if (this.q.has(sq)) { this.q.delete(sq); this.view.removePiece(sq, { fx: false }); sfx('click'); } else { if (this.q.size >= this.N) { sfx('error'); return; } this.q.add(sq); this.view.addPiece(sq, 5, 0, { pop: true }); sfx('place'); }
    this.view.clearMarks('bad'); const N = this.N, L = [...this.q], bad = new Set(); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], ax = a % N, ay = (a / N) | 0, bx = b % N, by = (b / N) | 0; if (ax === bx || ay === by || Math.abs(ax - bx) === Math.abs(ay - by)) { bad.add(a); bad.add(b); } } for (const b of bad) this.view.mark(b, 'bad'); this.refresh();
    if (bad.size) { if (this.q.size === N) this.say(t('qs.conf'), 'warn'); } else if (this.q.size === N) this.win();
  }
  async win() {
    if (this.done) return; this.done = true; const k = this.kind; let s = 3; if (k === 'gems') s = this.moves <= this.par ? 3 : this.moves <= this.par + 2 ? 2 : 1; else if (k === 'tour') s = this.moves <= this.N * this.N - 1 + (this.hist.length > this.moves ? 0 : 0) ? 3 : 2;
    const bag = k === 'gems' ? S.prog.quest : S.prog[k], first = !bag[this.level]; bag[this.level] = Math.max(bag[this.level] || 0, s); const coins = Math.round((20 + this.level * 2 + s * 8) * (first ? 1 : 0.25)); addCoins(coins); addXp(first ? 22 : 4); stat('quest_levels'); save(); sfx('win'); vibrate([40, 30, 60]); this.say('✔ ' + t('qs.done'), 'win'); this.stage().particles.emit({ x: 0, y: 2, z: 0, n: 120, speed: 6, up: 4, size: 0.28, life: 1.6, gravity: 5, c1: '#5af0ff', c2: '#ffd36a', noShrink: true });
    await sleep(1300); if (this.stopped) return; const last = this.level >= COUNT[k] - 1;
    const r = await this.app.modal({ title: '🏆 ' + t('qs.done'), html: `<p class="msg" style="font-size:34px;letter-spacing:6px">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</p><p class="reward">🪙 ${coins}</p>`, buttons: [...(last ? [] : [{ id: 'next', label: t('qs.next'), kind: 'primary' }]), { id: 'again', label: t('retry') }, { id: 'list', label: t('qs.list') }], dismissible: false });
    if (this.stopped) return; if (r === 'next') this.app.startMode('quest', { kind: k, level: this.level + 1 }); else if (r === 'again') this.app.startMode('quest', this.o); else { this.app.exitMode(); this.app.screen = 'quest'; this.app.render(); }
  }
  async menu() { if (this.pausing || this.stopped) return; this.pausing = true; const r = await this.app.modal({ title: t('paused'), html: '', buttons: [{ id: 'res', label: t('resumeG'), kind: 'primary' }, { id: 'how', label: t('howto') }, { id: 'rst', label: t('restart') }, { id: 'home', label: t('qs.list') }] }); this.pausing = false; if (r === 'how') this.app.howTo('quest'); else if (r === 'rst') this.app.startMode('quest', this.o); else if (r === 'home') { this.app.exitMode(); this.app.screen = 'quest'; this.app.render(); } }
  stop() { this.stopped = true; this.offs.forEach(f => f()); if (this.view) this.view.dispose(); }
}
export const questImpl = { menu: a => { a.go('quest'); }, start: (a, o) => new QuestGame(a, o).start() };
