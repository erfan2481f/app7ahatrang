// Souls mode: "Pale Kingdom" - become a piece, fight enemies and bosses on a cursed chessboard.
import * as THREE from 'three';
import { ArenaBase } from './base.js';
import { ArenaSim, ENEMY_ATK, STATS, ATK, HALF, TILE } from './sim.js';
import { t, addStrings } from '../core/i18n.js';
import { S, save, addCoins, addGems, addXp, stat } from '../core/save.js';
import { sfx, music, vibrate } from '../core/audio.js';
import { rng, hashStr, sleep, esc } from '../core/util.js';
import { GLYPH } from '../render/pieces.js';
import { getItem } from '../data/catalog.js';
addStrings({
  'sl.title': 'قلمرو رنگ‌پریده', 'sl.hero': 'مهره‌ی قهرمان', 'sl.areas': 'مناطق', 'sl.locked': 'قفل', 'sl.cleared': 'پاک‌شده', 'sl.souls': 'روح', 'sl.rest': 'آتش‌گاه', 'sl.levelup': 'ارتقا', 'sl.vit': 'جان', 'sl.end': 'نیرو', 'sl.str': 'قدرت', 'sl.lvl': 'سطح', 'sl.cost': 'هزینه', 'sl.died': 'مُردی', 'sl.victory': 'پیروزی به دست آمد', 'sl.bonfire': 'آتش‌گاه روشن شد', 'sl.nextArea': 'منطقه‌ی بعد', 'sl.again': 'دوباره بجنگ', 'sl.recover': 'ارواح گمشده‌ات رو پس گرفتی', 'sl.fog': 'به مه‌ی نبرد وارد شدی', 'sl.phase2': 'خشم!', 'sl.rewards': 'پاداش', 'sl.allDone': 'همه‌ی باس‌ها شکست خوردن!', 'sl.ng': 'بازی جدید+ باز شد',
  'a.0': 'حیاط خاکستری', 'a.1': 'کلیسای یخ‌زده', 'a.2': 'قلعه‌ی آتش', 'a.3': 'تهی ژرف', 'b.bastion': 'باستیون، غول رخ', 'b.seraph': 'سرافیم، اسقف سپید', 'b.queen': 'ملکه‌ی رنگ‌پریده', 'b.king': 'پادشاه تهی',
  'hero.1': 'پیاده', 'hero.2': 'اسب', 'hero.3': 'فیل', 'hero.4': 'رخ', 'hero.5': 'وزیر', 'hero.6': 'شاه', 'btn.atk': 'ضربه', 'lockon': 'قفل هدف',
  'h.souls': 'سبک سولز::تو یک مهره‌ی شطرنج هستی و باید در زمین نفرین‌شده با دشمن‌ها و باس‌ها بجنگی. با جوی‌استیک چپ حرکت کن و با کشیدن انگشت روی صفحه دوربین رو بچرخون.\nدکمه‌ها::⚔️ ضربه‌ی سریع، 🔨 ضربه‌ی سنگین، ✨ مهارت ویژه‌ی مهره‌ات، 💨 غلت (در لحظه‌ی غلت آسیب نمی‌بینی)، 🛡 سپر، 🎯 قفل‌کردن روی دشمن، 🧪 معجون.\nنیرو (نوار زرد)::هر ضربه و غلت نیرو مصرف می‌کنه. اگه نیرو تموم بشه نمی‌تونی حمله کنی؛ کمی صبر کن تا پر بشه.\nدشمن‌ها و باس‌ها::قبل از هر حمله‌ی دشمن ناحیه‌ی قرمز نشون داده می‌شه؛ ازش خارج شو یا غلت بزن. بعد از شکست دادن باس منطقه‌ی بعدی باز می‌شه.\nآتش‌گاه::کنار آتش‌گاه 🔥 برو تا استراحت کنی، معجون‌ها پر بشن و با ارواحت (💠) جان، نیرو و قدرتت رو ارتقا بدی. اگه بمیری ارواحت می‌افته؛ برو و پس بگیر!',
}, {
  'sl.title': 'Pale Kingdom', 'sl.hero': 'Hero piece', 'sl.areas': 'Areas', 'sl.locked': 'Locked', 'sl.cleared': 'Cleared', 'sl.souls': 'Souls', 'sl.rest': 'Bonfire', 'sl.levelup': 'Level up', 'sl.vit': 'Vitality', 'sl.end': 'Endurance', 'sl.str': 'Strength', 'sl.lvl': 'Lv', 'sl.cost': 'Cost', 'sl.died': 'YOU DIED', 'sl.victory': 'VICTORY ACHIEVED', 'sl.bonfire': 'Bonfire lit', 'sl.nextArea': 'Next area', 'sl.again': 'Fight again', 'sl.recover': 'You recovered your lost souls', 'sl.fog': 'You entered the fog of battle', 'sl.phase2': 'ENRAGED!', 'sl.rewards': 'Rewards', 'sl.allDone': 'All bosses defeated!', 'sl.ng': 'New Game+ unlocked',
  'a.0': 'Ashen Courtyard', 'a.1': 'Frozen Cathedral', 'a.2': 'Ember Keep', 'a.3': 'The Deep Void', 'b.bastion': 'Bastion, the Rook Golem', 'b.seraph': 'Seraph, the Pale Bishop', 'b.queen': 'The Pale Queen', 'b.king': 'The Hollow King',
  'hero.1': 'Pawn', 'hero.2': 'Knight', 'hero.3': 'Bishop', 'hero.4': 'Rook', 'hero.5': 'Queen', 'hero.6': 'King', 'btn.atk': 'Attack', 'lockon': 'Lock on',
  'h.souls': 'Souls-like::You are a chess piece fighting enemies and bosses on a cursed board. Move with the left stick and drag the screen to rotate the camera.\nButtons::⚔️ quick attack, 🔨 heavy attack, ✨ your piece special, 💨 roll (invincible while rolling), 🛡 block, 🎯 lock-on, 🧪 flask.\nStamina (yellow bar)::Attacks and rolls use stamina. At zero you cannot attack; wait for it to refill.\nEnemies & bosses::A red zone shows every enemy attack before it lands; leave it or roll through. Beat the boss to open the next area.\nBonfire::Walk to the bonfire 🔥 to rest, refill flasks and spend souls (💠) on vitality, endurance and strength. If you die your souls drop where you fell; go get them back!',
});
const AREAS = [
  { theme: 'royal', mul: 1, boss: 'bastion', en: { hpawn: 6, hbishop: 2, hknight: 1 } }, { theme: 'frost', mul: 1.4, boss: 'seraph', en: { hpawn: 4, hbishop: 3, hknight: 3, hrook: 1 } },
  { theme: 'inferno', mul: 1.9, boss: 'queen', en: { hpawn: 3, hbishop: 3, hknight: 3, hrook: 3 } }, { theme: 'space', mul: 2.5, boss: 'king', en: { hknight: 4, hbishop: 4, hrook: 4, hpawn: 3 } },
];
const EN = {
  hpawn: { type: 1, hp: 1, souls: 14, moves: [['atk', 0, 3.4, 1]], aggro: 15, spd: 0.82 }, hbishop: { type: 3, hp: 1, souls: 26, moves: [['atk', 5, 20, 1]], aggro: 20, spd: 0.9, keepMin: 9, keepMax: 15 },
  hknight: { type: 2, hp: 1.1, souls: 40, moves: [['atk', 0, 3.9, 1], ['skill', 4.5, 9, 0.7]], aggro: 16, spd: 0.95 }, hrook: { type: 4, hp: 1.15, souls: 64, moves: [['atk', 0, 4.5, 1], ['heavy', 0, 5.6, 0.5]], aggro: 14, spd: 0.8 },
};
const BOSS = {
  bastion: { type: 4, size: 1.9, hp: 950, souls: 700, speed: 0.85, set: { slam: { w: 0.95, a: 0.12, r: 0.9, shape: 'circle', dmg: 34, range: 6.2, off: 4, kb: 12, stun: 0.4 }, sweep: { w: 0.8, a: 0.14, r: 0.8, shape: 'arc', dmg: 28, range: 6.5, arc: 200, kb: 10 }, charge: { w: 0.85, a: 0.42, r: 0.9, shape: 'dash', dmg: 34, dist: 20, wid: 4, kb: 14 }, quake: { w: 1.2, a: 0.1, r: 1.0, shape: 'circle', dmg: 30, range: 12, off: 0, kb: 10 } },
    moves: [['slam', 0, 8, 1], ['sweep', 0, 7, 1], ['charge', 8, 26, 1.2]], p2: [['quake', 0, 14, 0.9]], gap: 0.9 },
  seraph: { type: 3, size: 1.7, hp: 1100, souls: 1100, speed: 0.9, set: { orbs: { w: 0.8, a: 0.02, r: 0.8, shape: 'proj', dmg: 20, spd: 13, pr: 0.9, life: 2.4, n: 3, spread: 20, kb: 5 }, beamx: { w: 1.5, a: 0.6, r: 1.0, shape: 'beam', dmg: 34, len: 38, wid: 3.6, multi: 1, kb: 6, cd: 7 }, blink: { w: 0.45, a: 0.18, r: 0.7, shape: 'blink', dmg: 26, range: 5.5, arc: 150, kb: 8, cd: 5 }, summon: { w: 1.0, a: 0.1, r: 0.8, shape: 'summon', n: 2, cd: 14 } },
    moves: [['orbs', 5, 30, 1.2], ['beamx', 0, 40, 0.9], ['blink', 6, 30, 0.9]], p2: [['summon', 0, 99, 0.5]], gap: 0.8, keepMin: 7, keepMax: 14 },
  queen: { type: 5, size: 1.55, hp: 1300, souls: 1600, speed: 1.05, set: { flurry: { w: 0.3, a: 0.1, r: 0.18, shape: 'arc', dmg: 16, range: 4.6, arc: 120, lunge: 2, kb: 3, rep: 3 }, lunge: { w: 0.5, a: 0.14, r: 0.5, shape: 'arc', dmg: 30, range: 5.2, arc: 60, lunge: 5, kb: 8 }, diag: { w: 0.55, a: 0.3, r: 0.5, shape: 'dash', dmg: 28, dist: 16, wid: 3, kb: 9 }, decree: { w: 0.8, a: 0.12, r: 0.9, shape: 'circle', dmg: 34, range: 9, off: 0, kb: 10, cd: 6 }, blink: { w: 0.4, a: 0.18, r: 0.6, shape: 'blink', dmg: 32, range: 5.5, arc: 150, kb: 9, cd: 6 } },
    moves: [['flurry', 0, 5, 1.5], ['lunge', 3, 9, 1], ['diag', 6, 22, 1], ['decree', 0, 9, 0.8]], p2: [['blink', 6, 26, 1]], gap: 0.55 },
  king: { type: 6, size: 1.9, hp: 1800, souls: 2600, speed: 0.85, set: { greatsword: { w: 0.9, a: 0.14, r: 0.9, shape: 'arc', dmg: 40, range: 7.2, arc: 170, lunge: 2, kb: 12, stun: 0.5 }, overhead: { w: 1.0, a: 0.12, r: 1.0, shape: 'circle', dmg: 36, range: 5.5, off: 4, kb: 12 }, wave: { w: 1.0, a: 0.05, r: 0.9, shape: 'wave', dmg: 30, spd: 15, pr: 2.4, life: 2.0, kb: 10 }, summon: { w: 1.2, a: 0.1, r: 0.9, shape: 'summon', n: 3, cd: 16 } },
    moves: [['greatsword', 0, 8, 1.5], ['overhead', 0, 9, 1], ['wave', 7, 28, 1.1], ['summon', 0, 99, 0.4]], p2: [], gap: 0.8 },
};
const HERO_SPD = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 };
class SoulsGame extends ArenaBase {
  constructor(a, o) { super(a, o); o.souls = true; this.ai = o.area || 0; this.areaDef = AREAS[this.ai]; this.pr = S.prog.souls; this.bank = this.pr.bank || 0; }
  async start() {
    const a = this.app, ar = this.areaDef; this.sim = new ArenaSim({ stamina: true }); this.sim.gate = { z: -9, state: 'open' }; this.initView(ar.theme, Math.PI, { souls: true, dist: 14.5 });
    this.view.cp = 0.5; this.bonfire = { x: 7, z: 20.5 }; this.buildProps(); this.spawnHero(); this.spawnEnemies(); this.spawnBoss(); this.flasks = this.maxFlasks();
    this.sim.onKill = (v, k) => this.onKill(v, k); this.ctl.cb.flask = () => this.flask(); this.ctl.cb.lock = () => this.toggleLock();
    this.restBtn = this.$('.a-rest'); this.restBtn.addEventListener('click', () => { sfx('click'); this.restMenu(); });
    music('boss'); await a.firstTimeHowTo('souls'); this.say(t('a.' + this.ai), 'area', 2600); return this;
  }
  hudHtml() { return super.hudHtml() + `<button class="gbtn a-rest" hidden>🔥</button>`; }
  extraHud() { return ''; }
  btnList() { return [['atk', '⚔️', 'big'], ['heavy', '🔨', ''], ['skill', '✨', ''], ['dodge', '💨', ''], ['block', '🛡', ''], ['flask', '🧪', ''], ['lock', '🎯', '']]; }
  maxFlasks() { return 4 + Math.floor(this.pr.lvl.end / 3); }
  heroStats() { const l = this.pr.lvl; return { hpMul: 1 + l.vit * 0.07, stam: 100 + l.end * 6, dmgMul: 1 + l.str * 0.06 }; }
  spawnHero() { const h = this.heroStats(), type = (+this.pr.hero >= 1 && +this.pr.hero <= 6) ? +this.pr.hero : 2; this.me = this.sim.spawn(type, 0, 0, 19, { ctrl: 'local', ai: false, kind: 'hero', yaw: Math.PI, hpMul: h.hpMul * 1.0, stam: h.stam, dmgMul: h.dmgMul }); this.view.cy = Math.PI; this.skillCd = (ATK[type].skill || {}).cd || 5; this.view.setSelf(this.me.id); }
  spawnEnemies() {
    const ar = this.areaDef, r = rng(hashStr('souls' + this.ai)), placed = []; this.enemies = [];
    for (const [k, n] of Object.entries(ar.en)) for (let i = 0; i < n; i++) {
      let x = 0, z = 0, ok = false; for (let tr = 0; tr < 40 && !ok; tr++) { x = (r() * 2 - 1) * 20; z = -4 + r() * 18; ok = Math.hypot(x, z - 19) > 11 && placed.every(p => Math.hypot(p[0] - x, p[1] - z) > 5); } placed.push([x, z]);
      const c = EN[k]; const e = this.sim.spawn(c.type, 1, x, z, { kind: k, atkSet: ENEMY_ATK[k], hpMul: c.hp * ar.mul, dmgMul: 1 + this.ai * 0.28, spdMul: c.spd, souls: Math.round(c.souls * (1 + this.ai * 0.5)), hold: true, aggro: c.aggro, react: 0.4, gap: 0.9, moves: c.moves, keepMin: c.keepMin, keepMax: c.keepMax, leash: 32, yaw: r() * 6.28, dodgeP: 0.1 }); this.enemies.push(e);
    }
  }
  spawnBoss() {
    const ar = this.areaDef, b = BOSS[ar.boss], st = STATS[b.type]; this.bossDef = b; const hpMul = b.hp / (st.hp * b.size * 0.9);
    this.boss = this.sim.spawn(b.type, 1, 0, -17, { kind: 'boss', boss: true, size: b.size, name: t('b.' + ar.boss), atkSet: b.set, hpMul, dmgMul: 1 + this.ai * 0.12, spdMul: b.speed, souls: b.souls, hold: true, aggro: 3, react: 0.25, gap: b.gap, moves: b.moves, keepMin: b.keepMin, keepMax: b.keepMax, poiseMul: 4, dodgeP: 0, yaw: 0, keep: true });
    this.boss.speedMul = 1; this.phase2 = false; this.bossOn = false; this.haz = 0;
  }
  buildProps() {
    const st = this.stage, g = this.view.group; const f = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 8), new THREE.MeshBasicMaterial({ color: '#ff9a3a', toneMapped: false, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })); f.position.set(this.bonfire.x, 1.5, this.bonfire.z); g.add(f); this.flame = f;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.5, 8), new THREE.MeshStandardMaterial({ color: '#2a2018', roughness: 0.9 })); base.position.set(this.bonfire.x, 0.25, this.bonfire.z); g.add(base);
    const gate = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 9), new THREE.MeshBasicMaterial({ color: '#d8e8ff', transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })); gate.position.set(0, 4.5, -9); g.add(gate); this.gateM = gate;
  }
  toggleLock() { if (this.lockT) { this.lockT = null; sfx('click'); return; } const t0 = this.sim.nearest(this.me, 30); if (t0) { this.lockT = t0; sfx('tick'); } }
  flask() { const me = this.me; if (me.dead || this.flasks <= 0 || me.hp >= me.maxHp || me.act) return; this.flasks--; me.hp = Math.min(me.maxHp, me.hp + me.maxHp * 0.5); me.slow = 1.0; sfx('heal'); this.stage.burst(me.x, 1.5, me.z, { n: 18, speed: 1.5, up: 3, size: 0.3, life: 0.8, c1: '#7affb0', c2: '#fff', gravity: -1 }); }
  onKill(v, k) {
    if (v === this.me) return this.onDeath();
    if (v.team === 1 && k === this.me) { this.bank += v.souls; if (v.souls) this.sim.ev({ e: 'sfx', n: 'coin' }); }
    if (v.team === 1 && !v.boss && v.kind !== 'minion') stat('souls_kills'); if (v === this.boss) this.onBossDead();
  }
  async onDeath() {
    if (this.dying) return; this.dying = true; this.stain = { x: this.me.x, z: this.me.z, amt: this.bank }; this.bank = 0; this.lockT = null; this.say(t('sl.died'), 'dead', 3600); sfx('death'); this.stage.shake(0.4, 0.6); await sleep(3600); if (this.stopped) return; this.resetArea(true); this.dying = false;
  }
  resetArea(died) {
    const sim = this.sim; for (const e of sim.ents.slice()) if (e !== this.me && !(e === this.boss && this.boss.dead)) { if (e === this.boss) continue; sim.ev({ e: 'gone', id: e.id }); sim.ents.splice(sim.ents.indexOf(e), 1); } sim.projs.length = 0;
    if (!this.boss.dead) { const b = this.boss; b.hp = b.maxHp; b.x = 0; b.z = -17; b.act = null; b.stun = 0; b.ai.awake = false; b.ai.target = null; b.windMul = 1; b.speedMul = 1; this.phase2 = false; this.bossOn = false; sim.gate.state = 'open'; this.$('.a-boss').hidden = true; if (b.ai.moves.length > this.bossDef.moves.length) b.ai.moves.length = this.bossDef.moves.length; }
    this.spawnEnemies(); const me = this.me; me.dead = false; me.hp = me.maxHp; me.stam = me.maxStam; me.x = 0; me.z = 19; me.yaw = Math.PI; me.invuln = 2; me.st = 'idle'; me.kb.x = me.kb.z = 0; me.act = null; this.flasks = this.maxFlasks(); this.view.cy = Math.PI; sim.ev({ e: 'respawn', id: me.id }); if (!died) this.say(t('sl.bonfire'), 'area', 1800);
  }
  async onBossDead() {
    this.sim.gate.state = 'done'; this.$('.a-boss').hidden = true; this.say(t('sl.victory'), 'win', 4200); sfx('win'); const i = this.ai; this.bank += this.bossDef.souls; this.stage.hitstop(0.4);
    const cl = this.pr.cleared; if (!cl.includes(i)) cl.push(i); const first = this.pr.unlocked <= i + 1; this.pr.unlocked = Math.max(this.pr.unlocked, Math.min(AREAS.length, i + 2)); const coins = 120 * (i + 1), gems = 4 + i * 3; addCoins(coins); addGems(gems); addXp(60 + i * 30); stat('souls_bosses'); this.pr.bank = this.bank; save();
    await sleep(4300); if (this.stopped) return; const last = i >= AREAS.length - 1;
    const r = await this.app.modal({ title: '🏆 ' + t('sl.victory'), html: `<p class="msg">${t('b.' + this.areaDef.boss)}</p><p class="reward">${t('sl.rewards')}: 🪙 ${coins} · 💎 ${gems} · 💠 ${this.bossDef.souls}</p>${last ? `<p class="msg">${t('sl.allDone')}</p>` : ''}`, buttons: [...(last ? [] : [{ id: 'next', label: t('sl.nextArea'), kind: 'primary' }]), { id: 'again', label: t('sl.again') }, { id: 'home', label: t('home') }], dismissible: false });
    if (this.stopped) return; if (r === 'next') this.app.startMode('souls', { area: i + 1 }); else if (r === 'again') this.app.startMode('souls', { area: i }); else this.app.exitMode();
  }
  preStep(dt) {
    const sim = this.sim, me = this.me, b = this.boss; if (!me || me.dead) return;
    if (!this.bossOn && !b.dead && sim.gate.state === 'open' && me.z < sim.gate.z - 0.8) { this.bossOn = true; sim.gate.state = 'closed'; b.ai.awake = true; b.ai.target = me; this.$('.a-boss').hidden = false; this.$('.a-boss b').textContent = t('b.' + this.areaDef.boss); this.say(t('b.' + this.areaDef.boss), 'boss', 2800); sfx('boss'); this.stage.shake(0.4, 0.8); }
    if (this.bossOn && !b.dead) {
      if (!this.phase2 && b.hp < b.maxHp * 0.5) { this.phase2 = true; b.windMul = 0.8; b.speedMul = 1.2; b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.04); for (const m of this.bossDef.p2) b.ai.moves.push({ slot: m[0], min: m[1], max: m[2], wt: m[3], cd: 0, cdt: (b.atkSet[m[0]] && b.atkSet[m[0]].cd) || 5 }); this.say(t('sl.phase2'), 'boss', 1600); sim.ev({ e: 'shake', m: 0.6 }); sim.ev({ e: 'sfx', n: 'boss' }); }
      if (this.phase2 && this.ai === 3) { this.haz -= dt; if (this.haz <= 0 && !sim.haz) { this.haz = 6.5; sim.startHazard(Math.random() < 0.5 ? 0 : 1, 1.7, 36); } }
    }
    if (this.stain && Math.hypot(me.x - this.stain.x, me.z - this.stain.z) < 2.6) { this.bank += this.stain.amt; this.stain = null; this.say(t('sl.recover'), 'area', 1800); sfx('coin'); }
  }
  tick(dt) {
    const me = this.me, near = me && !me.dead && Math.hypot(me.x - this.bonfire.x, me.z - this.bonfire.z) < 5.5; this.restBtn.hidden = !near || this.bossOn; this.flame.scale.set(1 + Math.sin(this.stage.time * 12) * 0.08, 1 + Math.sin(this.stage.time * 9) * 0.15, 1);
    if (this.stage.time % 0.1 < dt) this.stage.burst(this.bonfire.x, 2, this.bonfire.z, { n: 1, speed: 0.8, up: 2, size: 0.4, life: 1, c1: '#ffb04a', c2: '#ff4a12', gravity: -2, flat: false, spread: 0.6 });
    const gm = this.gateM.material; gm.opacity = this.sim.gate.state === 'closed' ? 0.28 + Math.sin(this.stage.time * 3) * 0.08 : this.sim.gate.state === 'done' ? 0 : 0.07;
    if (this.stain) { const s = this.stain; if (this.stage.time % 0.08 < dt) this.stage.burst(s.x, 1, s.z, { n: 1, speed: 0.4, up: 2, size: 0.45, life: 1, c1: '#9ad8ff', c2: '#fff', gravity: -1 }); }
    const info = this.$('.a-info'); info.innerHTML = `<span>💠 ${Math.floor(this.bank)}</span><span>🧪 ${this.flasks}</span>`;
    if (this.bossOn && !this.boss.dead) this.$('.abar.boss i').style.width = Math.max(0, this.boss.hp / this.boss.maxHp * 100) + '%';
    if (this.lockT && (this.lockT.dead || Math.hypot(this.lockT.x - me.x, this.lockT.z - me.z) > 38)) this.lockT = null;
    const sk = this.ctl.btns.lock; if (sk) sk.classList.toggle('on', !!this.lockT);
  }
  async restMenu() {
    if (this.paused || this.me.dead) return; this.paused = true; this.resetArea(false); sfx('bell');
    for (;;) {
      const l = this.pr.lvl, tot = l.vit + l.end + l.str, cost = Math.round(80 + 55 * tot);
      const row = (k, ic) => `<div class="lvrow"><span>${ic} ${t('sl.' + k)}</span><b>${t('sl.lvl')} ${l[k]}</b><button class="btn ${this.bank >= cost ? 'primary' : ''}" data-m="${k}" ${this.bank >= cost ? '' : 'disabled'}>＋ ${cost}</button></div>`;
      const r = await this.app.modal({ title: '🔥 ' + t('sl.rest'), html: `<p class="msg">💠 ${t('sl.souls')}: <b>${Math.floor(this.bank)}</b></p>${row('vit', '❤️')}${row('end', '⚡')}${row('str', '💪')}`, buttons: [{ id: 'done', label: t('continue'), kind: 'primary' }], dismissible: false });
      if (r === 'vit' || r === 'end' || r === 'str') { this.bank -= cost; l[r]++; sfx('buy'); const me = this.me, old = me.maxHp; const h = this.heroStats(); me.maxHp = Math.round(STATS[me.type].hp * h.hpMul); me.hp += me.maxHp - old; me.maxStam = h.stam; me.dmgMul = h.dmgMul; this.flasks = this.maxFlasks(); continue; }
      break;
    }
    this.pr.bank = this.bank; save(); this.paused = false;
  }
  async menu() {
    if (this.pausing || this.stopped) return; this.pausing = true; this.paused = true; const r = await this.app.modal({ title: t('paused'), html: '', buttons: [{ id: 'res', label: t('resumeG'), kind: 'primary' }, { id: 'how', label: t('howto') }, { id: 'home', label: t('home') }] });
    if (r === 'how') await this.app.howTo('souls'); this.pausing = false; this.paused = false; if (r === 'home') { this.pr.bank = this.bank; save(); this.app.exitMode(); }
  }
  stop() { this.pr.bank = this.bank; save(); super.stop(); }
}
export const soulsImpl = {
  async menu(app) {
    for (;;) {
      const pr = S.prog.souls, hero = (+pr.hero >= 1 && +pr.hero <= 6) ? +pr.hero : 2;
      const r = await app.modal({ title: '💀 ' + t('sl.title'), html: `<p class="mdesc">${t('m.souls.d')}</p><label class="flab">${t('sl.hero')}</label><div class="heroes">${[1, 2, 3, 4, 5, 6].map(i => `<button class="hbtn ${hero === i ? 'on' : ''}" data-m="hero:${i}"><span>${GLYPH[i]}</span><small>${t('hero.' + i)}</small></button>`).join('')}</div><label class="flab">${t('sl.areas')}</label><div class="areas">${AREAS.map((a, i) => `<button class="abtn ${i < pr.unlocked ? '' : 'lock'} ${pr.cleared.includes(i) ? 'done' : ''}" data-m="area:${i}" ${i < pr.unlocked ? '' : 'disabled'}><b>${i + 1}</b><span>${t('a.' + i)}</span><small>${i >= pr.unlocked ? '🔒' : pr.cleared.includes(i) ? '✔' : '⚔'}</small></button>`).join('')}</div>`, buttons: [{ id: 'how', label: t('howto') }, { id: 'x', label: t('back') }], cls: 'souls' });
      if (!r || r === 'x') return; if (r === 'how') { await app.howTo('souls'); continue; }
      if (r.startsWith('hero:')) { pr.hero = +r.slice(5); save(); continue; } if (r.startsWith('area:')) { app.startMode('souls', { area: +r.slice(5) }); return; }
    }
  },
  start: (a, o) => new SoulsGame(a, o).start(),
};
