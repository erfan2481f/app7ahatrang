// Themed scenery around the board / arena. R = radius where scenery stands.
import * as THREE from 'three';
import { rand, randi } from '../core/util.js';
import { lavaTexture, planetTexture } from './textures.js';
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0, ...o });
const glow = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
export function buildDecor(id, R, th) {
  const g = new THREE.Group(), upd = [], u = R / 9;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(R * 4, 64), std(new THREE.Color(th.d).multiplyScalar(0.1), { roughness: 0.95, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.62 * u; ground.receiveShadow = true; g.add(ground);
  const ring = new THREE.Mesh(new THREE.RingGeometry(R * 0.78, R * 0.8, 96), glow(th.rim, { transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = -0.6 * u; g.add(ring);
  const ang = (i, n, o = 0) => (i / n) * Math.PI * 2 + o;
  const pillar = (x, z, h, r, c, caps = true) => {
    const p = new THREE.Group(), m = std(c, { roughness: 0.55 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 16), m); shaft.position.y = h / 2 - 0.6 * u; shaft.castShadow = true; p.add(shaft);
    if (caps) for (const [y, w] of [[-0.6 * u + 0.15 * u, 1.9], [h - 0.6 * u - 0.1 * u, 1.9]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(r * w, 0.3 * u, r * w), m); b.position.y = y; b.castShadow = true; p.add(b); }
    p.position.set(x, 0, z); g.add(p); return p;
  };
  switch (id) {
    case 'hall': {
      for (let i = 0; i < 8; i++) { const a = ang(i, 8, 0.2), x = Math.cos(a) * R * 2.05, z = Math.sin(a) * R * 2.05; pillar(x, z, 9 * u, 0.55 * u, '#5a4632');
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.22 * u, 10, 8), glow('#ffb35a')); fl.position.set(x * 0.94, 8.2 * u, z * 0.94); g.add(fl); upd.push((dt, t) => { fl.scale.setScalar(1 + Math.sin(t * 9 + i * 3) * 0.18); });
        const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.6 * u, 5 * u), std(i % 2 ? '#7a1020' : '#1c2a6a', { side: THREE.DoubleSide, roughness: 0.9 })); ban.position.set(x * 0.96, 5 * u, z * 0.96); ban.rotation.y = -a + Math.PI / 2; g.add(ban); }
      break;
    }
    case 'columns': {
      for (let i = 0; i < 10; i++) { const a = ang(i, 10); pillar(Math.cos(a) * R * 2.0, Math.sin(a) * R * 2.0, 8 * u, 0.5 * u, '#d8d6e6'); }
      for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(R * (1.0 + i * 0.06), R * (1.04 + i * 0.06), 0.18 * u, 64), std('#bdbbd0', { roughness: 0.5 })); s.position.y = -0.55 * u + i * 0.001 - i * 0.18 * u; s.receiveShadow = true; g.add(s); }
      break;
    }
    case 'grid': {
      const pts = [], N = 30, S = R * 3.2;
      for (let i = -N; i <= N; i++) { const p = (i / N) * S; pts.push(p, 0, -S, p, 0, S, -S, 0, p, S, 0, p); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: th.rim, transparent: true, opacity: 0.45 })); lines.position.y = -0.58 * u; g.add(lines);
      for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(R * (0.95 + i * 0.22), 0.05 * u, 8, 96), glow(i % 2 ? th.fill : th.rim)); t.rotation.x = Math.PI / 2; t.position.y = (1.5 + i * 2.2) * u; g.add(t); upd.push((dt, tm) => { t.rotation.z += dt * (0.3 + i * 0.2) * (i % 2 ? -1 : 1); t.position.y = (1.5 + i * 2.2) * u + Math.sin(tm + i) * 0.3 * u; }); }
      for (let i = 0; i < 8; i++) { const a = ang(i, 8, 0.4), b = new THREE.Mesh(new THREE.BoxGeometry(0.25 * u, 10 * u, 0.25 * u), glow(i % 2 ? th.fill : th.rim, { transparent: true, opacity: 0.8 })); b.position.set(Math.cos(a) * R * 2.0, 4 * u, Math.sin(a) * R * 2.0); g.add(b); }
      break;
    }
    case 'crystals': {
      for (let i = 0; i < 18; i++) { const a = rand(0, 6.28), d = R * rand(1.5, 2.4), h = rand(2, 7) * u, c = new THREE.Mesh(new THREE.ConeGeometry(rand(0.4, 1) * u, h, 5), std('#bfeaff', { roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.78, emissive: '#5aaaff', emissiveIntensity: 0.35 }));
        c.position.set(Math.cos(a) * d, h / 2 - 0.6 * u, Math.sin(a) * d); c.rotation.set(rand(-0.25, 0.25), rand(0, 6), rand(-0.25, 0.25)); c.castShadow = true; g.add(c); }
      break;
    }
    case 'lava': {
      const lt = lavaTexture(), lava = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, R * 8), new THREE.MeshStandardMaterial({ color: '#331008', emissive: '#ff5a1f', emissiveMap: lt, emissiveIntensity: 1.3, roughness: 0.6 }));
      lava.rotation.x = -Math.PI / 2; lava.position.y = -1.2 * u; g.add(lava); ground.visible = false; upd.push((dt) => { lt.offset.x += dt * 0.012; lt.offset.y += dt * 0.006; });
      for (let i = 0; i < 16; i++) { const a = rand(0, 6.28), d = R * rand(1.4, 2.4), s = rand(0.6, 2.0) * u, r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), std('#1b1311', { roughness: 0.95, flatShading: true })); r.position.set(Math.cos(a) * d, s * 0.3 - 0.6 * u, Math.sin(a) * d); r.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6)); r.castShadow = true; g.add(r); }
      break;
    }
    case 'planet': {
      ground.visible = false;
      const pl = new THREE.Mesh(new THREE.SphereGeometry(6 * u, 48, 32), new THREE.MeshStandardMaterial({ map: planetTexture(), roughness: 0.8 })); pl.position.set(-R * 1.5, R * 0.9, -R * 2.6); g.add(pl);
      const rg = new THREE.Mesh(new THREE.TorusGeometry(9 * u, 0.5 * u, 2, 80), glow('#c9a8ff', { transparent: true, opacity: 0.5 })); rg.position.copy(pl.position); rg.rotation.set(1.3, 0.3, 0); rg.scale.z = 0.05; g.add(rg);
      upd.push((dt) => { pl.rotation.y += dt * 0.03; });
      for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), d = R * rand(1.1, 2.4), s = rand(0.2, 0.9) * u, r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), std('#51456e', { roughness: 0.9, flatShading: true })); r.position.set(Math.cos(a) * d, rand(-1.5, 3) * u, Math.sin(a) * d); g.add(r); const sp = rand(0.1, 0.5); upd.push((dt) => { r.rotation.x += dt * sp; r.rotation.y += dt * sp * 0.7; }); }
      break;
    }
    case 'trees': {
      for (let i = 0; i < 22; i++) { const a = rand(0, 6.28), d = R * rand(1.5, 2.8), s = rand(0.9, 1.7) * u, tr = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.3 * s, 2 * s, 7), std('#4a3220')); trunk.position.y = s - 0.6 * u; trunk.castShadow = true; tr.add(trunk);
        for (let k = 0; k < 3; k++) { const cn = new THREE.Mesh(new THREE.ConeGeometry((1.5 - k * 0.35) * s, 2.2 * s, 8), std(k % 2 ? '#2f7a45' : '#3a9a52', { roughness: 0.9 })); cn.position.y = (2.2 + k * 1.2) * s - 0.6 * u; cn.castShadow = true; tr.add(cn); }
        tr.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); g.add(tr); }
      for (let i = 0; i < 12; i++) { const a = rand(0, 6.28), d = R * rand(1.3, 2.0), m = new THREE.Mesh(new THREE.SphereGeometry(0.3 * u, 8, 6, 0, 6.3, 0, 1.6), glow(i % 2 ? '#7affd0' : '#ffb3f0')); m.position.set(Math.cos(a) * d, -0.6 * u, Math.sin(a) * d); g.add(m); }
      break;
    }
  }
  return { group: g, update: (dt, t) => { for (const f of upd) f(dt, t); }, upd };
}
