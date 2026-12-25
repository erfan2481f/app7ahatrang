import { bus, today, rng, hashStr, clamp } from './util.js';
import { QUEST_POOL, ACHS, getItem } from '../data/catalog.js';
const KEY = 'chessrealms.save.v1';
const DEF = () => ({
  v: 1, coins: 600, gems: 25, xp: 0, level: 1,
  owned: { set: ['classic'], board: ['royal'], fx: ['spark'] },
  eq: { set: 'classic', board: 'royal', fx: 'spark' },
  settings: { lang: 'fa', sfx: 0.8, music: 0.5, vibrate: 1, quality: 'auto', camSens: 1, hints: 1, autoQueen: 0, coords: 1, assist: 1 },
  stats: {}, prog: { mate: 0, quest: {}, tour: {}, queens: {}, rogue: { best: 0, run: null }, td: { best: 0 }, souls: { unlocked: 1, cleared: [], ng: 0, hero: 2, bank: 0, lvl: { vit: 0, end: 0, str: 0 } }, war: { wins: 0 }, survive: { best: 0 }, ai: { lastLevel: 4 } },
  daily: { last: '', streak: 0, qday: '', quests: [] }, ach: {}, seen: {}, hi: {},
});
function merge(d, s) { for (const k in s) { if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) && d[k] && typeof d[k] === 'object') merge(d[k], s[k]); else d[k] = s[k]; } return d; }
function load() { try { const raw = localStorage.getItem(KEY); if (raw) return merge(DEF(), JSON.parse(raw)); } catch (e) { console.warn('save load failed', e); } return DEF(); }
export const S = load();
let timer = 0;
export function save() { clearTimeout(timer); timer = setTimeout(flush, 400); }
export function flush() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full/blocked */ } }
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
export const xpNeed = lv => 120 + lv * 45;
export function addCoins(n) { S.coins = Math.max(0, S.coins + Math.round(n)); save(); bus.emit('wallet'); }
export function addGems(n) { S.gems = Math.max(0, S.gems + Math.round(n)); save(); bus.emit('wallet'); }
export function addXp(n) {
  S.xp += Math.round(n);
  while (S.xp >= xpNeed(S.level)) { S.xp -= xpNeed(S.level); S.level++; const c = 100 + S.level * 20, g = S.level % 5 === 0 ? 10 : 2; S.coins += c; S.gems += g; bus.emit('levelup', { level: S.level, coins: c, gems: g }); }
  save(); bus.emit('wallet');
}
export function reward(r) { if (!r) return; if (r.coins) addCoins(r.coins); if (r.gems) addGems(r.gems); if (r.xp) addXp(r.xp); }
export function ensureDaily() {
  const d = today();
  if (S.daily.qday !== d) {
    const rnd = rng(hashStr(d)), pool = QUEST_POOL.slice(), pickd = [];
    while (pickd.length < 3) pickd.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    S.daily.qday = d; S.daily.quests = pickd.map(q => ({ id: q.id, p: 0, done: false, claimed: false })); save();
  }
}
export const dailyReady = () => S.daily.last !== today();
const DAILY = [{ coins: 100 }, { coins: 150 }, { coins: 200 }, { coins: 300, gems: 3 }, { coins: 400 }, { coins: 500, gems: 5 }, { coins: 800, gems: 15 }];
export const dailyTable = DAILY;
export function claimDaily() {
  if (!dailyReady()) return null;
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yd = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
  S.daily.streak = S.daily.last === yd ? S.daily.streak + 1 : 1; S.daily.last = today();
  const r = DAILY[(S.daily.streak - 1) % 7]; reward(r); save(); return { ...r, day: ((S.daily.streak - 1) % 7) + 1 };
}
export function stat(name, n = 1) {
  S.stats[name] = (S.stats[name] || 0) + n;
  ensureDaily();
  for (const q of S.daily.quests) { const d = QUEST_POOL.find(x => x.id === q.id); if (d && d.stat === name && !q.done) { q.p = Math.min(d.n, q.p + n); if (q.p >= d.n) q.done = true; } }
  for (const a of ACHS) if (!S.ach[a.id] && (S.stats[a.stat] || 0) >= a.n) { S.ach[a.id] = Date.now(); reward(a.r); bus.emit('ach', a); }
  save();
}
export function claimQuest(i) { const q = S.daily.quests[i]; if (!q || !q.done || q.claimed) return null; q.claimed = true; const d = QUEST_POOL.find(x => x.id === q.id); reward({ ...d.r, xp: 40 }); save(); return d.r; }
export const owns = (k, id) => S.owned[k].includes(id);
export function canAfford(price) { return !price || ((price.coins || 0) <= S.coins && (price.gems || 0) <= S.gems); }
export function buy(k, id) {
  if (owns(k, id)) return true; const it = getItem(k, id);
  if (!canAfford(it.price)) return false;
  if (it.price) { S.coins -= it.price.coins || 0; S.gems -= it.price.gems || 0; }
  S.owned[k].push(id); S.eq[k] = id; save(); bus.emit('wallet'); return true;
}
export function equip(k, id) { if (owns(k, id)) { S.eq[k] = id; save(); bus.emit('equip', k, id); } }
export function resetAll() { for (const k of Object.keys(S)) delete S[k]; Object.assign(S, DEF()); flush(); }
export const hi = (k, v) => { if (v > (S.hi[k] || 0)) { S.hi[k] = v; save(); return true; } return false; };
export { clamp };
