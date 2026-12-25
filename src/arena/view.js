// Arena rendering: entities, animations, FX, third-person camera, touch controls, overlay (HP bars / damage numbers).
import * as THREE from 'three';
import { createPiece, enemyMaterial, addEyes, PIECE_H } from '../render/pieces.js';
import { boardTextures } from '../render/textures.js';
import { getItem } from '../data/catalog.js';
import { S } from '../core/save.js';
import { clamp, lerp, damp, angDiff, rand, ease, esc } from '../core/util.js';
import { sfx, vibrate } from '../core/audio.js';
import { TILE, HALF, SC, STN } from './sim.js';
let G = null;
function shared() {
  if (G) return G; const m = (c, o = {}) => { const x = new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o }); x.userData.shared = true; return x; };
  G = { ring: new THREE.RingGeometry(0.9, 1.15, 32), disc: new THREE.CircleGeometry(1, 28), sph: new THREE.SphereGeometry(1, 12, 10), mat: { w: m('#5ad6ff', { opacity: 0.75 }), b: m('#ff4a4a', { opacity: 0.75 }), me: m('#7aff9a', { opacity: 0.95 }), shadow: new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }), tele: m('#ff3030', { opacity: 0.0 }), lock: m('#ffe14a', { opacity: 0.95 }) } };
  for (const g of [G.ring, G.disc, G.sph]) g.userData.shared = true; G.mat.shadow.userData.shared = true; return G;
}
export class ArenaView {
  constructor(stage, o = {}) {
    this.stage = stage; this.theme = getItem('board', o.boardId || S.eq.board); this.vis = new Map(); this.projv = new Map(); this.nums = []; this.selfId = 0; this.cy = o.yaw ?? Math.PI; this.cp = 0.5; this.dist = o.dist || 12.5; this.lock = null; this.sens = S.settings.camSens || 1; this.group = new THREE.Group(); this.fxg = new THREE.Group(); stage.world.add(this.group, this.fxg);
    shared(); stage.setTheme(this.theme, 34, 30); this.build(); this.off = [stage.addUpdater((dt, t) => this.t = t)]; this.t = 0; this.shakeK = 0; this.ov = null; this.camT = new THREE.Vector3();
    const px = stage.qname === 'low' ? 48 : 64, tex = boardTextures(this.theme, 8, 8, px);
  }
  build() {
    const th = this.theme, tex = boardTextures(th, 8, 8, this.stage.qname === 'low' ? 48 : 64), W = TILE * 8;
    const rough = th.style === 'marble' || th.style === 'ice' || th.style === 'space' ? 0.25 : 0.6;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshStandardMaterial({ map: tex.map, emissiveMap: tex.emissive, emissive: tex.emissive ? 0xffffff : 0, emissiveIntensity: 1.2, roughness: rough, metalness: 0.05 })); top.rotation.x = -Math.PI / 2; top.position.y = 0.01; top.receiveShadow = true; this.group.add(top);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 2.4, 1.4, W + 2.4), new THREE.MeshStandardMaterial({ color: th.frame, roughness: 0.55, metalness: 0.25 })); slab.position.y = -0.7; slab.receiveShadow = slab.castShadow = true; this.group.add(slab);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.06, W + 0.4), new THREE.MeshStandardMaterial({ color: '#d9b36a', metalness: 1, roughness: 0.3, emissive: '#d9b36a', emissiveIntensity: th.style === 'neon' ? 1 : 0.12 })); rim.position.y = -0.04; this.group.add(rim);
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) & 1) { x.fillStyle = 'rgba(255,40,20,1)'; x.fillRect(i * 32, j * 32, 32, 32); }
    this.hzTex = new THREE.CanvasTexture(cv); this.hz = [0, 1].map(par => { const t2 = this.hzTex.clone(); t2.needsUpdate = true; if (!par) { t2.repeat.set(1, 1); } const mt = new THREE.MeshBasicMaterial({ map: this.hzTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); const pl = new THREE.Mesh(new THREE.PlaneGeometry(W, W), mt); pl.rotation.x = -Math.PI / 2; pl.position.y = 0.05; if (!par) { pl.scale.set(1, 1, 1); mt.map = this.hzTex; } else { mt.map = this.hzTex; pl.position.x = TILE; pl.scale.set(1, 1, 1); } pl.visible = false; this.group.add(pl); return pl; });
  }
  // ---------- entities ----------
  spawnVis(e) {
    const g = G, grp = new THREE.Group(), set = S.eq.set, enemy = e.team === 1 && (e.kind || e.boss) && e.kind !== 'bot'; let mesh;
    if (enemy) { mesh = createPiece(e.type, 1, set, 1, 0); mesh.material = enemyMaterial(e.boss ? '#ff2a2a' : '#ff6a3a', e.boss ? '#1a1220' : '#2a2230').clone(); addEyes(mesh, e.type, e.boss ? '#ffd36a' : '#ff4040'); }
    else { mesh = createPiece(e.type, e.team, set, 1, this.stage.qname === 'low' ? 0 : 1); mesh.material = mesh.material.clone(); }
    mesh.castShadow = true; mesh.userData.shared = false; mesh.geometry.userData.shared = true; const sc = SC * (e.size || 1); mesh.scale.setScalar(sc); grp.add(mesh);
    const r = e.r || 1.1, ring = new THREE.Mesh(g.ring, e.id === this.selfId ? g.mat.me : e.team ? g.mat.b : g.mat.w); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; ring.scale.setScalar(r * 1.15); grp.add(ring);
    const sh = new THREE.Mesh(g.disc, g.mat.shadow); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; sh.scale.setScalar(r * 1.1); grp.add(sh);
    this.group.add(grp); const v = { grp, mesh, ring, sh, sc, seed: Math.random() * 6, e: null, deadT: 0, baseCol: mesh.material.color.clone(), baseEm: mesh.material.emissive.clone(), baseEi: mesh.material.emissiveIntensity, px: e.x, pz: e.z, enemy }; this.vis.set(e.id, v); return v;
  }
  killVis(id) { const v = this.vis.get(id); if (!v) return; this.group.remove(v.grp); v.mesh.material.dispose(); this.vis.delete(id); }
  clearVis() { for (const id of [...this.vis.keys()]) this.killVis(id); }
  setSelf(id) { this.selfId = id; const v = this.vis.get(id); if (v) v.ring.material = G.mat.me; }
  sync(ents, dt) {
    const seen = new Set();
    for (const e of ents) {
      seen.add(e.id); let v = this.vis.get(e.id) || this.spawnVis(e); v.e = e; if (e.id === this.selfId && v.ring.material !== G.mat.me) v.ring.material = G.mat.me;
      const dead = e.dead || e.st === 'dead'; if (dead) v.deadT += dt; else v.deadT = 0;
      v.grp.position.set(e.x, 0, e.z); const yawD = angDiff(v.grp.rotation.y, e.yaw); v.grp.rotation.y += yawD * Math.min(1, 20 * dt);
      this.anim(v, e, dead);
    }
    for (const id of [...this.vis.keys()]) if (!seen.has(id)) this.killVis(id);
  }
  anim(v, e, dead) {
    const m = v.mesh, t = this.t + v.seed; let lean = 0, bob = 0, roll = 0, sq = 1, tw = 0, lift = 0, sy = 1, rz = 0;
    if (dead) { const k = Math.min(1, v.deadT * 2.2); rz = k * 1.45; lift = -k * 0.2; sq = Math.max(0, 1 - Math.max(0, v.deadT - 1.6) * 1.2); m.material.emissiveIntensity = v.baseEi; }
    else {
      const st = e.st;
      if (st === 'idle') { bob = Math.sin(t * 2.2) * 0.04; sy = 1 + Math.sin(t * 2.2) * 0.012; }
      else if (st === 'move') { bob = Math.abs(Math.sin(t * 11)) * 0.13; lean = 0.13; tw = Math.sin(t * 11) * 0.05; }
      else if (st === 'atk') {
        const p = e.prog || 0, ph = e.ph, big = e.slot === 2 || (e.slot === 3 && (e.type === 4 || e.type === 2));
        if (ph === 'wind') { lean = -0.32 * p; lift = (e.type === 4 && big ? 0.9 : 0.15) * p; sq = 1 + 0.05 * p; if (e.type === 3 && e.slot === 3) { lift = 0.8 * p; tw = t * 6; } }
        else if (ph === 'act') { lean = 0.6 * (1 - (1 - p) * 0.3); sy = 0.92; if (e.type === 3 && e.slot === 3) { lift = 0.8; tw = t * 10; } if (e.slot === 3 && e.type === 2) { lean = 0.2; lift = 0; } }
        else { lean = 0.6 * (1 - p); }
        if (e.type === 5 && e.slot === 1) tw = Math.sin(p * 12) * 0.5;
      }
      else if (st === 'dodge') { roll = (e.prog || 0) * Math.PI * 2; sq = 0.85; }
      else if (st === 'stun') { rz = Math.sin(t * 45) * 0.12; lean = -0.22; }
      if (e.flash > 0) { m.material.emissive.setHex(0xff9a6a); m.material.emissiveIntensity = 0.85; } else { m.material.emissive.copy(v.baseEm); m.material.emissiveIntensity = v.baseEi; }
      if (e.iframes && st !== 'dodge') m.material.opacity = 1;
    }
    v.grp.position.y = (e.jump || 0) + lift + bob; const base = e.type === 2 ? (m.userData.baseRotY || 0) : 0; m.rotation.set(lean + roll, base + tw, rz); m.scale.set(v.sc * sq, v.sc * sq * sy, v.sc * sq);
    v.sh.scale.setScalar((e.r || 1.1) * 1.1 * (1 - Math.min(0.5, (e.jump || 0) * 0.12)));
  }
  // ---------- projectiles ----------
  syncProj(list) {
    const seen = new Set();
    for (const p of list) { seen.add(p.id); let m = this.projv.get(p.id); if (!m) { m = new THREE.Mesh(G.sph, new THREE.MeshBasicMaterial({ color: p.team ? '#ff5a8a' : '#8ad8ff', toneMapped: false })); m.scale.setScalar(p.r); this.fxg.add(m); this.projv.set(p.id, m); } m.position.set(p.x, 1.6, p.z); this.stage.burst(p.x, 1.6, p.z, { n: 1, speed: 0.3, size: p.r * 0.8, life: 0.3, c1: p.team ? '#ff5a8a' : '#8ad8ff', c2: '#fff' }); }
    for (const [id, m] of this.projv) if (!seen.has(id)) { this.fxg.remove(m); m.material.dispose(); this.projv.delete(id); }
  }
  // ---------- events / fx ----------
  event(ev) {
    const st = this.stage;
    switch (ev.e) {
      case 'hit': { const v = this.vis.get(ev.id), y = v ? PIECE_H[v.e.type] * SC * (v.e.size || 1) : 2; this.nums.push({ x: ev.x, y, z: ev.z, txt: ev.b ? '🛡' : '' + ev.dmg, t: 0, col: ev.id === this.selfId ? '#ff7a7a' : ev.big ? '#ffd36a' : '#ffffff', big: ev.big }); st.burst(ev.x, y * 0.5, ev.x === undefined ? 0 : ev.z, { n: 8, speed: 4, size: 0.3, life: 0.4, c1: '#fff0c0', c2: '#ff9a4a', gravity: 6 }); if (ev.id === this.selfId) { st.shake(0.25, 0.25); vibrate(30); } else if (ev.from === this.selfId) { st.hitstop(ev.big ? 0.09 : 0.05); } break; }
      case 'die': { st.explosion(ev.x, 1, ev.z, ev.big ? 1.8 : 0.8); if (ev.big) { st.shake(0.8, 0.9); st.hitstop(0.3); } break; }
      case 'fx': this.fx(ev); break; case 'tele': this.tele(ev); break; case 'shake': st.shake(ev.m, 0.3); break; case 'sfx': sfx(ev.n); break;
      case 'projend': st.burst(ev.x, 1.4, ev.z, { n: ev.big ? 20 : 8, speed: 3, size: ev.big ? 0.5 : 0.3, life: 0.4, c1: ev.c, c2: '#fff' }); break;
      case 'heal': { const v = this.vis.get(ev.id); if (v) { st.burst(v.e.x, 1, v.e.z, { n: 14, speed: 1.5, up: 3, size: 0.3, life: 0.8, c1: '#7affb0', c2: '#fff', gravity: -1 }); } break; }
      case 'respawn': { const v = this.vis.get(ev.id); if (v) { st.ring(v.e.x, 0, v.e.z, { color: '#7affb0', r1: 4, dur: 0.7 }); } break; }
      case 'haz': this.haz(ev); break;
      case 'hazfire': { const p = this.hz[ev.par]; p.material.opacity = 1; st.tween(0.5, k => { p.material.opacity = 1 - k; }, 'lin').then(() => { p.visible = false; }); break; }
    }
  }
  fx(ev) {
    const st = this.stage;
    if (ev.k === 'ring') st.ring(ev.x, 0, ev.z, { color: ev.c, r0: 0.5, r1: ev.r, dur: 0.45 });
    else if (ev.k === 'slash') {
      const arc = ev.arc * Math.PI / 180, m = new THREE.Mesh(new THREE.RingGeometry(ev.r * 0.35, ev.r, 28, 1, -arc / 2, arc), new THREE.MeshBasicMaterial({ color: ev.c, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
      m.rotation.set(-Math.PI / 2, 0, 0); const g = new THREE.Group(); g.add(m); g.position.set(ev.x, 1.3, ev.z); g.rotation.y = ev.yaw - Math.PI / 2; this.fxg.add(g); m.rotation.z = 0;
      st.tween(0.22, k => { g.scale.setScalar(0.85 + 0.25 * k); m.material.opacity = 0.85 * (1 - k); }, 'out').then(() => { this.fxg.remove(g); m.geometry.dispose(); m.material.dispose(); });
    } else if (ev.k === 'beam') {
      const w = ev.w, m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, ev.len), new THREE.MeshBasicMaterial({ color: ev.c, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); const g = new THREE.Group(); m.position.z = ev.len / 2; g.add(m); g.position.set(ev.x, 1.4, ev.z); g.rotation.y = ev.yaw; this.fxg.add(g);
      st.tween(Math.max(0.3, ev.dur || 0.4), k => { m.material.opacity = 0.9 * (1 - k); m.scale.x = 1 - k * 0.7; }, 'lin').then(() => { this.fxg.remove(g); m.geometry.dispose(); m.material.dispose(); });
      st.flash(ev.x, 2, ev.z, ev.c, 50, 20);
    }
  }
  tele(ev) {
    const mk = () => new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }); let geo, g = new THREE.Group(), m;
    if (ev.sh === 'circle') { geo = new THREE.CircleGeometry(ev.r, 36); m = new THREE.Mesh(geo, mk()); m.rotation.x = -Math.PI / 2; g.add(m); g.position.set(ev.x, 0.08, ev.z); }
    else if (ev.sh === 'arc') { const a = ev.arc * Math.PI / 180; geo = new THREE.CircleGeometry(ev.r, 24, -a / 2, a); m = new THREE.Mesh(geo, mk()); m.rotation.x = -Math.PI / 2; m.rotation.z = 0; const inner = new THREE.Group(); inner.add(m); inner.rotation.y = ev.yaw - Math.PI / 2; g.add(inner); g.position.set(ev.x, 0.08, ev.z); m.rotation.set(-Math.PI / 2, 0, 0); }
    else { const dirs = ev.multi ? [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4] : [ev.yaw]; geo = new THREE.PlaneGeometry(ev.w, ev.len); m = []; for (const an of dirs) { const pm = new THREE.Mesh(geo, mk()); pm.rotation.x = -Math.PI / 2; const hold = new THREE.Group(); pm.position.z = ev.len / 2; hold.add(pm); hold.rotation.y = an; g.add(hold); m.push(pm); } g.position.set(ev.x, 0.08, ev.z); }
    this.fxg.add(g); const ms = Array.isArray(m) ? m : [m];
    this.stage.tween(Math.max(0.15, ev.dur), k => { for (const x of ms) x.material.opacity = 0.18 + 0.4 * k + 0.12 * Math.sin(k * 30); }, 'lin').then(() => { this.fxg.remove(g); geo.dispose(); for (const x of ms) x.material.dispose(); });
  }
  haz(ev) { const p = this.hz[ev.par]; p.visible = true; p.position.x = ev.par ? TILE : 0; p.material.opacity = 0.0; this.stage.tween(ev.warn, k => { p.material.opacity = 0.15 + 0.4 * k + 0.15 * Math.sin(k * 40); }, 'lin'); }
  // ---------- camera ----------
  look(dx, dy) { this.cy -= dx * 0.0055 * this.sens; this.cp = clamp(this.cp + dy * 0.0042 * this.sens, 0.12, 1.2); }
  follow(e, dt, lockTarget) {
    if (!e) return; const cam = this.stage.camera;
    if (lockTarget) { const want = Math.atan2(lockTarget.x - e.x, lockTarget.z - e.z); this.cy += angDiff(this.cy, want) * Math.min(1, 6 * dt); this.cp = damp(this.cp, 0.42, 3, dt); }
    const H = (PIECE_H[e.type] || 1) * SC * 0.8, tx = e.x, ty = H + (e.jump || 0) * 0.4, tz = e.z, d = this.dist * (1 + (e.size > 1.5 ? 0.15 : 0)), cp = Math.cos(this.cp);
    this.camT.set(tx - Math.sin(this.cy) * cp * d, ty + Math.sin(this.cp) * d + 1, tz - Math.cos(this.cy) * cp * d);
    cam.position.lerp(this.camT, Math.min(1, 10 * dt)); cam.lookAt(tx + Math.sin(this.cy) * 2, ty + 0.4, tz + Math.cos(this.cy) * 2);
  }
  // ---------- overlay ----------
  drawOverlay(ents, boss) {
    if (!this.ov) return; const c = this.ov, x = c.getContext('2d'), W = c.width, H = c.height, cam = this.stage.camera, v3 = new THREE.Vector3(); x.clearRect(0, 0, W, H); const k = W / innerWidth;
    const proj = (px, py, pz) => { v3.set(px, py, pz).project(cam); return v3.z > 1 || v3.z < -1 ? null : { x: (v3.x * 0.5 + 0.5) * W, y: (-v3.y * 0.5 + 0.5) * H }; };
    x.textAlign = 'center'; x.lineJoin = 'round';
    for (const e of ents) {
      if (e.dead || e.boss || e.st === 'dead') continue; const isMe = e.id === this.selfId; if (!isMe && e.hp >= e.maxHp && !e.name) continue; const hgt = PIECE_H[e.type] * SC * (e.size || 1) + 0.6, p = proj(e.x, hgt + (e.jump || 0), e.z); if (!p) continue;
      const dd = Math.hypot(cam.position.x - e.x, cam.position.z - e.z); if (dd > 45 && !isMe) continue; const w = (isMe ? 0 : 1) * 46 * k + 8, bw = Math.max(34, (isMe ? 0 : 46)) * k; if (isMe) continue;
      x.fillStyle = '#000a'; x.fillRect(p.x - bw / 2 - 1, p.y - 1, bw + 2, 7 * k + 2); x.fillStyle = e.team ? '#e0553a' : '#5ad6ff'; x.fillRect(p.x - bw / 2, p.y, bw * clamp(e.hp / e.maxHp, 0, 1), 7 * k);
      if (e.name) { x.font = `700 ${11 * k}px Vazirmatn,sans-serif`; x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 3 * k; x.strokeText(e.name, p.x, p.y - 4 * k); x.fillText(e.name, p.x, p.y - 4 * k); }
    }
    for (let i = this.nums.length - 1; i >= 0; i--) { const n = this.nums[i]; n.t += 1 / 60; if (n.t > 0.9) { this.nums.splice(i, 1); continue; } const p = proj(n.x, n.y + n.t * 2.2, n.z); if (!p) continue; x.globalAlpha = Math.min(1, (0.9 - n.t) * 3); x.font = `800 ${(n.big ? 26 : 19) * k}px Vazirmatn,sans-serif`; x.strokeStyle = '#000'; x.lineWidth = 4 * k; x.fillStyle = n.col; x.strokeText(n.txt, p.x, p.y); x.fillText(n.txt, p.x, p.y); x.globalAlpha = 1; }
    if (this.lock && !this.lock.dead) { const p = proj(this.lock.x, PIECE_H[this.lock.type] * SC * (this.lock.size || 1) * 0.55, this.lock.z); if (p) { x.strokeStyle = '#ffe14a'; x.lineWidth = 3 * k; x.beginPath(); const s = 16 * k; x.moveTo(p.x, p.y - s); x.lineTo(p.x + s, p.y); x.lineTo(p.x, p.y + s); x.lineTo(p.x - s, p.y); x.closePath(); x.stroke(); } }
  }
  resizeOverlay() { if (!this.ov) return; const d = Math.min(2, devicePixelRatio || 1); this.ov.width = Math.round(innerWidth * d); this.ov.height = Math.round(innerHeight * d); }
  dispose() { this.off.forEach(f => f()); this.clearVis(); for (const m of this.projv.values()) m.material.dispose(); this.stage.world.remove(this.group, this.fxg); this.group.traverse(c => { if (c.userData.shared) return; if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose(); if (c.material && !c.material.userData.shared) c.material.dispose(); }); }
}
// ---------- touch controls ----------
export class Controls {
  constructor(hud, view, o = {}) {
    this.view = view; this.jx = 0; this.jy = 0; this.cb = {}; this.held = { block: false }; this.souls = !!o.souls; this.o = o; const stageCanvas = view.stage.canvas;
    hud.insertAdjacentHTML('beforeend', `<canvas class="a-ov"></canvas><div class="a-zone"><div class="stick" hidden><i></i></div></div><div class="a-btns ${o.souls ? 'souls' : ''}">${o.btns.map(b => `<button class="ab ${b[2] || ''}" data-b="${b[0]}"><span>${b[1]}</span><i class="cdv"></i></button>`).join('')}</div>`);
    view.ov = hud.querySelector('.a-ov'); view.resizeOverlay(); this.zone = hud.querySelector('.a-zone'); this.stick = hud.querySelector('.stick'); this.knob = this.stick.querySelector('i'); this.btns = {}; hud.querySelectorAll('.ab').forEach(b => { this.btns[b.dataset.b] = b; });
    let sid = null, ox = 0, oy = 0; const R = 56;
    const zd = e => { if (sid !== null) return; sid = e.pointerId; this.zone.setPointerCapture(sid); const r = this.zone.getBoundingClientRect(); ox = e.clientX; oy = e.clientY; this.stick.hidden = false; this.stick.style.left = (ox - r.left) + 'px'; this.stick.style.top = (oy - r.top) + 'px'; this.knob.style.transform = 'translate(0,0)'; e.preventDefault(); };
    const zm = e => { if (e.pointerId !== sid) return; let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy); if (l > R) { dx = dx / l * R; dy = dy / l * R; } this.knob.style.transform = `translate(${dx}px,${dy}px)`; this.jx = dx / R; this.jy = -dy / R; };
    const zu = e => { if (e.pointerId !== sid) return; sid = null; this.jx = this.jy = 0; this.stick.hidden = true; };
    this.zone.addEventListener('pointerdown', zd); this.zone.addEventListener('pointermove', zm); this.zone.addEventListener('pointerup', zu); this.zone.addEventListener('pointercancel', zu);
    for (const [k, b] of Object.entries(this.btns)) { b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); if (k === 'block') this.held.block = true; else this.cb[k] && this.cb[k](); }); const up = () => { b.classList.remove('down'); if (k === 'block') this.held.block = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up); }
    let lid = null, lx = 0, ly = 0; const ld = e => { if (lid === null) { lid = e.pointerId; lx = e.clientX; ly = e.clientY; stageCanvas.setPointerCapture?.(lid); } }, lm = e => { if (e.pointerId !== lid) return; view.look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; }, lu = e => { if (e.pointerId === lid) lid = null; };
    stageCanvas.addEventListener('pointerdown', ld); stageCanvas.addEventListener('pointermove', lm); stageCanvas.addEventListener('pointerup', lu); stageCanvas.addEventListener('pointercancel', lu);
    this.kd = e => { const m = { KeyJ: 'atk', KeyK: 'skill', Space: 'dodge', KeyL: 'heavy', KeyE: 'flask', KeyQ: 'lock' }[e.code]; if (m && this.cb[m]) this.cb[m](); if (e.code === 'ShiftLeft') this.held.block = true; this.keys = this.keys || {}; this.keys[e.code] = 1; }; this.ku = e => { if (e.code === 'ShiftLeft') this.held.block = false; if (this.keys) this.keys[e.code] = 0; };
    addEventListener('keydown', this.kd); addEventListener('keyup', this.ku);
    this.off = () => { stageCanvas.removeEventListener('pointerdown', ld); stageCanvas.removeEventListener('pointermove', lm); stageCanvas.removeEventListener('pointerup', lu); stageCanvas.removeEventListener('pointercancel', lu); removeEventListener('keydown', this.kd); removeEventListener('keyup', this.ku); };
  }
  vec() { let x = this.jx, y = this.jy; const k = this.keys; if (k) { x += (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0); y += (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0); } return [clamp(x, -1, 1), clamp(y, -1, 1)]; }
  // world-space movement from camera yaw: forward=(sin cy, cos cy), right=(-cos cy, sin cy)
  world() { const [jx, jy] = this.vec(), cy = this.view.cy; return [Math.sin(cy) * jy - Math.cos(cy) * jx, Math.cos(cy) * jy + Math.sin(cy) * jx]; }
  cooldown(k, frac) { const b = this.btns[k]; if (b) b.querySelector('.cdv').style.transform = `scaleY(${clamp(frac, 0, 1)})`; }
}
