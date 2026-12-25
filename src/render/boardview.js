import * as THREE from 'three';
import { createPiece } from './pieces.js';
import { boardTextures, labelTexture, softDot } from './textures.js';
import { clamp, lerp, damp, bus } from '../core/util.js';
import { S } from '../core/save.js';
import { getItem } from '../data/catalog.js';
const FW = 0.5;
let OVMAT = null, OVGEO = null;
function ovShared() {
  if (OVMAT) return;
  const m = (c, o = 0.5, extra = {}) => { const x = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false, ...extra }); x.userData.shared = true; return x; };
  OVMAT = { last: m('#ffd24a', 0.3), dot: m('#ffe08a', 0.9), ring: m('#ff5a3a', 0.9, { side: THREE.DoubleSide }), sel: m('#5affb0', 0.38), chk: m('#ff2a2a', 0.55, { map: softDot() }), fog: m('#05030c', 0.72), mark: m('#5ad0ff', 0.4), bad: m('#ff3a3a', 0.45), good: m('#5aff8a', 0.4), tgt: m('#ffb347', 0.45) };
  const sq = new THREE.PlaneGeometry(0.98, 0.98); sq.rotateX(-Math.PI / 2); const dot = new THREE.CircleGeometry(0.17, 20); dot.rotateX(-Math.PI / 2); const ring = new THREE.RingGeometry(0.34, 0.45, 28); ring.rotateX(-Math.PI / 2);
  OVGEO = { sq, dot, ring }; for (const g of Object.values(OVGEO)) g.userData.shared = true;
}
export class BoardView {
  constructor(stage, o = {}) {
    this.stage = stage; this.cols = o.cols || 8; this.rows = o.rows || 8; this.onTap = o.onTap || null; this.interactive = o.interactive !== false;
    this.setId = o.setId || S.eq.set; this.theme = getItem('board', o.boardId || S.eq.board); this.pieces = new Map(); this.ovs = new Map(); this.selected = -1; this.orbit = !!o.orbit; this.userDrag = false;
    ovShared(); this.group = new THREE.Group(); stage.world.add(this.group); this.build();
    const R = 9 * Math.max(this.cols, this.rows) / 8; stage.setTheme(this.theme, R, Math.max(this.cols, this.rows) * 1.15);
    this.cam = { yaw: 0, pitch: 0.98, dist: 14, tx: 0, ty: 0.2, tz: 0 }; this.tgt = { ...this.cam }; this.sens = S.settings.camSens || 1;
    this.fit(); this.cam.dist = this.tgt.dist * 1.35; this.cam.pitch = 1.2; this.cam.yaw = 0.5;
    this.off = []; this.attach(); this.off.push(stage.addUpdater((dt, t) => this.update(dt, t))); this.off.push(bus.on('resize', () => this.fit()));
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  }
  build() {
    const { cols, rows } = this, th = this.theme, px = this.stage.qname === 'low' ? 64 : 96, tex = boardTextures(th, cols, rows, px);
    const rough = th.style === 'marble' || th.style === 'ice' || th.style === 'space' ? 0.22 : th.style === 'neon' ? 0.3 : 0.55;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(cols, rows), new THREE.MeshStandardMaterial({ map: tex.map, emissiveMap: tex.emissive, emissive: tex.emissive ? 0xffffff : 0x000000, emissiveIntensity: 1.3, roughness: rough, metalness: 0.06, envMapIntensity: 0.9 }));
    top.rotation.x = -Math.PI / 2; top.position.y = 0.002; top.receiveShadow = true; this.group.add(top); this.top = top;
    const fm = new THREE.MeshStandardMaterial({ color: th.frame, roughness: 0.5, metalness: 0.25, envMapIntensity: 1 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(cols + FW * 2, 0.5, rows + FW * 2), fm); slab.position.y = -0.25; slab.castShadow = slab.receiveShadow = true; this.group.add(slab);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(cols + FW * 2 + 0.7, 0.22, rows + FW * 2 + 0.7), new THREE.MeshStandardMaterial({ color: new THREE.Color(th.frame).multiplyScalar(0.6), roughness: 0.6, metalness: 0.3 })); plinth.position.y = -0.61; plinth.castShadow = plinth.receiveShadow = true; this.group.add(plinth);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(cols + 0.1, 0.02, rows + 0.1), new THREE.MeshStandardMaterial({ color: '#d9b36a', metalness: 1, roughness: 0.3, emissive: '#d9b36a', emissiveIntensity: th.style === 'neon' ? 1.2 : 0.1 })); trim.position.y = -0.011; this.group.add(trim);
    if (S.settings.coords) { const lab = new THREE.Mesh(new THREE.PlaneGeometry(cols + FW * 2, rows + FW * 2), new THREE.MeshBasicMaterial({ map: labelTexture(cols, rows, FW), transparent: true, depthWrite: false, toneMapped: false })); lab.rotation.x = -Math.PI / 2; lab.position.y = 0.004; lab.renderOrder = 2; this.group.add(lab); }
    this.pg = new THREE.Group(); this.group.add(this.pg);
  }
  sqF(sq) { return sq % this.cols; } sqR(sq) { return Math.floor(sq / this.cols); }
  pos(sq) { return new THREE.Vector3(this.sqF(sq) - (this.cols - 1) / 2, 0, (this.rows - 1) / 2 - this.sqR(sq)); }
  fromXZ(x, z) { const f = Math.floor(x + this.cols / 2), r = this.rows - 1 - Math.floor(z + this.rows / 2); return f < 0 || f >= this.cols || r < 0 || r >= this.rows ? -1 : r * this.cols + f; }
  // ---------- overlays ----------
  ov(sq, kind) {
    let o = this.ovs.get(sq); if (!o) { o = {}; this.ovs.set(sq, o); }
    if (!o[kind]) { const g = kind === 'dot' ? OVGEO.dot : kind === 'ring' ? OVGEO.ring : OVGEO.sq, m = new THREE.Mesh(g, OVMAT[kind]); const p = this.pos(sq); m.position.set(p.x, kind === 'fog' ? 0.03 : kind === 'chk' ? 0.012 : 0.014 + (kind === 'last' ? 0 : 0.002), p.z); if (kind === 'chk') m.scale.set(1.3, 1, 1.3); m.visible = false; m.renderOrder = 1; this.group.add(m); o[kind] = m; }
    return o[kind];
  }
  mark(sq, kind, on = true) { if (sq < 0) return; this.ov(sq, kind).visible = on; }
  clearMarks(...kinds) { for (const o of this.ovs.values()) for (const k in o) if (!kinds.length || kinds.includes(k)) o[k].visible = false; }
  showMoves(list) { this.clearMarks('dot', 'ring'); for (const t of list) this.mark(t.sq, t.cap ? 'ring' : 'dot'); }
  setLast(a, b) { this.clearMarks('last'); if (a >= 0) this.mark(a, 'last'); if (b >= 0) this.mark(b, 'last'); }
  setCheck(sq) { this.clearMarks('chk'); if (sq >= 0) this.mark(sq, 'chk'); }
  select(sq) { const old = this.pieces.get(this.selected); if (old) old.position.y = 0; this.selected = sq; this.clearMarks('sel'); if (sq >= 0) this.mark(sq, 'sel'); }
  setFog(visible) { for (let s = 0; s < this.cols * this.rows; s++) this.mark(s, 'fog', !visible.has(s)); for (const [s, m] of this.pieces) m.visible = visible.has(s) || m.userData.color === this.fogViewer; }
  // ---------- pieces ----------
  makeMesh(type, color) { return createPiece(type, color, this.setId, null, this.stage.qname === 'low' ? 0 : 1); }
  addPiece(sq, type, color, o = {}) {
    const m = this.makeMesh(type, color); m.userData.sq = sq; const p = this.pos(sq); m.position.copy(p); this.pg.add(m); this.pieces.set(sq, m);
    if (o.pop) { m.scale.setScalar(0.01); this.stage.tween(0.4, k => m.scale.setScalar(Math.max(0.01, k)), 'back'); }
    return m;
  }
  setPieces(list) { for (const m of this.pieces.values()) this.pg.remove(m); this.pieces.clear(); for (const p of list) this.addPiece(p.sq, p.type, p.color); this.selected = -1; }
  syncTo(list) {
    const want = new Map(list.map(p => [p.sq, p]));
    for (const [sq, m] of [...this.pieces]) { const w = want.get(sq); if (!w || w.type !== m.userData.type || w.color !== m.userData.color) { this.pg.remove(m); this.pieces.delete(sq); } }
    for (const p of list) if (!this.pieces.has(p.sq)) this.addPiece(p.sq, p.type, p.color);
  }
  removePiece(sq, o = {}) {
    const m = this.pieces.get(sq); if (!m) return Promise.resolve(); this.pieces.delete(sq); const p = m.position;
    if (o.fx !== false) this.stage.captureFx(p.x, 0.5, p.z, o.fxId);
    return this.stage.tween(o.dur ?? 0.35, k => { m.scale.setScalar(Math.max(0.01, 1 - k)); m.position.y = k * 0.6; m.rotation.y += 0.25; }, 'in').then(() => this.pg.remove(m));
  }
  async movePiece(from, to, o = {}) {
    const m = this.pieces.get(from); if (!m) return;
    this.pieces.delete(from); this.pieces.set(to, m); m.userData.sq = to; if (this.selected === from) this.selected = -1;
    const a = this.pos(from), b = this.pos(to), dist = a.distanceTo(b), dur = o.dur ?? clamp(0.24 + dist * 0.055, 0.26, 0.62), hop = o.hop ?? (m.userData.type === 2); let fired = false;
    await this.stage.tween(dur, (k) => {
      m.position.lerpVectors(a, b, k); m.position.y = Math.sin(k * Math.PI) * (hop ? 1.0 : 0.14);
      if (!fired && k > 0.72 && o.onMid) { fired = true; o.onMid(); }
    }, 'inOut');
    m.position.copy(b); const bx = m.userData.baseRotY || 0; m.rotation.y = bx;
    this.stage.burst(b.x, 0.05, b.z, { n: 6, speed: 0.8, size: 0.2, life: 0.4, c1: '#cbb89a', c2: '#8a7a66', gravity: 0, flat: true, spread: 0.3 });
    this.stage.tween(0.18, k => { m.scale.set(1 + 0.1 * Math.sin(k * 3.14), 1 - 0.12 * Math.sin(k * 3.14), 1 + 0.1 * Math.sin(k * 3.14)); }, 'lin').then(() => m.scale.setScalar(1));
  }
  async castleMove(kFrom, kTo, rFrom, rTo) {
    const km = this.pieces.get(kFrom), rm = this.pieces.get(rFrom); if (!km || !rm) return;
    this.pieces.delete(kFrom); this.pieces.delete(rFrom); this.pieces.set(kTo, km); this.pieces.set(rTo, rm); km.userData.sq = kTo; rm.userData.sq = rTo;
    const anim = (m, a, b, hop) => this.stage.tween(0.5, k => { m.position.lerpVectors(a, b, k); m.position.y = Math.sin(k * Math.PI) * hop; }, 'inOut').then(() => { m.position.copy(b); m.position.y = 0; });
    await Promise.all([anim(km, this.pos(kFrom), this.pos(kTo), 0.15), anim(rm, this.pos(rFrom), this.pos(rTo), 0.45)]);
  }
  promote(sq, type) {
    const old = this.pieces.get(sq); if (!old) return; const color = old.userData.color; this.pg.remove(old); const m = this.addPiece(sq, type, color, { pop: true }); const p = this.pos(sq);
    this.stage.burst(p.x, 1, p.z, { n: 40, speed: 3, size: 0.3, life: 0.9, up: 2, c1: '#ffd36a', c2: '#ffffff', gravity: -1 }); this.stage.ring(p.x, 0, p.z, { color: '#ffd36a', r1: 2.2, dur: 0.6 }); return m;
  }
  explode(sq, s = 1) { const p = this.pos(sq); this.stage.explosion(p.x, 0.4, p.z, s); }
  setSetId(id) { this.setId = id; const list = [...this.pieces].map(([sq, m]) => ({ sq, type: m.userData.type, color: m.userData.color })); this.setPieces(list); }
  // ---------- camera ----------
  fit() {
    const cam = this.stage.camera, asp = cam.aspect, tv = Math.tan(cam.fov * Math.PI / 360), th = tv * asp, p = this.tgt ? this.tgt.pitch : 1;
    const hw = this.cols / 2 + FW + 0.9, hd = this.rows / 2 + FW + 0.9;
    const dW = hw / th, dD = (hd * Math.sin(Math.max(0.5, p)) + 1.5) / tv; this.fitDist = Math.max(dW, dD) * 1.04;
    this.tgt.dist = clamp(this.tgt.dist && this.tgt.fitted ? this.tgt.dist : this.fitDist, this.fitDist * 0.5, this.fitDist * 1.6); this.tgt.fitted = true; if (!this.userZoom) this.tgt.dist = this.fitDist;
  }
  setView(name) {
    if (name === 'top') { this.tgt.pitch = 1.5; } else if (name === 'low') { this.tgt.pitch = 0.45; } else { this.tgt.pitch = 0.98; }
    this.userZoom = false; this.fit();
  }
  flipView(black) { const base = black ? Math.PI : 0; this.tgt.yaw = base + Math.round((this.tgt.yaw - base) / (Math.PI * 2)) * Math.PI * 2; }
  update(dt, t) {
    const c = this.cam, g = this.tgt;
    if (this.orbit && !this.userDrag) g.yaw += dt * 0.12;
    c.yaw = damp(c.yaw, g.yaw, 8, dt); c.pitch = damp(c.pitch, g.pitch, 8, dt); c.dist = damp(c.dist, g.dist, 8, dt); c.tx = damp(c.tx, g.tx, 6, dt); c.ty = damp(c.ty, g.ty, 6, dt); c.tz = damp(c.tz, g.tz, 6, dt);
    const cp = Math.cos(c.pitch), cam = this.stage.camera;
    cam.position.set(c.tx + Math.sin(c.yaw) * cp * c.dist, c.ty + Math.sin(c.pitch) * c.dist, c.tz + Math.cos(c.yaw) * cp * c.dist); cam.lookAt(c.tx, c.ty, c.tz);
    const s = this.pieces.get(this.selected); if (s) s.position.y = 0.16 + Math.sin(t * 6) * 0.035;
  }
  attach() {
    const cv = this.stage.canvas; this.ptrs = new Map(); let moved = 0, t0 = 0, multi = false, pd = 0;
    const down = e => { if (!this.interactive) return; cv.setPointerCapture?.(e.pointerId); this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.ptrs.size === 1) { moved = 0; t0 = e.timeStamp; multi = false; } else { multi = true; pd = this.pdist(); } };
    const move = e => {
      const p = this.ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (this.ptrs.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 14) { this.userDrag = true; this.tgt.yaw -= dx * 0.0065 * this.sens; this.tgt.pitch = clamp(this.tgt.pitch + dy * 0.005 * this.sens, 0.25, 1.52); } }
      else if (this.ptrs.size >= 2) { const d = this.pdist(); if (pd > 0) { this.tgt.dist = clamp(this.tgt.dist * (pd / d), this.fitDist * 0.45, this.fitDist * 1.7); this.userZoom = true; } pd = d; }
    };
    const up = e => { const had = this.ptrs.delete(e.pointerId); if (!had) return; if (!this.ptrs.size && !multi && moved < 14 && e.timeStamp - t0 < 3000) this.tap(e.clientX, e.clientY); if (!this.ptrs.size) setTimeout(() => { this.userDrag = false; }, 1500); };
    const wheel = e => { e.preventDefault(); this.tgt.dist = clamp(this.tgt.dist * (1 + e.deltaY * 0.001), this.fitDist * 0.45, this.fitDist * 1.7); this.userZoom = true; };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', wheel, { passive: false });
    this.off.push(() => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.removeEventListener('wheel', wheel); });
  }
  pdist() { const a = [...this.ptrs.values()]; return a.length < 2 ? 1 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
  pick(cx, cy) {
    const cam = this.stage.camera, r = this.stage.canvas.getBoundingClientRect(), v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, cam); const hits = this.ray.intersectObjects([...this.pieces.values()], false);
    if (hits.length) return hits[0].object.userData.sq;
    const pt = new THREE.Vector3(); if (this.ray.ray.intersectPlane(this.plane, pt)) return this.fromXZ(pt.x, pt.z); return -1;
  }
  tap(cx, cy) { const sq = this.pick(cx, cy); if (sq >= 0 && this.onTap) this.onTap(sq); }
  screenOf(sq) { const p = this.pos(sq); p.y = 0.5; p.project(this.stage.camera); return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight }; }
  dispose() { for (const f of this.off) f(); this.stage.world.remove(this.group); this.group.traverse(c => { if (c.userData.shared) return; if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose(); if (c.material && !c.material.userData.shared) { for (const k of ['map', 'emissiveMap']) if (c.material[k] && !c.material[k].userData.shared) c.material[k].dispose(); c.material.dispose(); } }); }
}
