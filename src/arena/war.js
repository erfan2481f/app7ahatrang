// Piece War (team battle, solo / LAN) and Survival Waves (solo / LAN co-op) + the arena LAN lobby.
import { ArenaBase } from './base.js';
import { ArenaSim, STATS, ATK, HALF } from './sim.js';
import { t, addStrings } from '../core/i18n.js';
import { S, save, addCoins, addGems, addXp, stat, hi } from '../core/save.js';
import { sfx, music } from '../core/audio.js';
import { randi, rand, sleep, esc, pick, clamp } from '../core/util.js';
import { GLYPH } from '../render/pieces.js';
import { Net, isNative } from '../net/net.js';
import { fen960 } from '../engine/chess.js';
addStrings({
  'war.title': 'نبرد مهره‌ها', 'war.team': 'تیم تو', 'war.piece': 'مهره‌ی تو', 'war.size': 'اندازه‌ی ارتش', 'war.solo': 'تکی (با ربات)', 'war.lan': 'چندنفره (وای‌فای)', 'war.size8': '۸ مهره', 'war.size16': '۱۶ مهره', 'war.mode': 'نوع بازی', 'team.0': 'سفید', 'team.1': 'سیاه', 'team.r': 'تصادفی',
  'war.fight': 'بجنگید!', 'war.kingdown': 'شاه افتاد!', 'war.win': 'تیم تو برد!', 'war.lose': 'تیم تو باخت', 'war.kills': 'کشته', 'war.you': 'تو', 'war.spectate': 'تماشاگر', 'war.respawn': 'بازگشت تا {n} ثانیه',
  'sv.title': 'بقا در موج‌ها', 'sv.wave': 'موج {n}', 'sv.left': 'دشمن', 'sv.over': 'پایان بقا', 'sv.reached': 'به موج {n} رسیدی', 'sv.solo': 'تکی', 'sv.lan': 'همکاری (وای‌فای)', 'sv.break': 'استراحت…', 'sv.boss': 'باس موج!',
  'lb.title': 'لابی', 'lb.start': 'شروع نبرد', 'lb.players': 'بازیکن‌ها', 'lb.pick': 'مهره‌ات رو انتخاب کن', 'lb.team': 'تغییر تیم', 'lb.need': 'منتظر دوستان…', 'lb.ip': 'آدرس میزبان', 'lb.join': 'اتصال', 'lb.lost': 'ارتباط با میزبان قطع شد',
  'h.war': 'نبرد مهره‌ها::تو یک مهره‌ی شطرنج می‌شی! سفید و سیاه با ارتش کامل روبه‌رو هم می‌ایستن و باید شاه تیم مقابل رو بکشن. اگه شاه تو بیفته، تیمت می‌بازه!\nمهره‌ها::پیاده سریع و تیزه، اسب می‌پره و می‌کوبه، فیل از دور شلیک می‌کنه و پرتو مورب می‌ده، رخ سنگین و محکمه، وزیر سریع و کشنده‌ست و شاه محافظ و فراخوان‌دهنده‌ست.\nکنترل::جوی‌استیک چپ حرکت، ⚔️ ضربه، ✨ مهارت ویژه، 💨 غلت. دوربین رو با کشیدن انگشت بچرخون. اگه کشته بشی بعد از چند ثانیه برمی‌گردی (شاه برنمی‌گرده).\nچند گوشی::یک نفر میزبان می‌شه و بقیه با آدرس IP وصل می‌شن؛ هر نفر یک مهره انتخاب می‌کنه و باقی جاها رو ربات‌ها پر می‌کنن.',
  'h.survive': 'بقا در موج‌ها::دشمن‌ها موج‌به‌موج از لبه‌ی زمین می‌ریزن. تا جایی که می‌تونی دووم بیار! بعد از هر موج کمی جان برمی‌گردی و مهره‌های افتاده‌ی هم‌تیمی زنده می‌شن.\nهر ۵ موج یک باس می‌آید. تنها یا با دوستانت روی چند گوشی همکاری کن.\nکنترل: جوی‌استیک، ⚔️ ضربه، ✨ مهارت، 💨 غلت.',
}, {
  'war.title': 'Piece War', 'war.team': 'Your team', 'war.piece': 'Your piece', 'war.size': 'Army size', 'war.solo': 'Solo (with bots)', 'war.lan': 'Multiplayer (Wi-Fi)', 'war.size8': '8 pieces', 'war.size16': '16 pieces', 'war.mode': 'Mode', 'team.0': 'White', 'team.1': 'Black', 'team.r': 'Random',
  'war.fight': 'FIGHT!', 'war.kingdown': 'The king has fallen!', 'war.win': 'Your team wins!', 'war.lose': 'Your team lost', 'war.kills': 'Kills', 'war.you': 'You', 'war.spectate': 'Spectating', 'war.respawn': 'Back in {n}s',
  'sv.title': 'Survival Waves', 'sv.wave': 'Wave {n}', 'sv.left': 'enemies', 'sv.over': 'Survival over', 'sv.reached': 'You reached wave {n}', 'sv.solo': 'Solo', 'sv.lan': 'Co-op (Wi-Fi)', 'sv.break': 'Rest…', 'sv.boss': 'Boss wave!',
  'lb.title': 'Lobby', 'lb.start': 'Start battle', 'lb.players': 'Players', 'lb.pick': 'Pick your piece', 'lb.team': 'Switch team', 'lb.need': 'Waiting for friends…', 'lb.ip': 'Host address', 'lb.join': 'Connect', 'lb.lost': 'Connection to the host was lost',
  'h.war': 'Piece War::You become a chess piece! White and black armies face each other and must kill the enemy king. If your king falls, your team loses!\nPieces::Pawns are fast and sharp, knights leap and smash, bishops shoot and fire diagonal beams, rooks are heavy bruisers, queens are fast and deadly, kings guard and rally.\nControls::Left stick to move, ⚔️ attack, ✨ special, 💨 roll. Drag to rotate the camera. If you die you return after a few seconds (kings do not).\nMultiplayer::One phone hosts, the others join by IP; everyone picks a piece and bots fill the rest.',
  'h.survive': 'Survival Waves::Enemies pour in wave after wave from the edges. Last as long as you can! You heal a little after each wave and fallen teammates revive.\nEvery 5th wave brings a boss. Play solo or co-op over Wi-Fi.\nControls: stick, ⚔️ attack, ✨ special, 💨 roll.',
});
const ORDER = [4, 2, 3, 5, 6, 3, 2, 4];
function formation(team, size) {
  const z0 = team === 0 ? 18 : -18, z1 = team === 0 ? 13.5 : -13.5, X = f => (f - 3.5) * 5.4, out = [];
  if (size >= 16) { for (let f = 0; f < 8; f++) { out.push({ type: ORDER[f], x: X(f), z: z0 }); out.push({ type: 1, x: X(f), z: z1 }); } }
  else { out.push({ type: 6, x: X(4), z: z0 }, { type: 5, x: X(3), z: z0 }, { type: 4, x: X(0), z: z0 }, { type: 2, x: X(1), z: z0 }, { type: 3, x: X(2), z: z0 }, { type: 1, x: X(3), z: z1 }, { type: 1, x: X(4), z: z1 }, { type: 1, x: X(5), z: z1 }); }
  return out;
}
const botOpts = type => ({ kind: 'bot', aggro: 130, react: 0.33, gap: 0.55, dodgeP: 0.35, keepMin: type === 3 ? 8 : 0, keepMax: type === 3 ? 17 : 0 });
class WarGame extends ArenaBase {
  constructor(a, o) { super(a, o); this.size = +o.size || 8; this.players = o.players || [{ pid: 0, name: '', piece: +o.piece || 2, team: (o.team === 'r' || o.team == null) ? randi(2) : +o.team }]; const mine = this.players.find(p => p.pid === this.mpid) || this.players[0]; this.myTeam = mine.team; this.myPiece = mine.piece; this.cd = 3.6; this.winner = null; this.kills = 0; this.lastCd = 99; }
  async start() {
    const a = this.app; this.initView(S.eq.board, this.myTeam === 0 ? Math.PI : 0, { dist: 16.5 }); this.view.cp = 0.55; music('battle');
    if (this.role === 'client') { this.link.onmsg = m => { if (m.k === 'snap') this.onSnap(m); }; this.link.onclose = () => this.lost(); this.frozen = true; }
    else { this.sim = new ArenaSim({}); this.build(); this.frozen = true; this.sim.onKill = (v, k) => this.onKill(v, k); if (this.role === 'host') { this.link.onmsg = (m, id) => { if (m.k === 'in') { const o = id + 1, r = this.rin[o] || (this.rin[o] = { last: {}, p: {} }); r.mx = m.mx; r.mz = m.mz; r.p = m.p || {}; } }; this.link.onclose = id => this.dropPlayer(id + 1); } }
    this.skillCd = (ATK[this.myPiece].skill || {}).cd || 5; this.onEvent = ev => { if (ev.e === 'die' && ev.ko && ev.ko === this.myOwner) { stat('war_kills'); this.kills++; addCoins(4); } };
    await a.firstTimeHowTo('war'); return this;
  }
  build() {
    const sim = this.sim, slots = [formation(0, this.size), formation(1, this.size)];
    for (const p of this.players) {
      const sl = slots[p.team], i = sl.findIndex(s => s.type === p.piece && !s.taken); let s = i >= 0 ? sl[i] : { type: p.piece, x: 20 * (Math.random() < 0.5 ? -1 : 1), z: p.team ? -16 : 16 }; s.taken = true;
      const mine = p.pid === this.mpid, e = sim.spawn(p.piece, p.team, s.x, s.z, { ctrl: mine ? 'local' : 'remote', ai: false, kind: 'bot', name: p.name || '', owner: p.pid + 1, canRespawn: p.piece !== 6, yaw: p.team ? 0 : Math.PI }); e.respawnTime = 6; e.ai = null;
      if (mine) { this.me = e; this.view.setSelf(e.id); }
    }
    for (const team of [0, 1]) for (const s of slots[team]) if (!s.taken) sim.spawn(s.type, team, s.x, s.z, { ...botOpts(s.type), yaw: team ? 0 : Math.PI });
  }
  dropPlayer(owner) { const e = this.sim.ents.find(x => x.owner === owner && x.ctrl === 'remote'); if (e) { e.ctrl = 'ai'; this.sim.makeAi(e, botOpts(e.type)); } }
  onKill(v, k) { if (this.over) return; if (v.type === 6 && !v.canRespawn && v.kind === 'bot' && v.owner >= 0) { this.winner = v.team ^ 1; this.sim.ev({ e: 'sfx', n: 'boss' }); this.finish(this.winner); } else if (k === this.me && v.team !== this.me.team) { stat('war_kills'); this.kills++; addCoins(4); } }
  netState() { return { cd: Math.ceil(this.cd), w: this.winner }; }
  onNetState(st) { if (st.cd > 0 && st.cd !== this.lastCd) { this.lastCd = st.cd; this.say(String(st.cd), 'area', 900); sfx('tick'); } if (st.cd === 0 && this.lastCd !== 0) { this.lastCd = 0; this.say(t('war.fight'), 'win', 1200); sfx('boss'); } if (st.w != null && !this.over) this.finish(st.w); }
  spectate() { const L = this.role === 'client' ? [...this.cents.values()] : this.sim.ents; return L.find(e => !e.dead && e.team === this.myTeam && e.type !== 6) || L.find(e => !e.dead); }
  extraHud() { return ''; }
  tick(dt) {
    if (this.role !== 'client' && this.cd > 0) { this.cd -= dt; const c = Math.ceil(this.cd); if (c !== this.lastCd) { this.lastCd = c; if (c > 0) { this.say(String(c), 'area', 900); sfx('tick'); } } if (this.cd <= 0) { this.cd = 0; this.frozen = false; this.say(t('war.fight'), 'win', 1200); sfx('boss'); this.lastCd = 0; } }
    const me = this.role === 'client' ? this.cents.get(this.selfId) : this.me; const info = this.$('.a-info'); let extra = '';
    if (me && me.dead && this.role !== 'client' && me.respawn > 0) extra = ` · ${t('war.respawn', { n: Math.ceil(me.respawn) })}`; else if (me && me.dead && this.role !== 'client') extra = ` · ${t('war.spectate')}`;
    info.innerHTML = `<span>⚔ ${this.kills}</span><span class="tm t${this.myTeam}">${t('team.' + this.myTeam)}${extra}</span>`;
  }
  async finish(win) {
    if (this.over) return; this.over = true; const w = win === this.myTeam; stat('games'); let coins = w ? 150 : 30, xp = w ? 70 : 20; if (w) { stat('wins'); stat('war_wins'); S.prog.war.wins++; } addCoins(coins); addXp(xp); save();
    this.say(t('war.kingdown'), w ? 'win' : 'dead', 3000); sfx(w ? 'win' : 'lose'); await sleep(3200); if (this.stopped) return;
    const lan = this.role !== 'single', r = await this.app.modal({ title: w ? '🏆 ' + t('war.win') : '💔 ' + t('war.lose'), html: `<p class="reward">${t('earned')}: 🪙 ${coins + this.kills * 4} · ⭐ ${xp}</p><p class="msg">⚔ ${this.kills}</p>`, buttons: [...(lan ? [] : [{ id: 'again', label: t('rematch'), kind: 'primary' }]), { id: 'home', label: t('home') }], dismissible: false });
    if (this.stopped) return; if (r === 'again') this.app.startMode('war', this.o); else this.app.exitMode();
  }
  lost() { if (this.stopped || this.over) return; this.over = true; this.app.alert(t('lb.lost')).then(() => this.app.exitMode()); }
  async menu() { if (this.pausing || this.stopped) return; this.pausing = true; if (this.role === 'single') this.paused = true; const r = await this.app.modal({ title: t('paused'), html: '', buttons: [{ id: 'res', label: t('resumeG'), kind: 'primary' }, { id: 'how', label: t('howto') }, { id: 'home', label: t('home') }] }); if (r === 'how') await this.app.howTo('war'); this.pausing = false; this.paused = false; if (r === 'home') this.app.exitMode(); }
}
// ---------- Survival ----------
class SurviveGame extends ArenaBase {
  constructor(a, o) { super(a, o); this.players = o.players || [{ pid: 0, name: '', piece: +o.piece || 2, team: 0 }]; this.wave = 0; this.phase = 'break'; this.breakT = 3.5; this.queue = []; this.spT = 0; this.score = 0; this.lastW = 0; this.coinsEarned = 0; }
  async start() {
    const a = this.app; this.initView(S.eq.board, Math.PI, { dist: 16.5 }); this.view.cp = 0.55; music('battle');
    if (this.role === 'client') { this.link.onmsg = m => { if (m.k === 'snap') this.onSnap(m); }; this.link.onclose = () => { if (!this.over && !this.stopped) { this.over = true; this.app.alert(t('lb.lost')).then(() => this.app.exitMode()); } }; this.frozen = true; }
    else {
      this.sim = new ArenaSim({}); const n = this.players.length;
      this.players.forEach((p, i) => { const an = (i / n) * 6.28, x = Math.sin(an) * 3 * (n > 1 ? 1 : 0), z = Math.cos(an) * 3 * (n > 1 ? 1 : 0) + 2, mine = p.pid === this.mpid, e = this.sim.spawn(p.piece, 0, x, z, { ctrl: mine ? 'local' : 'remote', ai: false, kind: 'bot', name: p.name || '', owner: p.pid + 1, yaw: Math.PI }); e.ai = null; e.keep = true; if (mine) { this.me = e; this.view.setSelf(e.id); } });
      this.sim.onKill = (v, k) => { if (v.team === 1 && k && k.owner > 0) { addCoins(1); } if (v.team === 1 && this.role !== 'client') { this.score++; } };
      if (this.role === 'host') { this.link.onmsg = (m, id) => { if (m.k === 'in') { const o = id + 1, r = this.rin[o] || (this.rin[o] = { last: {}, p: {} }); r.mx = m.mx; r.mz = m.mz; r.p = m.p || {}; } }; this.link.onclose = id => { const e = this.sim.ents.find(x => x.owner === id + 1); if (e) e.dead = true; }; }
    }
    this.skillCd = (ATK[this.players.find(p => p.pid === this.mpid).piece].skill || {}).cd || 5; this.onEvent = ev => { };
    await a.firstTimeHowTo('survive'); return this;
  }
  humans() { return this.sim.ents.filter(e => e.team === 0 && e.owner > 0); }
  netState() { return { wv: this.wave, ph: this.phase, left: this.sim.ents.filter(e => e.team === 1 && !e.dead).length + this.queue.length, over: this.over ? 1 : 0 }; }
  onNetState(st) { this.cst = st; if (st.wv !== this.lastW) { this.lastW = st.wv; if (st.wv > 0) { this.say(t('sv.wave', { n: st.wv }), 'area', 1800); sfx('boss'); } } if (st.over && !this.over) this.finish(); }
  preStep(dt) {
    const sim = this.sim; if (this.over) return;
    if (this.phase === 'break') { this.breakT -= dt; if (this.breakT <= 0) this.startWave(); }
    else { this.spT -= dt; if (this.queue.length && this.spT <= 0) { this.spT = 0.55; for (let i = 0; i < 2 && this.queue.length; i++) this.spawnEnemy(this.queue.shift()); } if (!this.queue.length && !sim.ents.some(e => e.team === 1 && !e.dead)) this.endWave(); }
    if (this.humans().every(e => e.dead)) this.finish();
  }
  startWave() {
    this.wave++; this.phase = 'wave'; const w = this.wave, n = Math.min(26, 2 + Math.round(w * 1.8)), pool = [[1, 1]]; if (w >= 2) pool.push([2, 0.7]); if (w >= 3) pool.push([3, 0.6]); if (w >= 4) pool.push([4, 0.5]); if (w >= 7) pool.push([5, 0.4]); const tot = pool.reduce((s, p) => s + p[1], 0); this.queue = [];
    for (let i = 0; i < n; i++) { let r = Math.random() * tot, ty = 1; for (const p of pool) { r -= p[1]; if (r <= 0) { ty = p[0]; break; } } this.queue.push({ type: ty }); }
    if (w % 5 === 0) this.queue.push({ type: w % 10 === 0 ? 6 : 5, boss: true }); this.say(t('sv.wave', { n: w }) + (w % 5 === 0 ? ' · ' + t('sv.boss') : ''), w % 5 === 0 ? 'boss' : 'area', 2000); sfx('boss'); this.sim.ev({ e: 'shake', m: 0.3 });
  }
  spawnEnemy(q) {
    const w = this.wave, side = randi(4), u = rand(-HALF + 3, HALF - 3), B = HALF - 2, x = side < 2 ? (side ? B : -B) : u, z = side < 2 ? u : (side === 2 ? B : -B), hm = 1 + w * 0.08 + this.humans().length * 0.15, o = { ...botOpts(q.type), gap: 0.95, hpMul: hm * (q.boss ? 3 + w * 0.2 : 1), dmgMul: 0.6 + w * 0.035, spdMul: 0.85 + Math.min(0.25, w * 0.01), souls: 0 };
    if (q.boss) { o.boss = true; o.size = 1.6; o.name = t('sv.boss'); o.poiseMul = 3; }
    const e = this.sim.spawn(q.type, 1, x, z, o); e.invuln = 0.6; this.sim.ev({ e: 'fx', k: 'ring', x, z, r: 3, c: '#ff6a4a' }); if (q.boss) this.bossE = e;
  }
  endWave() {
    this.phase = 'break'; this.breakT = 5; stat('survive_waves'); const c = 12 + this.wave * 2; addCoins(c); this.coinsEarned += c; this.say(t('sv.break'), 'win', 1500); sfx('win');
    for (const e of this.humans()) { if (e.dead) this.sim.doRespawn(e); else { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.35); this.sim.ev({ e: 'heal', id: e.id, amt: 0 }); } } this.bossE = null; this.$('.a-boss').hidden = true;
  }
  extraHud() { return ''; }
  spectate() { return this.humans().find(e => !e.dead) || this.me; }
  tick(dt) {
    const info = this.$('.a-info'); const wv = this.role === 'client' ? (this.cst ? this.cst.wv : 0) : this.wave, left = this.role === 'client' ? (this.cst ? this.cst.left : 0) : this.sim.ents.filter(e => e.team === 1 && !e.dead).length + this.queue.length;
    info.innerHTML = `<span>🌊 ${t('sv.wave', { n: wv })}</span><span>☠ ${left} ${t('sv.left')}</span>`;
    if (this.role !== 'client' && this.bossE && !this.bossE.dead) { const bb = this.$('.a-boss'); bb.hidden = false; this.$('.a-boss b').textContent = t('sv.boss'); this.$('.abar.boss i').style.width = (this.bossE.hp / this.bossE.maxHp * 100) + '%'; } else if (this.role !== 'client') this.$('.a-boss').hidden = true;
  }
  async finish() {
    if (this.over) return; this.over = true; const w = this.role === 'client' ? (this.cst ? this.cst.wv : 0) : this.wave - (this.phase === 'wave' ? 1 : 0), reached = Math.max(0, this.wave); hi('survive', reached); S.prog.survive.best = Math.max(S.prog.survive.best || 0, reached); stat('games'); addXp(10 + reached * 6); save(); sfx('lose'); this.say(t('sv.over'), 'dead', 2600); await sleep(2800); if (this.stopped) return;
    const lan = this.role !== 'single', r = await this.app.modal({ title: '☠ ' + t('sv.over'), html: `<p class="msg">${t('sv.reached', { n: reached })}</p><p class="reward">${t('best')}: ${S.prog.survive.best} · 🪙 ${this.coinsEarned}</p>`, buttons: [...(lan ? [] : [{ id: 'again', label: t('rematch'), kind: 'primary' }]), { id: 'home', label: t('home') }], dismissible: false });
    if (this.stopped) return; if (r === 'again') this.app.startMode('survive', this.o); else this.app.exitMode();
  }
  async menu() { if (this.pausing || this.stopped) return; this.pausing = true; if (this.role === 'single') this.paused = true; const r = await this.app.modal({ title: t('paused'), html: '', buttons: [{ id: 'res', label: t('resumeG'), kind: 'primary' }, { id: 'how', label: t('howto') }, { id: 'home', label: t('home') }] }); if (r === 'how') await this.app.howTo('survive'); this.pausing = false; this.paused = false; if (r === 'home') this.app.exitMode(); }
}
// ---------- menus & LAN lobby ----------
const pickRow = cur => `<div class="heroes">${[1, 2, 3, 4, 5, 6].map(i => `<button class="hbtn ${cur === i ? 'on' : ''}" data-pick="${i}"><span>${GLYPH[i]}</span><small>${t('hero.' + i)}</small></button>`).join('')}</div>`;
async function setupMenu(app, kind) {
  const war = kind === 'war', v = { amode: 'solo', team: 'r', piece: String(S.prog.war.piece || 2), size: '8' }; app.setupVals = v; app.setupSync = null;
  const seg = (key, opts, lab) => `<div class="seg">${opts.map(o => `<button class="${String(v[key]) === String(o) ? 'on' : ''}" data-act="seg" data-key="${key}" data-val="${o}" data-nosfx="1">${lab(o)}</button>`).join('')}</div>`;
  for (;;) {
    const r = await app.modal({ title: (war ? '⚔️ ' : '🔥 ') + t(war ? 'war.title' : 'sv.title'), html: `<p class="mdesc">${t('m.' + kind + '.d')}</p><div class="form"><label>${t('war.mode')}</label>${seg('amode', ['solo', 'lan'], o => t(war ? 'war.' + o : 'sv.' + o))}${war ? `<label>${t('war.team')}</label>${seg('team', ['0', 'r', '1'], o => t('team.' + o))}<label>${t('war.size')}</label>${seg('size', ['8', '16'], o => t('war.size' + o))}` : ''}<label>${war ? t('war.piece') : t('war.piece')}</label>${seg('piece', ['1', '2', '3', '4', '5', '6'], o => GLYPH[o] + ' ' + t('hero.' + o))}</div>`, buttons: [{ id: 'go', label: t('start'), kind: 'primary' }, { id: 'how', label: t('howto') }, { id: 'x', label: t('back') }], cls: 'setup' });
    if (r === 'how') { await app.howTo(kind); continue; } if (r !== 'go') return; S.prog.war.piece = +v.piece; save();
    if (v.amode === 'lan') { if (await arenaLobby(app, kind, v)) return; continue; }
    app.startMode(kind, { role: 'single', piece: +v.piece, team: v.team, size: v.size }); return;
  }
}
const myName = () => S.name || (S.settings.lang === 'fa' ? 'بازیکن ' : 'Player ') + (100 + randi(900));
async function arenaLobby(app, kind, v) {
  const r = await app.modal({ title: '📶 ' + t('lb.title'), html: `<p class="mdesc">${t('lan.hint')}</p>`, buttons: [{ id: 'host', label: t('lan.host'), kind: 'primary' }, { id: 'join', label: t('lan.join') }, { id: 'x', label: t('back') }] });
  if (r === 'host') return lobbyHost(app, kind, v); if (r === 'join') return lobbyJoin(app, kind, v); return false;
}
function lobbyBody(st, mePid, kind, host, ips) {
  return `${ips ? `<p class="mdesc">${t('lan.yourip')}</p><div class="ipbox">${ips.map(i => `<b>${esc(i)}</b>`).join('') || '<b>—</b>'}</div>` : ''}<label class="flab">${t('lb.players')}</label><div class="plist">${st.map(p => `<div class="prow ${p.pid === mePid ? 'me' : ''}"><i class="tdot t${p.team}"></i><b>${esc(p.name)}</b><span class="gl0">${GLYPH[p.piece]}</span></div>`).join('')}</div><label class="flab">${t('lb.pick')}</label>${pickRow((st.find(p => p.pid === mePid) || {}).piece)}${kind === 'war' ? `<button class="btn wide" data-team="1">⇄ ${t('lb.team')}</button>` : ''}${host && st.length < 2 && kind === 'war' ? `<p class="msg wait">${t('lb.need')}</p>` : ''}`;
}
async function lobbyHost(app, kind, v) {
  let link; try { link = await Net.host(); } catch (e) { app.toast('⚠ ' + (e.message || e), 'bad'); return false; } const ips = await Net.ips(), name = myName(); Net.beacon({ mode: kind, name });
  const players = [{ pid: 0, name, piece: +v.piece, team: kind === 'war' ? (v.team === 'r' ? 0 : +v.team) : 0 }];
  const push = () => link.send({ k: 'lobby', players });
  const p = app.modal({ title: '📶 ' + t('lb.title'), html: '<div class="lbody"></div>', buttons: [{ id: 'go', label: t('lb.start'), kind: 'primary' }, { id: 'x', label: t('cancel') }], dismissible: false }); const el = app.modalEl, body = el.querySelector('.lbody');
  const render = () => { body.innerHTML = lobbyBody(players, 0, kind, true, ips); }; render();
  el.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) { players[0].piece = +b.dataset.pick; render(); push(); } const tm = e.target.closest('[data-team]'); if (tm) { players[0].team ^= 1; render(); push(); } });
  link.onmsg = (m, id) => { let g = players.find(x => x.pid === id); if (m.k === 'hello' && !g) { const t0 = players.filter(x => x.team === 0).length, t1 = players.length - t0; players.push({ pid: id, name: m.name || t('guest'), piece: 2, team: kind === 'war' ? (t1 < t0 ? 1 : 0) : 0 }); link.send({ k: 'welcome', pid: id }, id); render(); push(); } else if (m.k === 'pick' && g) { g.piece = +m.piece; if (kind === 'war' && m.team != null) g.team = +m.team; render(); push(); } };
  link.onclose = id => { const i = players.findIndex(x => x.pid === id); if (i > 0) { players.splice(i, 1); render(); push(); } };
  const res = await p; Net.stopBeacon(); if (res !== 'go') { link.close(); return false; }
  link.send({ k: 'start', kind, players, size: v.size }); app.startMode(kind, { role: 'host', link, pid: 0, players, size: v.size }); return true;
}
async function lobbyJoin(app, kind, v) {
  const name = myName(); let ip = S.prog.lastIp || ''; const found = new Map();
  const p = app.modal({ title: '📶 ' + t('lan.join'), html: `<label class="flab">${t('lb.ip')}</label><input id="ipin" class="ipin" inputmode="decimal" dir="ltr" placeholder="192.168.1.5" value="${esc(ip)}"><div id="rooms" class="rooms"><small>${t('lan.none')}</small></div>`, buttons: [{ id: 'go', label: t('lb.join'), kind: 'primary' }, { id: 'x', label: t('cancel') }], dismissible: false }); const el = app.modalEl, rooms = el.querySelector('#rooms'), inp = el.querySelector('#ipin');
  Net.discover((rip, info) => { if (found.has(rip)) return; found.set(rip, info); rooms.innerHTML = [...found].map(([a, i]) => `<button class="room" data-ip="${esc(a)}">${i.mode === 'war' ? '⚔️' : '🔥'} ${esc(i.name || a)} <small>${esc(a)}</small></button>`).join(''); rooms.querySelectorAll('.room').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.ip; })); });
  const r = await p; Net.stopDiscover(); if (r !== 'go') return false; ip = inp.value.trim(); S.prog.lastIp = ip; app.toast(t('lan.connecting'));
  let link; try { link = await Net.join(ip); } catch (e) { app.toast(t('lan.fail'), 'bad'); return false; }
  let players = [], pid = -1, startMsg = null;
  const w = app.modal({ title: '📶 ' + t('lb.title'), html: '<div class="lbody"></div><p class="msg wait">' + t('lan.waitStart') + '</p>', buttons: [{ id: 'x', label: t('cancel') }], dismissible: false }); const wel = app.modalEl, body = wel.querySelector('.lbody');
  const render = () => { body.innerHTML = lobbyBody(players, pid, kind, false, null); };
  wel.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) link.send({ k: 'pick', piece: +b.dataset.pick }); const tm = e.target.closest('[data-team]'); if (tm) { const me = players.find(x => x.pid === pid); if (me) link.send({ k: 'pick', piece: me.piece, team: me.team ^ 1 }); } });
  link.onmsg = m => { if (m.k === 'welcome') pid = m.pid; else if (m.k === 'lobby') { players = m.players; render(); } else if (m.k === 'start') { startMsg = m; wel.close('go'); } };
  link.onclose = () => wel.close('x'); link.send({ k: 'hello', name });
  const r2 = await w; if (r2 !== 'go' || !startMsg) { link.close(); return false; }
  app.startMode(startMsg.kind, { role: 'client', link, pid, players: startMsg.players, size: startMsg.size }); return true;
}
export const warImpl = { menu: a => setupMenu(a, 'war'), start: (a, o) => new WarGame(a, o).start() };
export const surviveImpl = { menu: a => setupMenu(a, 'survive'), start: (a, o) => new SurviveGame(a, o).start() };
