// Mode registry: id, category, icon, accent colors, setup fields.
export const CATS = ['classic', 'variants', 'puzzle', 'strategy', 'action'];
const std = ['opp', 'color', 'level', 'time'];
export const MODES = [
  { id: 'classic', cat: 'classic', icon: '👑', c: ['#c9a24e', '#6b4a1a'], players: '1-2', lan: true, variant: 'standard', setup: std },
  { id: 'chess960', cat: 'variants', icon: '🎲', c: ['#5fd0c9', '#1d5a63'], players: '1-2', lan: true, variant: 'chess960', setup: std },
  { id: 'koth', cat: 'variants', icon: '⛰️', c: ['#7bd36a', '#2a5a2a'], players: '1-2', lan: true, variant: 'koth', setup: std },
  { id: 'check3', cat: 'variants', icon: '🎯', c: ['#ff8a5a', '#7a2a12'], players: '1-2', lan: true, variant: 'check3', setup: std },
  { id: 'atomic', cat: 'variants', icon: '💥', c: ['#ffb347', '#a02a0a'], players: '1-2', lan: true, variant: 'atomic', setup: std },
  { id: 'fog', cat: 'variants', icon: '🌫️', c: ['#9fb4d0', '#34465e'], players: '1', lan: true, variant: 'fog', setup: ['opp', 'color', 'level', 'time'], noLocal: true },
  { id: 'pawnwars', cat: 'variants', icon: '🏁', c: ['#e8d48a', '#6a5a1a'], players: '1-2', lan: true, variant: 'pawnwars', setup: std },
  { id: 'ghost', cat: 'variants', icon: '👻', c: ['#b8a8ff', '#3a2a7a'], players: '1-2', lan: false, variant: 'ghost', setup: std },
  { id: 'chaos', cat: 'variants', icon: '🤪', c: ['#ff5ad6', '#6a1a5a'], players: '1-2', lan: false, variant: 'chaos', setup: std },
  { id: 'kungfu', cat: 'variants', icon: '⚡', c: ['#ffe14a', '#8a5a0a'], players: '1-2', lan: true, setup: ['opp', 'level'] },
  { id: 'mate', cat: 'puzzle', icon: '🧩', c: ['#6aa8ff', '#1a3a7a'], players: '1', setup: [] },
  { id: 'quest', cat: 'puzzle', icon: '💎', c: ['#5af0c0', '#0a5a4a'], players: '1', setup: [] },
  { id: 'rogue', cat: 'strategy', icon: '🗡️', c: ['#ff6a6a', '#6a1a1a'], players: '1', setup: [] },
  { id: 'td', cat: 'strategy', icon: '🏰', c: ['#c0a0ff', '#3a1a6a'], players: '1', setup: [] },
  { id: 'souls', cat: 'action', icon: '💀', c: ['#e0553a', '#3a0a0a'], players: '1', setup: [] },
  { id: 'war', cat: 'action', icon: '⚔️', c: ['#ffd36a', '#7a3a0a'], players: '1-8+', lan: true, setup: [] },
  { id: 'survive', cat: 'action', icon: '🔥', c: ['#ff9a3a', '#5a1a0a'], players: '1-4', lan: true, setup: [] },
];
export const MODE = Object.fromEntries(MODES.map(m => [m.id, m]));
export const FEATURED = ['souls', 'war', 'kungfu', 'atomic', 'chaos', 'rogue'];
export const TIMES = [{ id: 0, b: 0, i: 0 }, { id: 1, b: 180, i: 2 }, { id: 2, b: 300, i: 3 }, { id: 3, b: 600, i: 0 }, { id: 4, b: 900, i: 10 }];
