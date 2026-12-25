import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getItem } from '../data/catalog.js';
import { S } from '../core/save.js';
export const PIECE_H = [0, 0.85, 1.0, 1.18, 0.9, 1.28, 1.45];
const GEO = new Map(), MAT = new Map();
const V2 = a => new THREE.Vector2(Math.max(0.001, a[0]), a[1]);
function lathe(pts, seg, smooth) {
  let p = pts.map(V2);
  if (smooth) p = new THREE.SplineCurve(p).getPoints(smooth).map(v => new THREE.Vector2(Math.max(0.001, v.x), v.y));
  return new THREE.LatheGeometry(p, seg);
}
function box(w, h, d, x, y, z, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; }
function build(type, model, detail = 1) {
  const low = model === 'lowpoly', seg = low ? 8 : detail ? 28 : 14, sm = low ? 0 : detail ? 40 : 20, parts = [];
  const L = (pts, s = sm) => lathe(pts, seg, s);
  const sph = (r, y, sy = 1) => { const g = new THREE.SphereGeometry(r, seg, Math.max(5, seg >> 1)); g.scale(1, sy, 1); g.translate(0, y, 0); return g; };
  switch (type) {
    case 1: parts.push(L([[0, 0], [0.37, 0], [0.38, 0.05], [0.31, 0.1], [0.2, 0.17], [0.14, 0.3], [0.125, 0.42], [0.17, 0.47], [0.23, 0.49], [0.23, 0.52], [0.13, 0.55], [0, 0.55]]), sph(0.185, 0.66)); break;
    case 4: {
      parts.push(L([[0, 0], [0.39, 0], [0.41, 0.05], [0.33, 0.1], [0.25, 0.17], [0.21, 0.33], [0.22, 0.55], [0.3, 0.62], [0.32, 0.66], [0.32, 0.74], [0, 0.74]]));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; parts.push(box(0.14, 0.17, 0.1, Math.cos(a) * 0.27, 0.82, Math.sin(a) * 0.27, -a + Math.PI / 2)); }
      break;
    }
    case 3: parts.push(L([[0, 0], [0.37, 0], [0.39, 0.05], [0.3, 0.1], [0.19, 0.18], [0.13, 0.34], [0.115, 0.5], [0.16, 0.56], [0.22, 0.59], [0.17, 0.64], [0.19, 0.72], [0, 0.72]]), sph(0.19, 0.88, 1.38), sph(0.055, 1.13)); break;
    case 2: {
      parts.push(L([[0, 0], [0.38, 0], [0.4, 0.05], [0.32, 0.1], [0.28, 0.17], [0, 0.17]]));
      const P = [[-0.27, 0.1], [0.27, 0.1], [0.29, 0.3], [0.23, 0.46], [0.2, 0.6], [0.12, 0.74], [0.05, 0.88], [0.0, 1.0], [-0.06, 1.03], [-0.13, 0.98], [-0.28, 0.88], [-0.42, 0.74], [-0.47, 0.64], [-0.43, 0.57], [-0.31, 0.6], [-0.2, 0.52], [-0.15, 0.4], [-0.22, 0.28]];
      const cv = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0], p[1], 0)), true, 'centripetal'), pts = cv.getPoints(low ? 24 : detail ? 48 : 30).map(v => new THREE.Vector2(v.x, v.y));
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: low ? 1 : detail ? 2 : 1, curveSegments: 1 });
      g.translate(0, 0, -0.1); parts.push(g);
      for (const z of [-0.09, 0.09]) { const e = new THREE.ConeGeometry(0.05, 0.16, 6); e.translate(0, 0.08, 0); e.rotateZ(0.25); e.translate(-0.02, 1.0, z); parts.push(e); }
      break;
    }
    case 5: {
      parts.push(L([[0, 0], [0.39, 0], [0.41, 0.05], [0.32, 0.11], [0.2, 0.2], [0.14, 0.38], [0.13, 0.6], [0.17, 0.68], [0.26, 0.75], [0.27, 0.8], [0.2, 0.88], [0.15, 0.95], [0, 0.95]]));
      parts.push(L([[0.12, 0.92], [0.27, 1.1], [0.2, 1.12], [0.1, 1.0]], seg, 0));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, s = new THREE.SphereGeometry(0.05, 8, 6); s.translate(Math.cos(a) * 0.245, 1.15, Math.sin(a) * 0.245); parts.push(s); }
      parts.push(sph(0.08, 1.2)); break;
    }
    case 6: {
      parts.push(L([[0, 0], [0.4, 0], [0.42, 0.05], [0.33, 0.11], [0.21, 0.2], [0.15, 0.4], [0.14, 0.66], [0.18, 0.75], [0.28, 0.82], [0.29, 0.88], [0.21, 0.97], [0.16, 1.05], [0, 1.05]]));
      parts.push(L([[0.13, 1.02], [0.29, 1.2], [0.22, 1.22], [0.11, 1.1]], seg, 0));
      parts.push(box(0.08, 0.36, 0.08, 0, 1.38, 0), box(0.24, 0.08, 0.08, 0, 1.42, 0)); break;
    }
  }
  const g = mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)), false);
  parts.forEach(p => p.dispose()); g.computeBoundingSphere(); g.userData.shared = true; return g;
}
export function pieceGeo(type, model = 'staunton', detail = 1) { const k = model + type + detail; if (!GEO.has(k)) GEO.set(k, build(type, model, detail)); return GEO.get(k); }
export function pieceMat(setId, color) {
  const k = setId + color; if (MAT.has(k)) return MAT.get(k);
  const set = getItem('set', setId), d = color ? set.b : set.w;
  const m = new THREE.MeshStandardMaterial({ color: d.c, roughness: d.r, metalness: d.m, envMapIntensity: 1.3, flatShading: set.model === 'lowpoly' });
  if (d.e) { m.emissive = new THREE.Color(d.e); m.emissiveIntensity = d.ei || 1; }
  if (d.op) { m.transparent = true; m.opacity = d.op; m.depthWrite = true; }
  m.userData.shared = true; MAT.set(k, m); return m;
}
export function createPiece(type, color, setId = S.eq.set, faceZ = null, detail = 1) {
  const set = getItem('set', setId), mesh = new THREE.Mesh(pieceGeo(type, set.model, detail), pieceMat(setId, color));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.type = type; mesh.userData.color = color;
  const f = faceZ ?? (color ? 1 : -1); if (type === 2 && f > 0) mesh.rotation.y = Math.PI; mesh.userData.baseRotY = mesh.rotation.y;
  return mesh;
}
const EYE_Y = [0, 0.68, 0.78, 0.9, 0.62, 0.86, 0.98];
export function enemyMaterial(tint = '#ff2a2a', body = '#2a2230') {
  const k = 'enemy' + tint + body; if (MAT.has(k)) return MAT.get(k);
  const m = new THREE.MeshStandardMaterial({ color: body, roughness: 0.55, metalness: 0.35, emissive: tint, emissiveIntensity: 0.18, envMapIntensity: 1.1 }); m.userData.shared = true; MAT.set(k, m); return m;
}
export function addEyes(parent, type, color = '#ff3030') {
  const m = new THREE.MeshBasicMaterial({ color, toneMapped: false }), g = new THREE.SphereGeometry(0.035, 6, 5); g.userData.shared = true; m.userData.shared = true;
  for (const x of [-0.07, 0.07]) { const e = new THREE.Mesh(g, m); e.position.set(x, EYE_Y[type], type === 2 ? -0.2 : 0.17); parent.add(e); }
}
export const GLYPH = ['', '♟\uFE0E', '♞\uFE0E', '♝\uFE0E', '♜\uFE0E', '♛\uFE0E', '♚\uFE0E'];
