import * as THREE from 'three';
import { rng, hashStr } from '../core/util.js';
const mkc = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function canvasTex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const shade = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };
function wobble(x, r, x0, y0, s, horizontal, steps = 8) {
  x.beginPath();
  const a = r() * s, amp = s * (0.01 + r() * 0.03), ph = r() * 6;
  for (let i = 0; i <= steps; i++) { const u = (i / steps) * s; const w = Math.sin(u * 0.08 + ph) * amp; if (horizontal) { i ? x.lineTo(x0 + u, y0 + a + w) : x.moveTo(x0, y0 + a + w); } else { i ? x.lineTo(x0 + a + w, y0 + u) : x.moveTo(x0 + a + w, y0); } }
  x.stroke();
}
function crack(x, r, x0, y0, s, w) {
  let px = x0 + r() * s, py = y0 + r() * s; x.beginPath(); x.moveTo(px, py); x.lineWidth = w;
  for (let i = 0; i < 5; i++) { px += (r() - 0.5) * s * 0.5; py += (r() - 0.5) * s * 0.5; x.lineTo(px, py); if (r() < 0.3) { const bx = px + (r() - 0.5) * s * 0.4, by = py + (r() - 0.5) * s * 0.4; x.moveTo(px, py); x.lineTo(bx, by); x.moveTo(px, py); } }
  x.stroke();
}
function paint(x, ex, th, light, x0, y0, s, r) {
  const base = light ? th.l : th.d; x.save(); x.beginPath(); x.rect(x0, y0, s, s); x.clip();
  x.fillStyle = base; x.fillRect(x0, y0, s, s);
  switch (th.style) {
    case 'wood': {
      for (let i = 0; i < s / 3; i++) { x.strokeStyle = r() < 0.7 ? `rgba(0,0,0,${0.05 + r() * 0.1})` : `rgba(255,240,210,${0.04 + r() * 0.06})`; x.lineWidth = 1 + r() * 2.2; wobble(x, r, x0, y0, s, true); }
      if (r() < 0.5) { x.strokeStyle = 'rgba(0,0,0,.16)'; x.lineWidth = 1; x.beginPath(); x.ellipse(x0 + r() * s, y0 + r() * s, s * 0.05, s * 0.025, 0, 0, 7); x.stroke(); }
      break;
    }
    case 'marble': {
      for (let i = 0; i < 4; i++) { x.strokeStyle = light ? `rgba(70,70,100,${0.12 + r() * 0.2})` : `rgba(210,210,240,${0.1 + r() * 0.2})`; x.lineWidth = 0.6 + r() * 1.8; x.beginPath(); x.moveTo(x0 + r() * s, y0); x.bezierCurveTo(x0 + r() * s, y0 + s * 0.3, x0 + r() * s, y0 + s * 0.6, x0 + r() * s, y0 + s); x.stroke(); }
      for (let i = 0; i < 5; i++) { const g = x.createRadialGradient(x0 + r() * s, y0 + r() * s, 0, x0 + r() * s, y0 + r() * s, s * 0.5); g.addColorStop(0, light ? 'rgba(120,120,160,.07)' : 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(x0, y0, s, s); }
      break;
    }
    case 'neon': {
      const col = light ? '#00e5ff' : '#ff2bd6'; x.strokeStyle = col; x.lineWidth = Math.max(2, s * 0.03); x.strokeRect(x0 + s * 0.06, y0 + s * 0.06, s * 0.88, s * 0.88);
      x.globalAlpha = 0.25; x.lineWidth = 1; x.beginPath(); x.moveTo(x0 + s / 2, y0 + s * 0.2); x.lineTo(x0 + s / 2, y0 + s * 0.8); x.moveTo(x0 + s * 0.2, y0 + s / 2); x.lineTo(x0 + s * 0.8, y0 + s / 2); x.stroke(); x.globalAlpha = 1;
      if (ex) { ex.save(); ex.beginPath(); ex.rect(x0, y0, s, s); ex.clip(); ex.strokeStyle = col; ex.lineWidth = Math.max(2, s * 0.04); ex.strokeRect(x0 + s * 0.06, y0 + s * 0.06, s * 0.88, s * 0.88); ex.restore(); }
      break;
    }
    case 'ice': {
      for (let i = 0; i < 3; i++) { x.strokeStyle = `rgba(255,255,255,${0.35 + r() * 0.4})`; crack(x, r, x0, y0, s, 1 + r() * 1.5); }
      for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.18})`; x.fillRect(x0 + r() * s, y0 + r() * s, 1 + r() * 3, 1 + r() * 3); }
      break;
    }
    case 'lava': {
      const n = light ? 2 : 4;
      for (let i = 0; i < n; i++) { const sd = r() * 1e9; const r2 = rng(sd | 0); x.strokeStyle = 'rgba(255,110,40,.35)'; crack(x, r2, x0, y0, s, 2.5); if (ex) { const r3 = rng(sd | 0); ex.save(); ex.beginPath(); ex.rect(x0, y0, s, s); ex.clip(); ex.strokeStyle = '#ff5a1f'; crack(ex, r3, x0, y0, s, 2.5); ex.restore(); } }
      for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.25})`; x.fillRect(x0 + r() * s, y0 + r() * s, 1 + r() * 4, 1 + r() * 4); }
      break;
    }
    case 'space': {
      if (light) for (let i = 0; i < 3; i++) { const g = x.createRadialGradient(x0 + r() * s, y0 + r() * s, 0, x0 + s / 2, y0 + s / 2, s * 0.7); g.addColorStop(0, r() < 0.5 ? 'rgba(160,90,255,.35)' : 'rgba(70,140,255,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(x0, y0, s, s); }
      for (let i = 0; i < 26; i++) { const px = x0 + r() * s, py = y0 + r() * s, a = 0.4 + r() * 0.6, q = r() < 0.15 ? 2 : 1; x.fillStyle = `rgba(255,255,255,${a})`; x.fillRect(px, py, q, q); if (ex && r() < 0.5) { ex.fillStyle = `rgba(255,255,255,${a})`; ex.fillRect(px, py, q, q); } }
      break;
    }
    case 'forest': {
      for (let i = 0; i < 70; i++) { x.fillStyle = light ? (r() < 0.5 ? 'rgba(40,90,30,.28)' : 'rgba(210,255,150,.22)') : (r() < 0.5 ? 'rgba(0,0,0,.25)' : 'rgba(120,90,50,.3)'); x.beginPath(); x.ellipse(x0 + r() * s, y0 + r() * s, 1 + r() * 3, 0.6 + r() * 1.6, r() * 3, 0, 7); x.fill(); }
      if (light) for (let i = 0; i < 12; i++) { x.strokeStyle = 'rgba(30,100,30,.35)'; x.lineWidth = 1; const gx = x0 + r() * s, gy = y0 + r() * s; x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + (r() - 0.5) * 6, gy - 4 - r() * 6); x.stroke(); }
      break;
    }
  }
  const g = x.createLinearGradient(x0, y0, x0 + s, y0 + s); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(0,0,0,.1)'); x.fillStyle = g; x.fillRect(x0, y0, s, s);
  x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 1.5; x.strokeRect(x0 + 0.75, y0 + 0.75, s - 1.5, s - 1.5);
  x.restore();
}
const TEXC = new Map();
export function boardTextures(th, cols, rows, px = 96) {
  const key = th.id + cols + 'x' + rows + '@' + px; if (TEXC.has(key)) return TEXC.get(key);
  const W = cols * px, H = rows * px, c = mkc(W, H), x = c.getContext('2d'), r = rng(hashStr(th.id) + cols * 31 + rows);
  let e = null, ex = null;
  if (th.style === 'neon' || th.style === 'lava' || th.style === 'space') { e = mkc(W, H); ex = e.getContext('2d'); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H); }
  for (let rr = 0; rr < rows; rr++) for (let f = 0; f < cols; f++) paint(x, ex, th, (f + rr) % 2 === 1, f * px, (rows - 1 - rr) * px, px, r);
  const res = { map: canvasTex(c), emissive: e ? canvasTex(e) : null }; res.map.userData.shared = true; if (res.emissive) res.emissive.userData.shared = true; TEXC.set(key, res); return res;
}
export function labelTexture(cols, rows, fw, ppu = 64, color = '#d9b36a') {
  const W = (cols + fw * 2) * ppu, H = (rows + fw * 2) * ppu, c = mkc(W, H), x = c.getContext('2d');
  x.fillStyle = color; x.font = `700 ${ppu * 0.3}px Cinzel, Vazirmatn, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.globalAlpha = 0.9;
  for (let f = 0; f < cols; f++) { const cx = (fw + f + 0.5) * ppu, L = String.fromCharCode(97 + f); x.fillText(L, cx, (fw * 0.5) * ppu); x.fillText(L, cx, H - fw * 0.5 * ppu); }
  for (let r = 0; r < rows; r++) { const cy = (fw + rows - 1 - r + 0.5) * ppu, N = '' + (r + 1); x.fillText(N, fw * 0.5 * ppu, cy); x.fillText(N, W - fw * 0.5 * ppu, cy); }
  return canvasTex(c);
}
export function lavaTexture() {
  const c = mkc(512, 512), x = c.getContext('2d'), r = rng(77); x.fillStyle = '#1a0603'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(255,${80 + r() * 90 | 0},20,${0.5 + r() * 0.5})`; crack(x, r, r() * 512 - 100, r() * 512 - 100, 260, 2 + r() * 5); }
  const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t;
}
export function planetTexture(c1 = '#5b3b9a', c2 = '#e58bd0') {
  const c = mkc(512, 256), x = c.getContext('2d'), r = rng(9);
  for (let y = 0; y < 256; y += 4) { const t = (Math.sin(y * 0.05) + Math.sin(y * 0.13 + 2)) * 0.25 + 0.5; x.fillStyle = t > 0.5 ? c1 : c2; x.globalAlpha = 0.5 + t * 0.5; x.fillRect(0, y, 512, 4); }
  x.globalAlpha = 0.25; for (let i = 0; i < 80; i++) { x.fillStyle = r() < 0.5 ? '#fff' : '#000'; x.beginPath(); x.ellipse(r() * 512, r() * 256, 10 + r() * 40, 2 + r() * 6, 0, 0, 7); x.fill(); }
  return canvasTex(c);
}
export function softDot() {
  const c = mkc(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return canvasTex(c);
}
export { shade };
