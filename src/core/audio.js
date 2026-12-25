// Procedural audio (WebAudio): no audio files needed.
import { S } from './save.js';
let ac = null, master, sfxG, musG, noiseBuf, mood = 'off', musTimer = 0, nextT = 0, stepN = 0;
export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    ac = new AC(); const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    master = ac.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(ac.destination);
    sfxG = ac.createGain(); musG = ac.createGain(); sfxG.connect(master); musG.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVol(); if (mood !== 'off') music(mood);
  } catch (e) { ac = null; }
}
export function applyVol() { if (!ac) return; sfxG.gain.value = S.settings.sfx; musG.gain.value = S.settings.music * 0.45; }
export function vibrate(ms) { if (S.settings.vibrate && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* ignore */ } } }
function tone(f, d, type = 'sine', v = 0.25, o = {}) {
  if (!ac) return; const t0 = o.t ?? (ac.currentTime + (o.at || 0));
  const osc = ac.createOscillator(), g = ac.createGain(); osc.type = type; osc.frequency.setValueAtTime(f, t0);
  if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f * o.slide), t0 + d);
  if (o.det) osc.detune.value = o.det;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + (o.atk || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  osc.connect(g); g.connect(o.dest || sfxG); osc.start(t0); osc.stop(t0 + d + 0.05);
}
function noise(d, v = 0.3, o = {}) {
  if (!ac) return; const t0 = o.t ?? (ac.currentTime + (o.at || 0));
  const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ac.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f || 2000, t0); f.Q.value = o.q || 1;
  if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + d);
  const g = ac.createGain(); g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  src.connect(f); f.connect(g); g.connect(o.dest || sfxG); src.start(t0, Math.random() * 0.5); src.stop(t0 + d + 0.05);
}
const arp = (notes, step = 0.09, type = 'triangle', v = 0.2) => notes.forEach((f, i) => tone(f, 0.28, type, v, { at: i * step }));
const SFX = {
  click: () => tone(700, 0.05, 'triangle', 0.14),
  move: () => { noise(0.05, 0.35, { f: 1500, type: 'bandpass', q: 3 }); tone(170, 0.1, 'sine', 0.35, { slide: 0.6 }); },
  capture: () => { noise(0.2, 0.55, { f: 2800, to: 300 }); tone(120, 0.22, 'square', 0.16, { slide: 0.5 }); tone(70, 0.3, 'sine', 0.4, { slide: 0.5 }); },
  check: () => { tone(880, 0.3, 'sine', 0.2); tone(1320, 0.4, 'sine', 0.14, { at: 0.08 }); },
  castle: () => { SFX.move(); setTimeout(SFX.move, 130); },
  promote: () => arp([523, 659, 784, 1046, 1318], 0.07),
  win: () => arp([392, 523, 659, 784, 1046, 1318], 0.11, 'triangle', 0.24),
  lose: () => arp([392, 330, 262, 196], 0.18, 'sawtooth', 0.12),
  draw: () => arp([440, 440, 392], 0.2, 'sine', 0.2),
  coin: () => { tone(1250, 0.07, 'square', 0.08); tone(1850, 0.2, 'square', 0.08, { at: 0.07 }); },
  levelup: () => arp([523, 659, 784, 1046, 784, 1046, 1568], 0.08, 'triangle', 0.22),
  error: () => tone(150, 0.18, 'sawtooth', 0.18, { slide: 0.7 }),
  buy: () => { SFX.coin(); setTimeout(SFX.coin, 120); },
  swing: () => noise(0.2, 0.22, { type: 'bandpass', f: 500, to: 2600, q: 2 }),
  hit: () => { noise(0.14, 0.5, { f: 2000, to: 200 }); tone(95, 0.16, 'sine', 0.45, { slide: 0.5 }); },
  heavy: () => { noise(0.3, 0.65, { f: 1200, to: 80 }); tone(60, 0.4, 'sine', 0.6, { slide: 0.5 }); },
  hurt: () => { tone(240, 0.22, 'sawtooth', 0.16, { slide: 0.5 }); noise(0.15, 0.3, { f: 1200, to: 300 }); },
  dodge: () => noise(0.22, 0.2, { type: 'highpass', f: 700, to: 3000 }),
  explosion: () => { noise(0.9, 0.85, { f: 1600, to: 50 }); tone(55, 0.7, 'sine', 0.7, { slide: 0.4 }); },
  magic: () => { tone(480, 0.45, 'sine', 0.15, { slide: 3 }); tone(720, 0.45, 'triangle', 0.1, { slide: 2.3 }); },
  beam: () => { tone(220, 0.6, 'sawtooth', 0.12, { slide: 3 }); noise(0.5, 0.2, { type: 'bandpass', f: 1500, q: 4 }); },
  leap: () => { tone(220, 0.3, 'sine', 0.3, { slide: 2.2 }); noise(0.25, 0.2, { type: 'highpass', f: 500 }); },
  death: () => { tone(300, 0.9, 'sawtooth', 0.18, { slide: 0.2 }); noise(0.7, 0.35, { f: 900, to: 90 }); },
  bell: () => { tone(523, 1.4, 'sine', 0.25); tone(1046, 1, 'sine', 0.12); tone(1568, 0.8, 'sine', 0.06); },
  boss: () => { tone(55, 1.6, 'sawtooth', 0.3, { slide: 0.7 }); noise(1.2, 0.3, { f: 300, to: 60 }); },
  tick: () => tone(1000, 0.03, 'square', 0.06),
  heal: () => arp([659, 880, 1318], 0.06, 'sine', 0.2),
  place: () => { tone(260, 0.12, 'triangle', 0.3, { slide: 0.7 }); noise(0.06, 0.25, { f: 900 }); },
  shoot: () => { tone(900, 0.1, 'square', 0.07, { slide: 0.4 }); },
};
export function sfx(name) { if (!ac || !S.settings.sfx) return; try { SFX[name] && SFX[name](); } catch (e) { /* ignore */ } }
const MOODS = {
  menu: { bpm: 70, root: 50, sc: [0, 3, 5, 7, 10, 12], ch: [[0, 7, 15], [-2, 5, 14], [-4, 3, 12], [-5, 2, 10]], arp: 0.5, drums: 0, bass: 0 },
  calm: { bpm: 58, root: 55, sc: [0, 2, 4, 7, 9, 12], ch: [[0, 7, 16], [-3, 4, 12], [-5, 2, 11], [-7, 0, 9]], arp: 0.6, drums: 0, bass: 0 },
  battle: { bpm: 112, root: 45, sc: [0, 3, 5, 7, 10], ch: [[0, 7, 15], [-4, 3, 12], [-2, 5, 14], [-7, 0, 8]], arp: 0.35, drums: 1, bass: 1 },
  boss: { bpm: 128, root: 41, sc: [0, 1, 5, 7, 8, 12], ch: [[0, 7, 13], [-1, 6, 12], [-4, 3, 8], [-5, 2, 7]], arp: 0.3, drums: 2, bass: 1 },
};
const mf = n => 440 * Math.pow(2, (n - 69) / 12);
function sched(M, st, t) {
  const bar = Math.floor(st / 16) % 4, beat = st % 16, ch = M.ch[bar], dur = 60 / M.bpm / 2;
  if (beat === 0) for (const n of ch) { tone(mf(M.root + 12 + n), dur * 15, 'triangle', 0.1, { t, atk: 0.6, dest: musG }); tone(mf(M.root + 12 + n), dur * 15, 'sine', 0.06, { t, atk: 0.8, det: 8, dest: musG }); }
  if (M.bass && beat % 4 === 0) tone(mf(M.root + ch[0] - 12), dur * 3.5, 'sawtooth', 0.09, { t, atk: 0.02, dest: musG });
  if (Math.random() < M.arp) { const n = M.sc[(Math.random() * M.sc.length) | 0]; tone(mf(M.root + 24 + n), dur * 2.5, 'triangle', 0.09, { t, atk: 0.01, dest: musG }); }
  if (M.drums) {
    if (beat % 4 === 0) { tone(110, 0.18, 'sine', 0.5, { t, slide: 0.3, dest: musG }); }
    if (beat % 8 === 4) noise(0.14, 0.3, { t, f: 2500, type: 'bandpass', q: 1, dest: musG });
    if (M.drums > 1 && beat % 2 === 1) noise(0.04, 0.12, { t, f: 7000, type: 'highpass', dest: musG });
  }
}
export function music(m) {
  mood = m; clearInterval(musTimer); musTimer = 0;
  if (!ac || m === 'off' || !MOODS[m] || !S.settings.music) return;
  const M = MOODS[m]; nextT = ac.currentTime + 0.1; stepN = 0;
  musTimer = setInterval(() => { if (!ac || ac.state !== 'running') return; const dur = 60 / M.bpm / 2; while (nextT < ac.currentTime + 0.4) { sched(M, stepN, nextT); nextT += dur; stepN++; } }, 120);
}
export const currentMood = () => mood;
export function suspend() { if (ac && ac.state === 'running') ac.suspend(); }
export function resume() { if (ac && ac.state === 'suspended') ac.resume(); }
