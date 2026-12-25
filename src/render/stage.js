import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { rand, randi, clamp, ease, bus, lerp } from '../core/util.js';
import { S } from '../core/save.js';
import { getItem } from '../data/catalog.js';
import { buildDecor } from './decor.js';

export const QUALITY = { low: { dpr: 1, shadow: 0, bloom: false, part: 0.5 }, med: { dpr: 1.5, shadow: 1024, bloom: false, part: 1 }, high: { dpr: 2, shadow: 2048, bloom: true, part: 1 } };
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
class Particles {
  constructor(max = 1800) {
    this.max = max; this.head = 0; this.quality = 1;
    const m = max, g = new THREE.BufferGeometry();
    this.pos = new Float32Array(m * 3); this.col = new Float32Array(m * 3); this.size = new Float32Array(m); this.alpha = new Float32Array(m);
    this.vel = new Float32Array(m * 3); this.life = new Float32Array(m); this.life0 = new Float32Array(m); this.grav = new Float32Array(m); this.drag = new Float32Array(m); this.sz0 = new Float32Array(m); this.shrink = new Uint8Array(m);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 500 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size; attribute float alpha; varying vec3 vC; varying float vA; uniform float scale; void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*scale/max(0.1,-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-.5; float r=length(d)*2.; if(r>1.) discard; float a=1.-r; a*=a; gl_FragColor=vec4(vC*1.4,a*vA); ' + TAIL + ' }',
      vertexColors: true,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 10;
  }
  emit(o) {
    const n = Math.max(1, Math.round((o.n || 10) * this.quality)), c1 = new THREE.Color(o.c1 || '#fff'), c2 = new THREE.Color(o.c2 || o.c1 || '#fff');
    for (let k = 0; k < n; k++) {
      const i = this.head; this.head = (this.head + 1) % this.max; const i3 = i * 3;
      const sp = o.spread || 0; this.pos[i3] = o.x + (Math.random() - 0.5) * sp; this.pos[i3 + 1] = o.y + (Math.random() - 0.5) * sp * (o.flat ? 0 : 1); this.pos[i3 + 2] = o.z + (Math.random() - 0.5) * sp;
      let dx = Math.random() * 2 - 1, dy = Math.random() * 2 - 1, dz = Math.random() * 2 - 1; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      const s = (o.speed ?? 3) * (0.35 + Math.random() * 0.65);
      if (o.inward) { this.pos[i3] += dx * o.inward; this.pos[i3 + 1] += dy * o.inward * 0.5; this.pos[i3 + 2] += dz * o.inward; this.vel[i3] = -dx * o.inward * 2.2; this.vel[i3 + 1] = -dy * o.inward; this.vel[i3 + 2] = -dz * o.inward * 2.2; }
      else { this.vel[i3] = dx * s; this.vel[i3 + 1] = dy * s * (o.flat ? 0.2 : 1) + (o.up || 0) * (0.5 + Math.random()); this.vel[i3 + 2] = dz * s; }
      const t = Math.random(), c = c1.clone().lerp(c2, t); this.col[i3] = c.r; this.col[i3 + 1] = c.g; this.col[i3 + 2] = c.b;
      this.life[i] = this.life0[i] = (o.life || 0.8) * (0.6 + Math.random() * 0.6); this.grav[i] = o.gravity || 0; this.drag[i] = o.drag ?? 1.2;
      this.sz0[i] = (o.size || 0.3) * (0.6 + Math.random() * 0.8); this.shrink[i] = o.noShrink ? 0 : 1; this.size[i] = this.sz0[i]; this.alpha[i] = 1;
    }
  }
  update(dt) {
    const p = this.pos, v = this.vel;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt; if (this.life[i] <= 0) { this.size[i] = 0; this.alpha[i] = 0; continue; }
      const i3 = i * 3, k = Math.max(0, 1 - this.drag[i] * dt); v[i3] *= k; v[i3 + 1] = v[i3 + 1] * k - this.grav[i] * dt; v[i3 + 2] *= k;
      p[i3] += v[i3] * dt; p[i3 + 1] += v[i3 + 1] * dt; p[i3 + 2] += v[i3 + 2] * dt;
      const t = this.life[i] / this.life0[i]; this.alpha[i] = Math.min(1, t * 2.2); this.size[i] = this.sz0[i] * (this.shrink[i] ? 0.3 + 0.7 * t : 1);
    }
    const a = this.points.geometry.attributes; a.position.needsUpdate = a.color.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = true;
  }
}
const AMB = {
  dust: { c: '#ffd9a0', c2: '#ffe9c8', sp: 0.12, sway: 0.8, size: 0.14, n: 140, H: 12 }, ember: { c: '#ff6a2a', c2: '#ffc04a', sp: 1.1, sway: 1.0, size: 0.18, n: 160, H: 14 },
  snow: { c: '#ffffff', c2: '#cfeaff', sp: -0.9, sway: 1.2, size: 0.16, n: 200, H: 14 }, spark: { c: '#00e5ff', c2: '#ff2bd6', sp: 0.7, sway: 0.5, size: 0.14, n: 140, H: 12 },
  stars: { c: '#ffffff', c2: '#b8a8ff', sp: 0.0, sway: 0.0, size: 0.14, n: 160, H: 14 }, fireflies: { c: '#d6ff7a', c2: '#7affd0', sp: 0.08, sway: 1.8, size: 0.24, n: 90, H: 6 },
};
class Ambient {
  constructor(kind, W = 22, scale = 1) {
    const P = AMB[kind] || AMB.dust, n = P.n, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * W * 2; pos[i * 3 + 1] = Math.random() * P.H * scale; pos[i * 3 + 2] = (Math.random() - 0.5) * W * 2; for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 500 }, uC1: { value: new THREE.Color(P.c) }, uC2: { value: new THREE.Color(P.c2) }, uSp: { value: P.sp * scale }, uSway: { value: P.sway * scale }, uH: { value: P.H * scale }, uSize: { value: P.size * scale } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 aSeed; uniform float uTime,uScale,uSp,uSway,uH,uSize; varying float vA; varying float vM; void main(){ vec3 p=position; p.y=mod(p.y+uTime*uSp*(0.5+aSeed.x),uH); p.x+=sin(uTime*0.4+aSeed.w*6.28)*uSway; p.z+=cos(uTime*0.35+aSeed.w*6.28)*uSway; vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=uSize*(0.6+aSeed.y)*uScale/max(0.1,-mv.z); vA=smoothstep(0.,2.,p.y)*smoothstep(uH,uH-2.,p.y)*(0.55+0.45*sin(uTime*2.+aSeed.w*20.)); vM=aSeed.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uC1,uC2; varying float vA; varying float vM; void main(){ vec2 d=gl_PointCoord-.5; float r=length(d)*2.; if(r>1.) discard; float a=1.-r; a*=a; gl_FragColor=vec4(mix(uC1,uC2,vM)*1.3,a*vA*0.9); ' + TAIL + ' }',
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
  }
  update(t) { this.mat.uniforms.uTime.value = t; }
}
export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.time = 0; this.updaters = new Set(); this.tweens = []; this.fpsAcc = 0; this.fpsN = 0; this.fpsLow = 0; this.running = true; this.shk = new THREE.Vector3(); this.shakeT = 0; this.shakeM = 0; this.hitStop = 0;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setClearColor(0x05030c, 1);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 700); this.camera.position.set(0, 9, 11); this.camera.lookAt(0, 0, 0);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); this.scene.environmentIntensity = 0.55;
    this.themeGroup = new THREE.Group(); this.world = new THREE.Group(); this.scene.add(this.themeGroup, this.world);
    this.hemi = new THREE.HemisphereLight(0xaab4ff, 0x302040, 0.5); this.key = new THREE.DirectionalLight(0xfff0d0, 2.4); this.key.position.set(7, 14, 6); this.key.castShadow = true;
    this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.03; this.scene.add(this.hemi, this.key, this.key.target);
    this.rimL = new THREE.PointLight(0xff9a55, 60, 60, 2); this.rimL.position.set(-8, 5, -8); this.fillL = new THREE.PointLight(0x7a6aff, 40, 60, 2); this.fillL.position.set(8, 4, 8); this.scene.add(this.rimL, this.fillL);
    this.flashes = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 30, 2); this.scene.add(l); return l; }); this.flashI = 0;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color('#2b1b4d') }, bot: { value: new THREE.Color('#0c0718') }, hor: { value: new THREE.Color('#7a4630') }, stars: { value: 0.5 } },
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 top,bot,hor; uniform float stars; varying vec3 vP; float h(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); } void main(){ float y=vP.y; vec3 c = y>0. ? mix(hor,top,pow(y,.55)) : mix(hor,bot,pow(-y,.45)); float s=step(.9972,h(floor(vP*230.)))*stars*smoothstep(.0,.35,y+.05); c+=vec3(s); gl_FragColor=vec4(c,1.); ' + TAIL + ' }',
    })); this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.particles = new Particles(); this.scene.add(this.particles.points);
    this.rings = []; this.ringPool = [];
    const qs = S.settings.quality; this.qname = qs === 'auto' ? (Math.min(devicePixelRatio || 1, 3) >= 2.5 ? 'med' : 'med') : (QUALITY[qs] ? qs : 'med');
    this.applyQuality(this.qname); this.resize();
    addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    this.last = performance.now(); const loop = (t) => { requestAnimationFrame(loop); this.frame(t); }; requestAnimationFrame(loop);
  }
  applyQuality(name) {
    const q = QUALITY[name]; this.qname = name; this.q = q;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr));
    this.renderer.shadowMap.enabled = q.shadow > 0; this.key.castShadow = q.shadow > 0;
    if (q.shadow) { this.key.shadow.mapSize.set(q.shadow, q.shadow); if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; } }
    this.scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { m.needsUpdate = true; }); } });
    this.particles.quality = q.part;
    if (q.bloom) this.initComposer(); else this.composer = null;
    this.resize();
  }
  initComposer() {
    if (this.composer) return;
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt); this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), this.bloomBase ?? 0.3, 0.55, 0.82); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
  }
  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.applyShift(w, h);
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); }
    const sc = (h * this.renderer.getPixelRatio()) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.particles.mat.uniforms.scale.value = sc; for (const a of this.ambients || []) a.mat.uniforms.uScale.value = sc;
    bus.emit('resize', w, h);
  }
  setShift(f) { this.shiftY = f; this.applyShift(innerWidth, innerHeight); }
  applyShift(w, h) { const c = this.camera; if (this.shiftY) c.setViewOffset(w, h, 0, Math.round(h * this.shiftY), w, h); else c.clearViewOffset(); c.updateProjectionMatrix(); }
  addUpdater(fn) { this.updaters.add(fn); return () => this.updaters.delete(fn); }
  tween(dur, fn, ez = 'out') {
    let tw; const p = new Promise(res => { tw = { t: 0, dur: Math.max(0.0001, dur), fn, ez: ease[ez] || ease.out, res, dead: false }; this.tweens.push(tw); });
    p.cancel = () => { tw.dead = true; tw.res(); }; return p;
  }
  wait(sec) { return this.tween(sec, null, 'lin'); }
  shake(m = 0.2, d = 0.3) { this.shakeM = Math.max(this.shakeM, m); this.shakeT = Math.max(this.shakeT, d); this.shakeD = Math.max(this.shakeD || 0, d); }
  hitstop(sec) { this.hitStop = Math.max(this.hitStop, sec); }
  frame(t) {
    let dt = Math.min(window.__qaCap || 0.05, (t - this.last) / 1000); this.last = t;
    if (!this.running) return;
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc >= 3) {
      const fps = this.fpsN / this.fpsAcc; this.fps = fps; this.fpsAcc = 0; this.fpsN = 0;
      if (S.settings.quality === 'auto' && this.autoOk) { if (fps < 27) this.fpsLow++; else this.fpsLow = 0; if (this.fpsLow >= 2 && this.qname !== 'low') { this.applyQuality(this.qname === 'high' ? 'med' : 'low'); this.fpsLow = 0; bus.emit('quality', this.qname); } }
    }
    this.camera.position.sub(this.shk); this.shk.set(0, 0, 0);
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.05; }
    this.time += dt;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i]; if (tw.dead) { this.tweens.splice(i, 1); continue; }
      tw.t += dt; const k = Math.min(1, tw.t / tw.dur); if (tw.fn) tw.fn(tw.ez(k), k);
      if (k >= 1) { this.tweens.splice(i, 1); tw.res(); }
    }
    for (const u of this.updaters) u(dt, this.time);
    if (this.decor) this.decor.update(dt, this.time);
    for (const a of this.ambients || []) a.update(this.time);
    for (const l of this.flashes) if (l.intensity > 0) { l.intensity *= Math.exp(-dt * 9); if (l.intensity < 0.5) l.intensity = 0; }
    this.particles.update(dt);
    if (this.shakeT > 0) { this.shakeT -= dt; const k = Math.max(0, this.shakeT / (this.shakeD || 0.3)) * this.shakeM; this.shk.set((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, (Math.random() - 0.5) * k); this.camera.position.add(this.shk); if (this.shakeT <= 0) { this.shakeM = 0; this.shakeD = 0; } }
    if (window.__qaNoRender) return;
    if (this.composer && this.q.bloom) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }
  setTheme(th, R = 9, shadowR = 11) {
    this.theme = th; const c = (x) => new THREE.Color(x);
    this.sky.material.uniforms.top.value.copy(c(th.sky[0])); this.sky.material.uniforms.bot.value.copy(c(th.sky[1])); this.sky.material.uniforms.hor.value.copy(c(th.sky[2])); this.sky.material.uniforms.stars.value = th.ambient === 'stars' || th.id === 'neon' ? 1 : 0.35;
    this.scene.fog = new THREE.FogExp2(c(th.fog), 0.018 * (9 / R)); this.renderer.setClearColor(c(th.fog));
    this.key.color.copy(c(th.key)); this.key.intensity = th.ki; this.rimL.color.copy(c(th.rim)); this.fillL.color.copy(c(th.fill));
    this.hemi.color.copy(c(th.fill)).lerp(c('#ffffff'), 0.5); this.renderer.toneMappingExposure = th.exp || 1;
    this.scene.environmentIntensity = 0.5; this.bloomBase = th.bloom; if (this.bloom) this.bloom.strength = th.bloom;
    this.setShadowArea(shadowR);
    this.rimL.position.set(-R * 0.9, R * 0.55, -R * 0.9); this.fillL.position.set(R * 0.9, R * 0.45, R * 0.9); this.rimL.distance = this.fillL.distance = R * 7; const sc = R / 9; this.rimL.intensity = 70 * sc * sc; this.fillL.intensity = 40 * sc * sc;
    this.themeGroup.clear(); this.decor = buildDecor(th.decor, R, th); this.themeGroup.add(this.decor.group);
    for (const a of this.ambients || []) { this.themeGroup.remove(a.points); a.points.geometry.dispose(); a.mat.dispose(); }
    this.ambients = []; const am = new Ambient(th.ambient, R * 1.6, R / 9); am.mat.uniforms.uScale.value = this.particles.mat.uniforms.scale.value; this.ambients.push(am); this.themeGroup.add(am.points);
    this.camera.far = 900 * (R / 9 > 2 ? 2 : 1); this.camera.updateProjectionMatrix();
  }
  setShadowArea(r) {
    const s = this.key.shadow.camera; s.left = -r; s.right = r; s.top = r; s.bottom = -r; s.near = 1; s.far = r * 6; s.updateProjectionMatrix();
    this.key.position.set(r * 0.65, r * 1.3, r * 0.55); this.key.target.position.set(0, 0, 0);
  }
  clearWorld() {
    const kill = (o) => { o.traverse(c => { if (c.userData.shared) return; if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose(); if (c.material && !c.material.userData.shared) (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => { if (!m.userData.shared) { for (const k of ['map', 'emissiveMap']) if (m[k] && !m[k].userData.shared) m[k].dispose(); m.dispose(); } }); }); };
    for (const c of [...this.world.children]) { this.world.remove(c); kill(c); }
    this.updaters.clear(); this.tweens.length = 0; this.rings.forEach(r => { r.mesh.visible = false; this.ringPool.push(r.mesh); }); this.rings.length = 0;
  }
  // ---------- effects ----------
  flash(x, y, z, color = '#ffffff', intensity = 60, dist = 20) { const l = this.flashes[this.flashI++ % this.flashes.length]; l.position.set(x, y, z); l.color.set(color); l.intensity = intensity; l.distance = dist; }
  ring(x, y, z, o = {}) {
    let m = this.ringPool.pop();
    if (!m) { m = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.rotation.x = -Math.PI / 2; m.geometry.userData.shared = true; m.material.userData.shared = true; m.userData.shared = true; }
    m.material.color.set(o.color || '#ffffff'); m.position.set(x, y + 0.03, z); m.visible = true; this.scene.add(m);
    const r0 = o.r0 ?? 0.2, r1 = o.r1 ?? 3, th = o.thick ?? 1; const obj = { mesh: m }; this.rings.push(obj);
    this.tween(o.dur || 0.5, (k) => { const r = lerp(r0, r1, k); m.scale.set(r, r, 1); m.material.opacity = (1 - k) * (o.alpha ?? 0.9); }, 'out').then(() => { m.visible = false; this.scene.remove(m); this.ringPool.push(m); const i = this.rings.indexOf(obj); if (i >= 0) this.rings.splice(i, 1); });
  }
  beam(a, b, o = {}) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length(), w = o.w || 0.12;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w, w, len, 6, 1, true), new THREE.MeshBasicMaterial({ color: o.color || '#fff', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); this.scene.add(m);
    this.tween(o.dur || 0.2, (k) => { m.material.opacity = (1 - k) * 0.9; m.scale.x = m.scale.z = 1 + k * (o.grow ?? 0.4); }, 'lin').then(() => { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
  }
  bolt(x, z, y0 = 14, color = '#cfe8ff') { let px = x + rand(-1, 1), py = y0, pz = z + rand(-1, 1); for (let i = 1; i <= 7; i++) { const t = i / 7, nx = i === 7 ? x : x + rand(-1, 1) * (1 - t), ny = y0 * (1 - t), nz = i === 7 ? z : z + rand(-1, 1) * (1 - t); this.beam(new THREE.Vector3(px, py, pz), new THREE.Vector3(nx, ny, nz), { color, w: 0.09, dur: 0.28 }); px = nx; py = ny; pz = nz; } }
  burst(x, y, z, o = {}) { this.particles.emit({ x, y, z, ...o }); }
  explosion(x, y, z, s = 1) {
    this.particles.emit({ x, y, z, n: 70 * s, speed: 5 * s, size: 0.5 * s, life: 0.9, gravity: 2, c1: '#ffd36a', c2: '#ff4a12', drag: 2 });
    this.particles.emit({ x, y, z, n: 40 * s, speed: 2 * s, size: 0.8 * s, life: 1.4, up: 2, gravity: -1, c1: '#553322', c2: '#221510', drag: 1.5, noShrink: false });
    this.ring(x, y, z, { color: '#ffb25a', r0: 0.3, r1: 3.5 * s, dur: 0.5 }); this.flash(x, y + 1, z, '#ff9a4a', 120 * s, 25); this.shake(0.35 * s, 0.4);
  }
  captureFx(x, y, z, fxId) {
    const fx = getItem('fx', fxId || S.eq.fx), c1 = fx.c1, c2 = fx.c2;
    switch (fx.kind) {
      case 'fire': this.particles.emit({ x, y: y + 0.2, z, n: 60, speed: 1.8, up: 2.5, size: 0.5, life: 1, gravity: -2.5, c1, c2, spread: 0.5 }); this.flash(x, y + 1, z, c1, 60, 14); break;
      case 'lightning': this.bolt(x, z); this.flash(x, y + 2, z, '#cfe8ff', 160, 22); this.particles.emit({ x, y, z, n: 40, speed: 5, size: 0.28, life: 0.5, gravity: 2, c1, c2 }); this.shake(0.15, 0.2); break;
      case 'void': this.particles.emit({ x, y: y + 0.5, z, n: 50, inward: 2.2, size: 0.35, life: 0.6, c1, c2, drag: 0 }); this.ring(x, y, z, { color: c1, r0: 2.2, r1: 0.1, dur: 0.5 }); this.flash(x, y + 1, z, c1, 70, 14); break;
      case 'confetti': this.particles.emit({ x, y: y + 0.5, z, n: 70, speed: 5, up: 3, size: 0.2, life: 1.3, gravity: 7, c1: '#ff5a8a', c2: '#5ad6ff', noShrink: true }); this.particles.emit({ x, y: y + 0.5, z, n: 40, speed: 4, up: 3, size: 0.2, life: 1.3, gravity: 7, c1: '#ffe85a', c2: '#8aff7a', noShrink: true }); break;
      case 'ice': this.particles.emit({ x, y: y + 0.4, z, n: 50, speed: 4, up: 1.5, size: 0.3, life: 0.9, gravity: 5, c1, c2 }); this.ring(x, y, z, { color: c1, r0: 0.3, r1: 2, dur: 0.5 }); this.flash(x, y + 1, z, '#9fdcff', 70, 14); break;
      default: this.particles.emit({ x, y: y + 0.4, z, n: 46, speed: 4.2, up: 1.2, size: 0.36, life: 0.8, gravity: 6, c1, c2 }); this.ring(x, y, z, { color: c1, r0: 0.2, r1: 1.8, dur: 0.4 }); this.flash(x, y + 1, z, c1, 60, 12);
    }
  }
}
