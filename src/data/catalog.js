// Store catalog: piece sets, boards (arenas), capture effects.
export const SETS = [
  { id: 'classic', model: 'staunton', price: 0, w: { c: '#f1e2bf', r: 0.38, m: 0 }, b: { c: '#3a2519', r: 0.42, m: 0 } },
  { id: 'lowpoly', model: 'lowpoly', price: { coins: 700 }, w: { c: '#e9eef8', r: 0.5, m: 0.1 }, b: { c: '#2b3347', r: 0.5, m: 0.1 } },
  { id: 'marble', model: 'staunton', price: { coins: 900 }, w: { c: '#f6f6fb', r: 0.1, m: 0 }, b: { c: '#16161e', r: 0.08, m: 0 } },
  { id: 'neon', model: 'lowpoly', price: { coins: 1800 }, w: { c: '#0e4a5c', e: '#00e5ff', ei: 0.55, r: 0.3, m: 0.35 }, b: { c: '#4a1450', e: '#ff2bd6', ei: 0.55, r: 0.3, m: 0.35 } },
  { id: 'gold', model: 'staunton', price: { coins: 2600 }, w: { c: '#f2c35a', r: 0.2, m: 1 }, b: { c: '#1a1124', r: 0.16, m: 0.85 } },
  { id: 'jade', model: 'staunton', price: { coins: 3200 }, w: { c: '#7ed9a6', r: 0.18, m: 0.1 }, b: { c: '#0f1b16', r: 0.2, m: 0.5 } },
  { id: 'fireice', model: 'staunton', price: { gems: 60 }, w: { c: '#bfeaff', e: '#2a9dff', ei: 0.7, r: 0.15, m: 0.1 }, b: { c: '#2c0d07', e: '#ff4a12', ei: 1.1, r: 0.35, m: 0.1 } },
  { id: 'crystal', model: 'staunton', price: { gems: 90 }, w: { c: '#d8f1ff', r: 0.04, m: 0.1, op: 0.8 }, b: { c: '#4a2a80', e: '#7a3cff', ei: 0.3, r: 0.04, m: 0.1, op: 0.82 } },
];
export const BOARDS = [
  { id: 'royal', price: 0, style: 'wood', l: '#e6cb98', d: '#8a5a34', frame: '#3a2314', sky: ['#2b1b4d', '#0c0718', '#7a4630'], fog: '#0c0718', key: '#ffe0b0', ki: 2.4, fill: '#7a6aff', rim: '#ff9a55', ambient: 'dust', decor: 'hall', bloom: 0.15, exp: 1.05 },
  { id: 'marble', price: { coins: 800 }, style: 'marble', l: '#ecebf0', d: '#55546a', frame: '#2b2a35', sky: ['#35406e', '#10132a', '#a3a7d6'], fog: '#10132a', key: '#fff2e0', ki: 2.6, fill: '#8fa4ff', rim: '#cfd6ff', ambient: 'dust', decor: 'columns', bloom: 0.12, exp: 1.05 },
  { id: 'neon', price: { coins: 1500 }, style: 'neon', l: '#141a36', d: '#0a0d20', frame: '#0b0b18', sky: ['#1b0a3a', '#05030f', '#ff2bd6'], fog: '#07041a', key: '#9ad8ff', ki: 1.4, fill: '#ff2bd6', rim: '#00e5ff', ambient: 'spark', decor: 'grid', bloom: 0.85, exp: 1.0 },
  { id: 'frost', price: { coins: 1600 }, style: 'ice', l: '#e4f6ff', d: '#6aa9d6', frame: '#27455e', sky: ['#4d7fa8', '#0c2036', '#d6f3ff'], fog: '#0d2338', key: '#e8f6ff', ki: 2.6, fill: '#7ab8ff', rim: '#bfefff', ambient: 'snow', decor: 'crystals', bloom: 0.3, exp: 1.1 },
  { id: 'inferno', price: { coins: 2400 }, style: 'lava', l: '#58423a', d: '#1c1210', frame: '#120b09', sky: ['#4a0f08', '#0a0302', '#ff5a1f'], fog: '#1a0704', key: '#ff9a55', ki: 2.0, fill: '#ff3b1f', rim: '#ffb347', ambient: 'ember', decor: 'lava', bloom: 0.55, exp: 1.05 },
  { id: 'space', price: { coins: 3000 }, style: 'space', l: '#3a2a6a', d: '#0c0a1e', frame: '#15112c', sky: ['#120a30', '#020108', '#5a2a9a'], fog: '#04020e', key: '#c8b8ff', ki: 1.8, fill: '#4a7aff', rim: '#ff7ad9', ambient: 'stars', decor: 'planet', bloom: 0.5, exp: 1.0 },
  { id: 'forest', price: { coins: 1900 }, style: 'forest', l: '#9cc27a', d: '#4b3a26', frame: '#2a1d10', sky: ['#1f4a3a', '#06140f', '#9be08a'], fog: '#08170f', key: '#fff1c4', ki: 2.3, fill: '#57d68d', rim: '#c8ff8a', ambient: 'fireflies', decor: 'trees', bloom: 0.25, exp: 1.05 },
];
export const FX = [
  { id: 'spark', price: 0, c1: '#ffd36a', c2: '#ff8a3d', kind: 'burst' },
  { id: 'confetti', price: { coins: 600 }, c1: '#ff5a8a', c2: '#5ad6ff', kind: 'confetti' },
  { id: 'flame', price: { coins: 800 }, c1: '#ff7a2a', c2: '#ffd23d', kind: 'fire' },
  { id: 'bolt', price: { coins: 1200 }, c1: '#a8d8ff', c2: '#ffffff', kind: 'lightning' },
  { id: 'void', price: { coins: 1600 }, c1: '#8a3dff', c2: '#ff2bd6', kind: 'void' },
  { id: 'frostfx', price: { gems: 40 }, c1: '#b8f0ff', c2: '#ffffff', kind: 'ice' },
];
export const CATALOG = { set: SETS, board: BOARDS, fx: FX };
export const getItem = (kind, id) => CATALOG[kind].find(x => x.id === id) || CATALOG[kind][0];

// Souls areas use fixed themes (ids reference BOARDS)
export const QUEST_POOL = [
  { id: 'win_any', stat: 'wins', n: 1, r: { coins: 120 } }, { id: 'play3', stat: 'games', n: 3, r: { coins: 150 } },
  { id: 'capture15', stat: 'captures', n: 15, r: { coins: 130 } }, { id: 'puzzle3', stat: 'puzzles', n: 3, r: { coins: 160 } },
  { id: 'souls_kills', stat: 'souls_kills', n: 15, r: { coins: 180 } }, { id: 'war_kills', stat: 'war_kills', n: 8, r: { coins: 180 } },
  { id: 'td_waves', stat: 'td_waves', n: 6, r: { coins: 150 } }, { id: 'rogue_floors', stat: 'rogue_floors', n: 3, r: { coins: 170 } },
  { id: 'kungfu_win', stat: 'win_kungfu', n: 1, r: { coins: 150 } }, { id: 'variant_win', stat: 'win_variant', n: 1, r: { coins: 160 } },
  { id: 'quest_levels', stat: 'quest_levels', n: 3, r: { coins: 140 } }, { id: 'survive_waves', stat: 'survive_waves', n: 5, r: { coins: 160 } },
];
export const ACHS = [
  { id: 'first_win', stat: 'wins', n: 1, r: { coins: 100 } }, { id: 'wins10', stat: 'wins', n: 10, r: { coins: 300, gems: 5 } },
  { id: 'wins50', stat: 'wins', n: 50, r: { coins: 900, gems: 20 } }, { id: 'games25', stat: 'games', n: 25, r: { coins: 250 } },
  { id: 'caps100', stat: 'captures', n: 100, r: { coins: 300 } }, { id: 'caps500', stat: 'captures', n: 500, r: { coins: 800, gems: 15 } },
  { id: 'mates', stat: 'checkmates', n: 10, r: { coins: 300 } }, { id: 'puz10', stat: 'puzzles', n: 10, r: { coins: 300, gems: 5 } },
  { id: 'puz50', stat: 'puzzles', n: 50, r: { coins: 1000, gems: 25 } }, { id: 'souls_boss', stat: 'souls_bosses', n: 1, r: { coins: 400, gems: 10 } },
  { id: 'souls_all', stat: 'souls_bosses', n: 4, r: { coins: 1500, gems: 40 } }, { id: 'souls_kills100', stat: 'souls_kills', n: 100, r: { coins: 500 } },
  { id: 'war_win', stat: 'war_wins', n: 1, r: { coins: 300, gems: 5 } }, { id: 'war_kills50', stat: 'war_kills', n: 50, r: { coins: 500 } },
  { id: 'td_waves50', stat: 'td_waves', n: 50, r: { coins: 600, gems: 10 } }, { id: 'rogue_boss', stat: 'rogue_bosses', n: 1, r: { coins: 500, gems: 10 } },
  { id: 'kungfu5', stat: 'win_kungfu', n: 5, r: { coins: 400 } }, { id: 'atomic_win', stat: 'win_atomic', n: 1, r: { coins: 250 } },
  { id: 'stars30', stat: 'quest_levels', n: 30, r: { coins: 600, gems: 10 } }, { id: 'survive20', stat: 'survive_waves', n: 20, r: { coins: 600, gems: 10 } },
];
