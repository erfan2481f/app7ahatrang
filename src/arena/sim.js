// Arena combat simulation (pure logic, no rendering): used by Souls, Piece War and Survival. Runs on the host / single player.
import { clamp, rand, randi, pick, angDiff } from '../core/util.js';
export const TILE = 6, HALF = 24, SC = 2.6;
const R = Math.PI / 180;
export const STATS = { 1: { hp: 70, spd: 7.6, r: 0.95, poise: 25 }, 2: { hp: 105, spd: 7.0, r: 1.05, poise: 35 }, 3: { hp: 85, spd: 6.6, r: 1.05, poise: 25 }, 4: { hp: 175, spd: 5.4, r: 1.25, poise: 60 }, 5: { hp: 140, spd: 8.0, r: 1.15, poise: 35 }, 6: { hp: 235, spd: 4.9, r: 1.35, poise: 70 } };
export const ATK = {
  1: { atk: { w: 0.14, a: 0.08, r: 0.22, shape: 'arc', dmg: 9, range: 3.0, arc: 80, lunge: 1.6, kb: 2, stam: 9 }, heavy: { w: 0.42, a: 0.12, r: 0.5, shape: 'arc', dmg: 22, range: 4.2, arc: 50, lunge: 4.2, kb: 7, stam: 24 }, skill: { w: 0.12, a: 0.22, r: 0.25, shape: 'dash', dmg: 14, dist: 8, wid: 2.4, kb: 6, cd: 4, stam: 18 } },
  2: { atk: { w: 0.22, a: 0.1, r: 0.3, shape: 'arc', dmg: 14, range: 3.7, arc: 130, lunge: 1, kb: 3, stam: 13 }, heavy: { w: 0.55, a: 0.12, r: 0.6, shape: 'arc', dmg: 33, range: 3.9, arc: 90, lunge: 1.5, kb: 9, stam: 30, stun: 0.4 }, skill: { w: 0.2, a: 0.55, r: 0.35, shape: 'leap', dmg: 26, dist: 8.5, range: 4.2, kb: 9, cd: 5, stam: 22 } },
  3: { atk: { w: 0.25, a: 0.02, r: 0.35, shape: 'proj', dmg: 10, spd: 26, pr: 0.6, life: 0.9, stam: 10 }, heavy: { w: 0.6, a: 0.02, r: 0.55, shape: 'proj', dmg: 26, spd: 15, pr: 1.2, life: 1.6, kb: 7, stam: 26 }, skill: { w: 0.65, a: 0.45, r: 0.4, shape: 'beam', dmg: 26, len: 34, wid: 2.4, snap: 'diag', cd: 6, stam: 22 } },
  4: { atk: { w: 0.36, a: 0.12, r: 0.45, shape: 'arc', dmg: 20, range: 3.9, arc: 125, lunge: 0.8, kb: 6, stam: 17 }, heavy: { w: 0.75, a: 0.15, r: 0.8, shape: 'circle', dmg: 40, range: 5.2, off: 1.6, kb: 11, stam: 34, stun: 0.5 }, skill: { w: 0.4, a: 0.38, r: 0.5, shape: 'dash', dmg: 26, dist: 16, wid: 3, kb: 11, snap: 'card', cd: 6, stam: 22 } },
  5: { atk: { w: 0.12, a: 0.08, r: 0.18, shape: 'arc', dmg: 11, range: 3.5, arc: 110, lunge: 1.2, kb: 2, stam: 8 }, heavy: { w: 0.4, a: 0.1, r: 0.45, shape: 'arc', dmg: 29, range: 5, arc: 60, lunge: 3.2, kb: 6, stam: 26 }, skill: { w: 0.5, a: 0.12, r: 0.45, shape: 'circle', dmg: 32, range: 7.5, off: 0, kb: 9, cd: 7, stam: 22 } },
  6: { atk: { w: 0.3, a: 0.1, r: 0.4, shape: 'arc', dmg: 17, range: 3.8, arc: 125, lunge: 0.8, kb: 4, stam: 15 }, heavy: { w: 0.6, a: 0.12, r: 0.7, shape: 'arc', dmg: 35, range: 4.1, arc: 150, lunge: 1, kb: 9, stam: 32, stun: 0.4 }, skill: { w: 0.5, a: 0.1, r: 0.5, shape: 'rally', heal: 55, cd: 12, stam: 20 } },
};
const BUF = { atk: 1, heavy: 1, skill: 1, dodge: 1 };
export const SLOT = { atk: 1, heavy: 2, skill: 3, x: 4 };
const AIMOVES = { 1: [['atk', 0, 3.0, 1], ['heavy', 0, 4, 0.25], ['skill', 5, 11, 0.6]], 2: [['atk', 0, 3.6, 1], ['heavy', 0, 3.8, 0.3], ['skill', 4.5, 9, 0.7]], 3: [['atk', 3, 22, 1], ['heavy', 6, 18, 0.25], ['skill', 6, 26, 0.55, 'diag']], 4: [['atk', 0, 3.8, 1], ['heavy', 0, 5, 0.35], ['skill', 6, 15, 0.5, 'card']], 5: [['atk', 0, 3.4, 1], ['heavy', 0, 4.8, 0.3], ['skill', 0, 6.5, 0.6]], 6: [['atk', 0, 3.7, 1], ['heavy', 0, 4, 0.4], ['skill', 0, 99, 0.3, 'rally']] };
const snap = (y, kind) => { const step = Math.PI / 2, off = kind === 'diag' ? Math.PI / 4 : 0; return Math.round((y - off) / step) * step + off; };
export class ArenaSim {
  constructor(rules = {}) { this.rules = { stamina: false, friendly: false, ...rules }; this.ents = []; this.projs = []; this.events = []; this.time = 0; this.nid = 1; this.pid = 1; this.gate = null; this.haz = null; this.onKill = null; }
  ev(o) { this.events.push(o); }
  byId(id) { return this.ents.find(e => e.id === id); }
  spawn(type, team, x, z, o = {}) {
    const st = STATS[type], size = o.size || 1, hp = Math.round(st.hp * (o.hpMul || 1) * (o.size ? size * 0.9 : 1));
    const e = { id: this.nid++, type, team, name: o.name || '', kind: o.kind || '', ctrl: o.ctrl || 'ai', x, z, vx: 0, vz: 0, yaw: o.yaw ?? (team ? 0 : Math.PI), r: st.r * size, size, hp, maxHp: hp, stam: o.stam || 100, maxStam: o.stam || 100, stamDelay: 0, spd: st.spd * (o.spdMul || 1), poise: st.poise * (o.poiseMul || 1), maxPoise: st.poise * (o.poiseMul || 1),
      dmgMul: o.dmgMul || 1, defMul: o.defMul || 1, buf: { atk: 0, heavy: 0, skill: 0, dodge: 0 }, in: { mx: 0, mz: 0, face: null, block: false }, act: null, dodge: null, st: 'idle', slot: 0, ph: '', prog: 0, jump: 0, stun: 0, iframes: 0, invuln: 0, flash: 0, cd: { skill: 0 }, dcd: 0, kb: { x: 0, z: 0 }, dead: false, deadT: 0, respawn: 0, canRespawn: !!o.canRespawn, kills: 0, home: { x, z }, ai: null, boss: !!o.boss, souls: o.souls || 0, owner: o.owner || 0, windMul: 1, atkSet: o.atkSet || null, flasks: 0, slow: 0, lockT: 0 };
    if (o.ai !== false && e.ctrl === 'ai') this.makeAi(e, o);
    this.ents.push(e); this.ev({ e: 'spawn', id: e.id, type, team, name: e.name, maxHp: hp, size, boss: e.boss ? 1 : 0, owner: e.owner, kind: e.kind }); return e;
  }
  makeAi(e, o) {
    const set = e.atkSet || ATK[e.type], moves = (o.moves || AIMOVES[e.type]).map(m => ({ slot: m[0], min: m[1], max: o.rangeMul ? m[2] * o.rangeMul : m[2], wt: m[3], cd: rand(0, 1.5), cdt: (set[m[0]] && set[m[0]].cd) || (m[0] === 'heavy' ? 2.5 : 0.2), cond: m[4] }));
    e.ai = { t: 0, react: o.react || 0.3, target: null, aggro: o.aggro || 60, moves, wait: rand(0.2, 1), gap: o.gap || 0.5, keepMin: o.keepMin || 0, keepMax: o.keepMax || 0, strafe: Math.random() < 0.5 ? 1 : -1, sT: rand(1, 3), dodgeP: o.dodgeP ?? 0.25, hold: !!o.hold, awake: !o.hold, leash: o.leash || 0 };
  }
  foes(e) { return this.ents.filter(t => !t.dead && !t.ghost && (this.rules.friendly || t.team !== e.team)); }
  nearest(e, maxD, filter) { let b = null, bd = maxD * maxD; for (const t of this.ents) { if (t.dead || t.team === e.team || t.ghost || (filter && !filter(t))) continue; const d = (t.x - e.x) ** 2 + (t.z - e.z) ** 2; if (d < bd) { bd = d; b = t; } } return b; }
  press(e, k) { e.buf[k] = 0.28; }
  update(dt) {
    this.time += dt;
    for (const e of this.ents) this.step(e, dt);
    this.separate(); this.stepProj(dt); this.hazard(dt);
    for (let i = this.ents.length - 1; i >= 0; i--) { const e = this.ents[i]; if (e.dead) { e.deadT += dt; if (e.deadT > 3.5 && !e.canRespawn && !e.keep) { this.ev({ e: 'gone', id: e.id }); this.ents.splice(i, 1); } } }
  }
  step(e, dt) {
    if (e.dead) { if (e.respawn > 0) { e.respawn -= dt; if (e.respawn <= 0) this.doRespawn(e); } return; }
    for (const k in e.buf) if (e.buf[k] > 0) e.buf[k] -= dt;
    e.cd.skill = Math.max(0, e.cd.skill - dt); e.dcd = Math.max(0, e.dcd - dt); e.iframes -= dt; e.invuln -= dt; e.flash -= dt; e.slow -= dt; e.stamDelay -= dt;
    if (this.rules.stamina && e.stamDelay <= 0) e.stam = Math.min(e.maxStam, e.stam + (e.in.block ? 14 : 30) * dt);
    e.poise = Math.min(e.maxPoise, e.poise + 18 * dt);
    if (e.ai) this.think(e, dt);
    e.x += e.kb.x * dt; e.z += e.kb.z * dt; const kd = Math.exp(-8 * dt); e.kb.x *= kd; e.kb.z *= kd;
    if (e.stun > 0) { e.stun -= dt; e.st = 'stun'; e.act = null; e.dodge = null; e.jump = 0; this.clampPos(e); return; }
    if (e.act) { this.stepAct(e, dt); this.clampPos(e); return; }
    if (e.dodge) { this.stepDodge(e, dt); this.clampPos(e); return; }
    const b = e.buf, set = e.atkSet || ATK[e.type];
    if (b.dodge > 0 && e.dcd <= 0 && (!this.rules.stamina || e.stam >= 8)) { b.dodge = 0; this.startDodge(e); return; }
    if (b.skill > 0 && e.cd.skill <= 0 && set.skill) { b.skill = 0; if (this.startAtk(e, set.skill, 'skill')) return; }
    if (b.heavy > 0 && set.heavy) { b.heavy = 0; if (this.startAtk(e, set.heavy, 'heavy')) return; }
    if (b.atk > 0 && set.atk) { b.atk = 0; if (this.startAtk(e, set.atk, 'atk')) return; }
    let mx = e.in.mx, mz = e.in.mz; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    const sp = e.spd * (e.in.block ? 0.4 : 1) * (e.slow > 0 ? 0.6 : 1) * (e.boss && e.speedMul ? e.speedMul : 1);
    e.vx += (mx * sp - e.vx) * Math.min(1, 14 * dt); e.vz += (mz * sp - e.vz) * Math.min(1, 14 * dt); e.x += e.vx * dt; e.z += e.vz * dt;
    const want = e.in.face != null ? e.in.face : (ml > 0.2 ? Math.atan2(mx, mz) : null);
    if (want != null) e.yaw += angDiff(e.yaw, want) * Math.min(1, (e.in.face != null ? 12 : 16) * dt);
    e.st = ml > 0.2 ? 'move' : 'idle'; e.slot = 0; e.ph = ''; e.jump = 0; this.clampPos(e);
  }
  clampPos(e) {
    const B = HALF - e.r; e.x = clamp(e.x, -B, B); e.z = clamp(e.z, -B, B);
    if (this.gate && this.gate.state === 'closed' && e.team === 0 && !e.ghost) e.z = Math.min(e.z, this.gate.z - 0.5);
  }
  startDodge(e) { const mx = e.in.mx, mz = e.in.mz, l = Math.hypot(mx, mz); let dx = Math.sin(e.yaw), dz = Math.cos(e.yaw); if (l > 0.2) { dx = mx / l; dz = mz / l; } else { dx = -dx; dz = -dz; } e.dodge = { t: 0, dx, dz, dur: 0.42 }; e.iframes = 0.3; e.dcd = this.rules.stamina ? 0.25 : 0.9; if (this.rules.stamina) { e.stam = Math.max(0, e.stam - 20); e.stamDelay = 0.7; } e.st = 'dodge'; this.ev({ e: 'sfx', n: 'dodge' }); }
  stepDodge(e, dt) { const d = e.dodge; d.t += dt; e.st = 'dodge'; e.prog = d.t / d.dur; const k = 15 * (1 - d.t / d.dur * 0.6); e.x += d.dx * k * dt; e.z += d.dz * k * dt; e.slot = 0; if (d.t >= d.dur) { e.dodge = null; e.st = 'idle'; } }
  autoAim(e, def) {
    const rng = def.range ? def.range + 3.5 : 30; let b = null, bd = 1e9;
    for (const t of this.ents) { if (t.dead || t.team === e.team || t.ghost) continue; const dx = t.x - e.x, dz = t.z - e.z, d = Math.hypot(dx, dz); if (d > rng) continue; const ang = Math.abs(angDiff(e.yaw, Math.atan2(dx, dz))); if (d > 4 && ang > 0.9) continue; const sc = d + ang * 4; if (sc < bd) { bd = sc; b = t; } }
    if (b) e.yaw = Math.atan2(b.x - e.x, b.z - e.z);
  }
  startAtk(e, def, slot) {
    if (this.rules.stamina && e.stam <= 0 && !e.ai) return false;
    if (!e.ai) { if (e.in.face != null && e.in.lock) e.yaw = e.in.face; else this.autoAim(e, def); }
    const dir = def.snap ? snap(e.yaw, def.snap) : e.yaw, w = def.w * (e.windMul || 1);
    e.act = { def, slot, t: 0, ph: 'wind', w, dir, hit: new Set(), rep: def.rep || 0 }; e.slot = SLOT[slot] || 4; e.ph = 'wind';
    if (def.cd) e.cd.skill = def.cd; if (this.rules.stamina && def.stam && !e.ai) { e.stam = Math.max(0, e.stam - def.stam); e.stamDelay = 0.9; }
    if (e.team === 1 || e.boss || e.ai) this.tele(e, def, dir, w);
    if (def.shape === 'proj' || def.shape === 'wave') this.ev({ e: 'sfx', n: 'magic' }); else if (def.shape === 'beam') this.ev({ e: 'sfx', n: 'beam' }); else if (def.shape === 'leap') this.ev({ e: 'sfx', n: 'leap' }); else this.ev({ e: 'sfx', n: 'swing' });
    return true;
  }
  tele(e, def, dir, w) {
    const s = def.shape, o = { e: 'tele', id: e.id, dur: w, x: e.x, z: e.z, yaw: dir };
    if (s === 'arc') { o.sh = 'arc'; o.r = def.range; o.arc = def.arc; } else if (s === 'circle') { o.sh = 'circle'; o.r = def.range; o.x = e.x + Math.sin(dir) * (def.off || 0); o.z = e.z + Math.cos(dir) * (def.off || 0); }
    else if (s === 'dash') { o.sh = 'line'; o.len = def.dist + e.r; o.w = def.wid; } else if (s === 'beam') { o.sh = 'line'; o.len = def.len; o.w = def.wid; if (def.multi) o.multi = 1; }
    else if (s === 'leap') { o.sh = 'circle'; o.r = def.range; o.x = e.x + Math.sin(dir) * def.dist; o.z = e.z + Math.cos(dir) * def.dist; }
    else if (s === 'wave') { o.sh = 'line'; o.len = 30; o.w = def.pr * 2; } else if (s === 'proj') { o.sh = 'line'; o.len = def.spd * def.life * 0.6; o.w = def.pr * 1.4; if (e.team === 0) return; }
    else return; this.ev(o);
  }
  stepAct(e, dt) {
    const a = e.act, d = a.def; a.t += dt; e.st = 'atk'; e.slot = SLOT[a.slot] || 4;
    if (a.ph === 'wind') {
      e.prog = Math.min(1, a.t / a.w); e.ph = 'wind';
      if (e.ai && e.ai.target && a.t < a.w * 0.65 && !d.snap && d.shape !== 'dash') { const tg = e.ai.target; a.dir += angDiff(a.dir, Math.atan2(tg.x - e.x, tg.z - e.z)) * Math.min(1, 6 * dt); }
      if (!e.ai || e.boss) { e.yaw += angDiff(e.yaw, a.dir) * Math.min(1, 14 * dt); }
      if (a.t >= a.w) { a.ph = 'act'; a.t = 0; this.actStart(e, a); }
    } else if (a.ph === 'act') {
      e.ph = 'act'; e.prog = Math.min(1, a.t / d.a); const k = dt / d.a, sx = Math.sin(a.dir), cz = Math.cos(a.dir); e.yaw = a.dir;
      if (d.lunge) this.slide(e, sx, cz, d.lunge * k);
      if (d.shape === 'dash') { this.slide(e, sx, cz, d.dist * k); this.dashHit(e, a); } else if (d.shape === 'leap') { this.slide(e, sx, cz, d.dist * k); e.jump = Math.sin(Math.min(1, a.t / d.a) * Math.PI) * 3.4; e.iframes = Math.max(e.iframes, 0.06); }
      if (a.t >= d.a) { if (d.shape === 'leap') { e.jump = 0; this.aoe(e, d, e.x, e.z, d.range, d.dmg, d.kb); this.ev({ e: 'fx', k: 'ring', x: e.x, z: e.z, r: d.range, c: e.team ? '#ff6a4a' : '#ffd36a' }); this.ev({ e: 'shake', m: 0.35 }); this.ev({ e: 'sfx', n: 'heavy' }); } a.ph = 'rec'; a.t = 0; }
    } else {
      e.ph = 'rec'; e.prog = Math.min(1, a.t / d.r); e.jump = 0;
      if (a.t >= d.r) { if (a.rep > 0) { a.rep--; a.ph = 'wind'; a.t = 0; a.w = 0.17; a.hit.clear(); if (e.ai && e.ai.target) a.dir = Math.atan2(e.ai.target.x - e.x, e.ai.target.z - e.z); } else { e.act = null; e.st = 'idle'; e.ph = ''; e.slot = 0; if (e.ai) e.ai.wait = e.ai.gap * rand(0.6, 1.4); } }
    }
  }
  slide(e, sx, cz, dist) { e.x += sx * dist; e.z += cz * dist; }
  actStart(e, a) {
    const d = a.def, dir = a.dir, c = e.team ? '#ff6a4a' : '#ffe08a', sx = Math.sin(dir), cz = Math.cos(dir);
    switch (d.shape) {
      case 'arc': { this.ev({ e: 'fx', k: 'slash', x: e.x, z: e.z, yaw: dir, r: d.range, arc: d.arc, c }); this.ev({ e: 'sfx', n: d.dmg > 25 ? 'heavy' : 'hit' }); for (const t of this.foes(e)) { const dx = t.x - e.x, dz = t.z - e.z, dist = Math.hypot(dx, dz); if (dist > d.range + t.r) continue; if (Math.abs(angDiff(dir, Math.atan2(dx, dz))) > d.arc * R / 2 + Math.atan2(t.r, Math.max(0.1, dist))) continue; if (a.hit.has(t.id)) continue; a.hit.add(t.id); this.hurt(t, d.dmg, e, d); } break; }
      case 'circle': { const cx = e.x + sx * (d.off || 0), cy = e.z + cz * (d.off || 0); this.aoe(e, d, cx, cy, d.range, d.dmg, d.kb); this.ev({ e: 'fx', k: 'ring', x: cx, z: cy, r: d.range, c }); this.ev({ e: 'shake', m: 0.3 }); this.ev({ e: 'sfx', n: 'heavy' }); break; }
      case 'proj': { const n = d.n || 1; for (let i = 0; i < n; i++) { const an = dir + (i - (n - 1) / 2) * (d.spread || 0) * R; this.projs.push({ id: this.pid++, x: e.x + Math.sin(an) * (e.r + 0.5), z: e.z + Math.cos(an) * (e.r + 0.5), vx: Math.sin(an) * d.spd, vz: Math.cos(an) * d.spd, r: d.pr, dmg: d.dmg, team: e.team, life: d.life, owner: e.id, kb: d.kb || 3, pierce: !!d.pierce, c: e.team ? '#ff5a8a' : '#8ad8ff', hit: new Set(), big: d.pr > 1 }); } this.ev({ e: 'sfx', n: 'shoot' }); break; }
      case 'wave': { this.projs.push({ id: this.pid++, x: e.x + sx * 2, z: e.z + cz * 2, vx: sx * d.spd, vz: cz * d.spd, r: d.pr, dmg: d.dmg, team: e.team, life: d.life, owner: e.id, kb: d.kb || 8, pierce: true, c: '#ff8a3a', hit: new Set(), big: true }); this.ev({ e: 'shake', m: 0.3 }); break; }
      case 'beam': { const dirs = d.multi ? [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4] : [dir]; for (const an of dirs) { this.ev({ e: 'fx', k: 'beam', x: e.x, z: e.z, yaw: an, len: d.len, w: d.wid, c: e.team ? '#ff5a8a' : '#9ad8ff', dur: d.a }); const bx = Math.sin(an), bz = Math.cos(an); for (const t of this.foes(e)) { const dx = t.x - e.x, dz = t.z - e.z, along = dx * bx + dz * bz, perp = Math.abs(dx * bz - dz * bx); if (along < 0 || along > d.len || perp > d.wid / 2 + t.r) continue; if (a.hit.has(t.id)) continue; a.hit.add(t.id); this.hurt(t, d.dmg, e, d); } } this.ev({ e: 'shake', m: 0.25 }); break; }
      case 'rally': { this.ev({ e: 'fx', k: 'ring', x: e.x, z: e.z, r: 12, c: '#7affb0' }); this.ev({ e: 'sfx', n: 'heal' }); for (const t of this.ents) if (!t.dead && t.team === e.team && Math.hypot(t.x - e.x, t.z - e.z) < 12) { t.hp = Math.min(t.maxHp, t.hp + d.heal); this.ev({ e: 'heal', id: t.id, amt: d.heal }); } const mins = this.ents.filter(t => !t.dead && t.team === e.team && t.owner === -e.id).length; for (let i = mins; i < 2; i++) { const m = this.spawn(1, e.team, e.x + (i ? 3 : -3), e.z + (e.team ? 3 : -3), { owner: -e.id, hpMul: 0.8, dmgMul: 0.8, kind: 'minion', hold: false, aggro: 80 }); m.invuln = 1; } break; }
      case 'summon': { const n = this.ents.filter(t => !t.dead && t.team === e.team && t.owner === -e.id).length; for (let i = n; i < (d.n || 2); i++) { const an = rand(0, 6.28), m = this.spawn(1, e.team, clamp(e.x + Math.sin(an) * 7, -HALF + 2, HALF - 2), clamp(e.z + Math.cos(an) * 7, -HALF + 2, HALF - 2), { owner: -e.id, hpMul: 0.7, kind: 'hpawn', souls: 8, aggro: 80, atkSet: ENEMY_ATK.hpawn, react: 0.4 }); m.invuln = 0.8; this.ev({ e: 'fx', k: 'ring', x: m.x, z: m.z, r: 2.5, c: '#a86aff' }); } this.ev({ e: 'sfx', n: 'magic' }); break; }
      case 'blink': { const tg = e.ai && e.ai.target; if (tg) { const an = Math.atan2(tg.x - e.x, tg.z - e.z); this.ev({ e: 'fx', k: 'ring', x: e.x, z: e.z, r: 3, c: '#c08aff' }); e.x = clamp(tg.x - Math.sin(an) * 3.2, -HALF + 2, HALF - 2); e.z = clamp(tg.z - Math.cos(an) * 3.2, -HALF + 2, HALF - 2); e.yaw = a.dir = an; this.ev({ e: 'fx', k: 'ring', x: e.x, z: e.z, r: 3, c: '#c08aff' }); this.ev({ e: 'fx', k: 'slash', x: e.x, z: e.z, yaw: an, r: d.range, arc: d.arc, c: '#d0a0ff' }); for (const t of this.foes(e)) { const dx = t.x - e.x, dz = t.z - e.z; if (Math.hypot(dx, dz) < d.range + t.r && Math.abs(angDiff(an, Math.atan2(dx, dz))) < d.arc * R / 2) this.hurt(t, d.dmg, e, d); } } break; }
    }
  }
  dashHit(e, a) { const d = a.def; for (const t of this.foes(e)) { if (a.hit.has(t.id) || t.iframes > 0) continue; if (Math.hypot(t.x - e.x, t.z - e.z) < e.r + t.r + d.wid * 0.35) { a.hit.add(t.id); this.hurt(t, d.dmg, e, d); this.ev({ e: 'fx', k: 'ring', x: t.x, z: t.z, r: 2.2, c: '#ffd36a' }); } } }
  aoe(e, d, cx, cz, rad, dmg, kb) { for (const t of this.foes(e)) { if (t.iframes > 0 || t.jump > 0.5) continue; if (Math.hypot(t.x - cx, t.z - cz) < rad + t.r * 0.6) this.hurt(t, dmg, { ...e, x: cx, z: cz, team: e.team, dmgMul: e.dmgMul }, { kb, stun: d.stun, poise: d.poise }); } }
  hurt(t, amount, src, o = {}) {
    if (t.dead || t.iframes > 0 || t.invuln > 0) return false; if (!this.rules.friendly && t.team === src.team) return false;
    let dmg = amount * (src.dmgMul || 1) / (t.defMul || 1); const sx = t.x - src.x, sz = t.z - src.z, sl = Math.hypot(sx, sz) || 1; let blocked = false;
    if (t.in.block && !t.act && t.stam > 0 && this.rules.stamina) { const face = Math.abs(angDiff(t.yaw, Math.atan2(-sx, -sz))); if (face < 1.2) { blocked = true; t.stam -= dmg * 0.9; t.stamDelay = 1; dmg *= 0.15; if (t.stam <= 0) { t.stam = 0; t.stun = 0.8; t.in.block = false; } } }
    t.hp -= dmg; t.flash = 0.18; const kb = (o.kb || 3) * (t.boss ? 0.2 : 1) * (blocked ? 0.4 : 1); t.kb.x += (sx / sl) * kb * 2.2; t.kb.z += (sz / sl) * kb * 2.2;
    this.ev({ e: 'hit', id: t.id, dmg: Math.max(1, Math.round(dmg)), x: t.x, z: t.z, b: blocked ? 1 : 0, big: dmg >= 28 ? 1 : 0, from: src.id || 0 }); this.ev({ e: 'sfx', n: blocked ? 'click' : t.team ? 'hit' : 'hurt' });
    if (t.hp <= 0) { this.kill(t, src); return true; }
    if (!blocked) { t.poise -= (o.poise ?? amount * 0.9); if (t.poise <= 0 || o.stun) { t.poise = t.maxPoise; if (!t.boss || o.stun >= 0.5) { t.stun = o.stun || 0.32; t.act = null; t.dodge = null; t.jump = 0; } } }
    return true;
  }
  kill(t, src) {
    t.hp = 0; t.dead = true; t.deadT = 0; t.act = null; t.dodge = null; t.stun = 0; t.jump = 0; t.st = 'dead'; this.ev({ e: 'die', id: t.id, x: t.x, z: t.z, big: t.boss ? 1 : 0, ko: src && src.owner ? src.owner : 0 }); this.ev({ e: 'sfx', n: 'death' });
    const k = src && src.id ? this.byId(src.id) : null; if (k) k.kills++; if (t.canRespawn) t.respawn = t.respawnTime || 6; if (this.onKill) this.onKill(t, k);
  }
  doRespawn(e) { e.dead = false; e.hp = e.maxHp; e.stam = e.maxStam; e.x = e.home.x; e.z = e.home.z; e.st = 'idle'; e.invuln = 2.5; e.deadT = 0; e.kb.x = e.kb.z = 0; this.ev({ e: 'respawn', id: e.id }); }
  stepProj(dt) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i]; p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt; let dead = p.life <= 0 || Math.abs(p.x) > HALF + 3 || Math.abs(p.z) > HALF + 3;
      if (!dead) for (const t of this.ents) { if (t.dead || t.ghost || (t.team === p.team && !this.rules.friendly) || p.hit.has(t.id) || t.iframes > 0) continue; if (Math.hypot(t.x - p.x, t.z - p.z) < t.r + p.r) { p.hit.add(t.id); const o = this.byId(p.owner); this.hurt(t, p.dmg, o || { team: p.team, x: p.x - p.vx * 0.05, z: p.z - p.vz * 0.05, dmgMul: 1 }, { kb: p.kb }); if (!p.pierce) { dead = true; break; } } }
      if (dead) { this.ev({ e: 'projend', x: p.x, z: p.z, c: p.c, big: p.big ? 1 : 0 }); this.projs.splice(i, 1); }
    }
  }
  hazard(dt) { const h = this.haz; if (!h) return; h.t += dt; if (!h.fired && h.t >= h.warn) { h.fired = true; for (const t of this.ents) { if (t.dead || t.boss || t.team === 1 || t.iframes > 0) continue; const par = (Math.floor((t.x + HALF) / TILE) + Math.floor((t.z + HALF) / TILE)) & 1; if (par === h.par && t.jump < 0.5) this.hurt(t, h.dmg, { team: 1, x: t.x, z: t.z + 0.1, dmgMul: 1 }, { kb: 2, stun: 0.3 }); } this.ev({ e: 'hazfire', par: h.par }); this.ev({ e: 'shake', m: 0.35 }); this.ev({ e: 'sfx', n: 'explosion' }); } if (h.t >= h.warn + 0.4) this.haz = null; }
  startHazard(par, warn = 1.6, dmg = 38) { this.haz = { par, warn, dmg, t: 0, fired: false }; this.ev({ e: 'haz', par, warn }); }
  separate() {
    const L = this.ents; for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.dead || a.ghost || a.jump > 0.5 || a.dodge) continue; for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (b.dead || b.ghost || b.jump > 0.5 || b.dodge) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = (a.r + b.r) * 0.92; if (d < m && d > 0.001) { const push = (m - d) * 0.5, wa = b.r / (a.r + b.r), wb = a.r / (a.r + b.r); a.x -= (dx / d) * push * 2 * wa; a.z -= (dz / d) * push * 2 * wa; b.x += (dx / d) * push * 2 * wb; b.z += (dz / d) * push * 2 * wb; } } }
  }
  // ---------- AI ----------
  think(e, dt) {
    const A = e.ai; for (const m of A.moves) m.cd -= dt; A.wait -= dt; A.t -= dt; e.in.block = false;
    if (A.t <= 0) { A.t = A.react * rand(0.7, 1.3); const t = this.nearest(e, A.aggro); if (A.hold) { if (t && Math.hypot(t.x - e.x, t.z - e.z) < A.aggro) { A.awake = true; } } if (A.awake || !A.hold) A.target = t; if (A.leash && A.target && Math.hypot(e.x - e.home.x, e.z - e.home.z) > A.leash) A.target = null; }
    const tg = A.target; e.in.mx = e.in.mz = 0; e.in.face = null; if (e.stun > 0 || e.act || e.dodge) return;
    if (!tg || tg.dead) { A.target = null; const hx = e.home.x - e.x, hz = e.home.z - e.z, hd = Math.hypot(hx, hz); if (hd > 3 && (!A.hold || A.awake)) { e.in.mx = hx / hd * 0.6; e.in.mz = hz / hd * 0.6; } return; }
    const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz), ang = Math.atan2(dx, dz), nx = dx / (d || 1), nz = dz / (d || 1); e.in.face = ang;
    const aim = Math.abs(angDiff(e.yaw, ang)); A.sT -= dt; if (A.sT <= 0) { A.sT = rand(1.2, 3); A.strafe = -A.strafe; }
    if (A.wait <= 0 && aim < 0.5) {
      const ok = A.moves.filter(m => m.cd <= 0 && d >= m.min && d <= m.max && this.cond(e, m, ang, tg)); let tot = 0; for (const m of ok) tot += m.wt;
      if (ok.length) { let r = Math.random() * tot, ch = ok[0]; for (const m of ok) { r -= m.wt; if (r <= 0) { ch = m; break; } } ch.cd = ch.cdt * rand(0.9, 1.4); const bset = e.atkSet || ATK[e.type]; if (BUF[ch.slot]) this.press(e, ch.slot); else if (bset[ch.slot]) this.startAtk(e, bset[ch.slot], ch.slot); A.wait = A.gap * rand(0.6, 1.4); return; }
    }
    const ranged = A.keepMax > 0; let mx = 0, mz = 0;
    if (ranged) { if (d < A.keepMin) { mx = -nx; mz = -nz; } else if (d > A.keepMax) { mx = nx; mz = nz; } else { mx = -nz * A.strafe * 0.7; mz = nx * A.strafe * 0.7; } }
    else { const near = Math.max(1.5, (A.moves[0] ? A.moves[0].max : 3) * 0.75); if (d > near) { mx = nx; mz = nz; } else { mx = -nz * A.strafe * 0.35; mz = nx * A.strafe * 0.35; } }
    for (const o of this.ents) { if (o === e || o.dead || o.team !== e.team) continue; const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz); if (od < e.r + o.r + 0.8 && od > 0.01) { mx += ox / od * 0.7; mz += oz / od * 0.7; } }
    e.in.mx = mx; e.in.mz = mz;
    if (A.dodgeP > 0 && e.dcd <= 0 && Math.random() < A.dodgeP * dt * 2) { for (const o of this.foes(e)) if (o.act && o.act.ph === 'wind' && Math.hypot(o.x - e.x, o.z - e.z) < 6.5) { this.press(e, 'dodge'); break; } }
  }
  cond(e, m, ang, tg) {
    if (m.cond === 'diag' || m.cond === 'card') { const s = snap(e.yaw, m.cond), err = Math.abs(angDiff(s, ang)); return err < 0.25; }
    if (m.cond === 'rally') return this.ents.some(t => !t.dead && t.team === e.team && t.hp < t.maxHp * 0.65 && Math.hypot(t.x - e.x, t.z - e.z) < 12);
    return true;
  }
  // ---------- snapshots ----------
  pack() { return this.ents.map(e => [e.id, +e.x.toFixed(2), +e.z.toFixed(2), +e.yaw.toFixed(2), Math.round(e.hp), ST[e.st] || 0, e.flash > 0 ? 1 : 0, Math.round(e.stam), e.slot, e.ph === 'wind' ? 1 : e.ph === 'act' ? 2 : e.ph === 'rec' ? 3 : 0, Math.round((e.prog || 0) * 100), +(e.jump || 0).toFixed(1), e.dead ? 1 : 0, e.iframes > 0 ? 1 : 0]); }
  packProj() { return this.projs.map(p => [p.id, +p.x.toFixed(1), +p.z.toFixed(1), p.r, p.team, p.big ? 1 : 0]); }
}
export const ST = { idle: 0, move: 1, atk: 2, dodge: 3, stun: 4, dead: 5 }; export const STN = ['idle', 'move', 'atk', 'dodge', 'stun', 'dead'];
export const ENEMY_ATK = {
  hpawn: { atk: { w: 0.55, a: 0.1, r: 0.7, shape: 'arc', dmg: 14, range: 3.2, arc: 80, lunge: 1.5, kb: 3 } },
  hbishop: { atk: { w: 0.7, a: 0.02, r: 0.9, shape: 'proj', dmg: 15, spd: 12, pr: 0.8, life: 1.7, kb: 4 } },
  hknight: { atk: { w: 0.5, a: 0.1, r: 0.6, shape: 'arc', dmg: 22, range: 3.8, arc: 120, lunge: 1.2, kb: 5 }, skill: { w: 0.55, a: 0.5, r: 0.8, shape: 'leap', dmg: 22, dist: 8, range: 3.6, kb: 7, cd: 6 } },
  hrook: { atk: { w: 0.7, a: 0.12, r: 0.9, shape: 'arc', dmg: 28, range: 4.2, arc: 120, kb: 8 }, heavy: { w: 1.0, a: 0.15, r: 1.2, shape: 'circle', dmg: 40, range: 5, off: 1.4, kb: 11 } },
};
