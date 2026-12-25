// Shared base for action modes (single player, LAN host, LAN client).
import { ArenaSim, STATS, STN, SC } from './sim.js';
import { ArenaView, Controls } from './view.js';
import { t } from '../core/i18n.js';
import { S } from '../core/save.js';
import { bus, clamp, lerp, angDiff, esc } from '../core/util.js';
import { sfx } from '../core/audio.js';
export class ArenaBase {
  constructor(app, o) { this.app = app; this.o = o; this.stopped = false; this.timers = []; this.offs = []; this.acc = 0; this.role = o.role || 'single'; this.link = o.link || null; this.pending = []; this.sendAcc = 0; this.paused = false; this.frozen = false; this.cnt = { atk: 0, heavy: 0, skill: 0, dodge: 0 }; this.rin = {}; this.snaps = []; this.cmeta = new Map(); this.cents = new Map(); this.cproj = []; this.pred = null; this.inAcc = 0; this.lockT = null; this.mpid = o.pid || 0; this.selfId = 0; this.myOwner = this.mpid + 1; this.over = false; }
  get stage() { return this.app.stage; }
  initView(themeId, yaw, o = {}) {
    const a = this.app; this.view = new ArenaView(a.stage, { boardId: themeId, yaw, dist: o.dist }); a.$hud.className = 'ingame arena'; a.$hud.innerHTML = this.hudHtml(); this.hud = a.$hud;
    this.ctl = new Controls(this.hud, this.view, { souls: !!o.souls, btns: this.btnList() }); this.offs.push(() => this.ctl.off());
    for (const k of ['atk', 'heavy', 'skill', 'dodge']) this.ctl.cb[k] = () => this.press(k);
    this.ctl.cb.lock = () => this.toggleLock && this.toggleLock(); this.ctl.cb.flask = () => this.flask && this.flask();
    this.hud.querySelector('.a-menu').addEventListener('click', () => { sfx('click'); this.menu(); });
    this.offs.push(a.stage.addUpdater(dt => this.loop(dt))); this.offs.push(bus.on('resize', () => this.view.resizeOverlay())); this.offs.push(a.pushBack(() => this.menu()));
    this.$ = s => this.hud.querySelector(s); this.banner = this.$('.a-center');
  }
  hudHtml() { return `<div class="a-top"><div class="a-bars"><div class="abar hp"><i></i><b></b></div>${this.o.souls ? '<div class="abar st"><i></i></div>' : ''}</div><div class="a-info"></div></div><div class="a-boss" hidden><b></b><div class="abar boss"><i></i></div></div><div class="a-center" hidden></div><button class="gbtn a-menu">☰</button>${this.extraHud ? this.extraHud() : ''}`; }
  btnList() { return [['atk', '⚔️', 'big'], ['skill', '✨', ''], ['dodge', '💨', '']]; }
  say(txt, kind = '', ms = 2200) { const b = this.banner; b.textContent = txt; b.className = 'a-center ' + kind; b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(this.bt); this.bt = setTimeout(() => { b.hidden = true; }, ms); }
  press(k) { if (this.role === 'client') this.cnt[k]++; else if (this.me && !this.me.dead) this.sim.press(this.me, k); }
  // ----- input -----
  applyInput() {
    const me = this.me; if (!me || me.dead) return; const [mx, mz] = this.ctl.world(); me.in.mx = mx; me.in.mz = mz; me.in.block = this.ctl.held.block;
    if (this.lockT && !this.lockT.dead) { me.in.face = Math.atan2(this.lockT.x - me.x, this.lockT.z - me.z); me.in.lock = true; } else { me.in.face = null; me.in.lock = false; if (this.lockT) this.lockT = null; }
  }
  applyRemote() {
    for (const e of this.sim.ents) { if (e.ctrl !== 'remote' || e.dead) continue; const r = this.rin[e.owner]; if (!r) continue; e.in.mx = r.mx; e.in.mz = r.mz; e.in.face = null; e.in.block = false; for (const k of ['atk', 'heavy', 'skill', 'dodge']) { if ((r.p[k] || 0) > (r.last[k] || 0)) { this.sim.press(e, k); } r.last[k] = r.p[k] || 0; } }
  }
  // ----- main loop -----
  loop(dt) {
    if (this.stopped) return; const sim = this.sim;
    if (this.role === 'client') this.clientFrame(dt);
    else {
      if (!this.paused && !this.frozen && !this.over) { this.acc += dt; let n = 0; while (this.acc >= 1 / 60 && n < 5) { this.applyInput(); if (this.role === 'host') this.applyRemote(); if (this.preStep) this.preStep(1 / 60); sim.update(1 / 60); this.acc -= 1 / 60; n++; } if (n === 5) this.acc = 0; }
      else if (this.frozen) { this.applyInput(); }
      for (const ev of sim.events) { this.view.event(ev); if (this.onEvent) this.onEvent(ev); if (this.role === 'host' && ev.e !== 'tele' || (this.role === 'host' && ev.e === 'tele')) this.pending.push(ev); }
      sim.events.length = 0; this.view.sync(sim.ents, dt); this.view.syncProj(sim.projs);
      if (this.role === 'host') { this.sendAcc += dt; if (this.sendAcc >= 0.05) { this.sendAcc = 0; this.link.send({ k: 'snap', e: sim.pack(), p: sim.packProj(), ev: this.pending.splice(0).slice(0, 80), st: this.netState ? this.netState() : null }); } }
    }
    const me = this.role === 'client' ? this.cents.get(this.selfId) : this.me; let camE = me;
    if ((!me || me.dead) && this.spectate) camE = this.spectate();
    if (camE) this.view.follow(camE, dt, this.lockT && !this.lockT.dead ? this.lockT : null);
    this.view.drawOverlay(this.role === 'client' ? [...this.cents.values()] : sim.ents); this.updateHud(me, dt);
    if (this.tick) this.tick(dt);
  }
  // ----- client side -----
  onSnap(m) {
    const now = performance.now() / 1000; for (const ev of m.ev || []) { if (ev.e === 'spawn') this.cmeta.set(ev.id, ev); else if (ev.e === 'gone') { this.cmeta.delete(ev.id); } this.view.event(ev); if (this.onEvent) this.onEvent(ev); if (ev.e === 'spawn' && ev.owner === this.myOwner) { this.selfId = ev.id; this.view.setSelf(ev.id); } }
    const map = new Map(); for (const r of m.e) map.set(r[0], r); this.snaps.push({ t: now, map, p: m.p, st: m.st }); if (this.snaps.length > 6) this.snaps.shift(); if (m.st && this.onNetState) this.onNetState(m.st);
  }
  clientFrame(dt) {
    const now = performance.now() / 1000 - 0.1, q = this.snaps; if (!q.length) return;
    while (q.length > 2 && q[1].t <= now) q.shift(); const a = q[0], b = q[q.length > 1 ? 1 : 0], al = q.length > 1 ? clamp((now - a.t) / Math.max(0.001, b.t - a.t), 0, 1.2) : 1; const seen = new Set();
    for (const [id, rb] of b.map) {
      const meta = this.cmeta.get(id); if (!meta) continue; const ra = a.map.get(id) || rb; let e = this.cents.get(id); const st = STN[rb[5]] || 'idle';
      if (!e) { e = { id, type: meta.type, team: meta.team, kind: meta.kind, boss: !!meta.boss, size: meta.size || 1, name: meta.name, maxHp: meta.maxHp, owner: meta.owner, r: STATS[meta.type].r * (meta.size || 1) }; this.cents.set(id, e); }
      e.x = lerp(ra[1], rb[1], al); e.z = lerp(ra[2], rb[2], al); e.yaw = ra[3] + angDiff(ra[3], rb[3]) * al; e.hp = rb[4]; e.st = rb[12] ? 'dead' : st; e.flash = rb[6]; e.stam = rb[7]; e.slot = rb[8]; e.ph = ['', 'wind', 'act', 'rec'][rb[9]]; e.prog = rb[10] / 100; e.jump = rb[11]; e.dead = !!rb[12]; e.iframes = rb[13]; seen.add(id);
      if (id === this.selfId) {
        if (!this.pred) this.pred = { x: e.x, z: e.z }; const [mx, mz] = this.ctl.world(), sp = STATS[e.type].spd;
        if ((e.st === 'idle' || e.st === 'move') && !e.dead) { this.pred.x += mx * sp * dt; this.pred.z += mz * sp * dt; if (Math.hypot(this.pred.x - e.x, this.pred.z - e.z) > 2.6) { this.pred.x = e.x; this.pred.z = e.z; } e.x = this.pred.x; e.z = this.pred.z; } else { this.pred.x = e.x; this.pred.z = e.z; }
      }
    }
    for (const id of [...this.cents.keys()]) if (!seen.has(id)) this.cents.delete(id);
    this.cproj = b.p ? b.p.map(p => ({ id: p[0], x: p[1], z: p[2], r: p[3], team: p[4], big: p[5] })) : []; this.view.sync([...this.cents.values()], dt); this.view.syncProj(this.cproj);
    this.inAcc += dt; if (this.inAcc >= 0.05) { this.inAcc = 0; const [mx, mz] = this.ctl.world(); this.link.send({ k: 'in', mx: +mx.toFixed(2), mz: +mz.toFixed(2), p: this.cnt }); }
  }
  // ----- misc -----
  updateHud(me, dt) {
    const hp = this.$('.abar.hp i'); if (me && hp) hp.style.width = clamp((me.hp / me.maxHp) * 100, 0, 100) + '%'; const st = this.$('.abar.st i'); if (st && me) st.style.width = clamp((me.stam / (me.maxStam || 100)) * 100, 0, 100) + '%';
    if (me && this.role !== 'client') { const set = me.atkSet || null; this.ctl.cooldown('skill', me.cd.skill > 0 ? me.cd.skill / (this.skillCd || 5) : 0); this.ctl.cooldown('dodge', me.dcd > 0 ? Math.min(1, me.dcd / 0.9) : 0); }
  }
  async menu() { return; }
  stop() { this.stopped = true; this.timers.forEach(clearTimeout); this.timers.forEach(clearInterval); this.offs.forEach(f => f()); if (this.link) { this.link.onmsg = null; this.link.onclose = null; this.link.onpeer = null; this.link.close(); } if (this.view) this.view.dispose(); }
}
