// App shell: DOM layers, navigation, modals, toasts, mode lifecycle, menu screens.
import { t, setLang, getLang } from '../core/i18n.js';
import { S, save, flush, xpNeed, addCoins, claimDaily, dailyReady, dailyTable, ensureDaily, claimQuest, buy, equip, owns, canAfford, resetAll } from '../core/save.js';
import { bus, $, $$, esc, fmtN, sleep } from '../core/util.js';
import { sfx, unlock, music, applyVol, vibrate } from '../core/audio.js';
import { MODES, MODE, CATS, FEATURED, TIMES } from '../data/modes.js';
import { SETS, BOARDS, FX, QUEST_POOL, ACHS, getItem } from '../data/catalog.js';
import { BoardView } from '../render/boardview.js';
import { Position } from '../engine/chess.js';
import { GLYPH } from '../render/pieces.js';
import { QUALITY } from '../render/stage.js';
export const VERSION = '1.0.0';
export const IMPL = {};   // mode implementations: { menu?(app), start(app, opts) -> {stop()} }
const SHOWCASE_FEN = 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8';
export const app = {
  stage: null, mode: null, screen: 'home', view: null, backs: [], preview: null, modalEl: null,
  init(stage) {
    this.stage = stage; this.$screen = $('#screen'); this.$hud = $('#hud'); this.$modal = $('#modal'); this.$toasts = $('#toasts'); this.$tabs = $('#tabs');
    document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; unlock(); if (!el.dataset.nosfx) sfx('click'); const fn = ACT[el.dataset.act]; if (fn) fn(el.dataset, el, e); });
    document.addEventListener('input', e => { const el = e.target.closest('[data-set]'); if (el) setSetting(el.dataset.set, el.type === 'range' ? +el.value : el.value, el); });
    document.addEventListener('pointerdown', () => unlock(), { once: false, passive: true });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') this.back(); });
    bus.on('wallet', () => this.refreshWallet()); bus.on('levelup', d => { this.toast('⭐ ' + t('levelup', { n: d.level }) + `  +${d.coins}🪙 +${d.gems}💎`, 'gold'); sfx('levelup'); });
    bus.on('ach', a => { this.toast('🏆 ' + t('ach.unlocked', { n: t('a.' + a.id) }), 'gold'); sfx('levelup'); });
    bus.on('quality', () => this.toast(t('quality.down')));
    try { import('@capacitor/app').then(({ App }) => { App.addListener('backButton', () => this.back()); App.addListener('pause', () => { flush(); bus.emit('apppause'); }); App.addListener('resume', () => bus.emit('appresume')); }).catch(() => {}); } catch (e) { /* web */ }
    setTimeout(() => { stage.autoOk = true; }, 6000);
  },
  // ---------- navigation ----------
  go(name, push = true) { this.screen = name; this.mode ? null : this.render(); },
  render() {
    if (this.mode) return; this.$tabs.hidden = false; const R = SCREENS[this.screen] || SCREENS.home; this.$screen.innerHTML = R(); this.$screen.className = 'screen s-' + this.screen; this.$screen.scrollTop = 0;
    $$('#tabs [data-to]').forEach(b => b.classList.toggle('on', b.dataset.to === this.screen || (this.screen === 'modes' && b.dataset.to === 'modes')));
    this.refreshWallet();
  },
  refreshWallet() { $$('.js-coins').forEach(e => { e.textContent = fmtN(S.coins); }); $$('.js-gems').forEach(e => { e.textContent = fmtN(S.gems); }); const lv = $('.js-lvl'); if (lv) { lv.textContent = S.level; } const x = $('.js-xp'); if (x) x.style.width = Math.floor((S.xp / xpNeed(S.level)) * 100) + '%'; },
  pushBack(fn) { this.backs.push(fn); return () => { const i = this.backs.indexOf(fn); if (i >= 0) this.backs.splice(i, 1); }; },
  back() {
    if (this.modalEl && this.modalEl.dismiss) { this.modalEl.dismiss(); return; }
    if (this.backs.length) { this.backs[this.backs.length - 1](); return; }
    if (this.mode) { this.confirm(t('quit.q')).then(y => { if (y) this.exitMode(); }); return; }
    if (this.screen !== 'home') { this.go('home'); return; }
    this.confirm(t('exit.q')).then(y => { if (y) { import('@capacitor/app').then(({ App }) => App.exitApp()).catch(() => {}); } });
  },
  toast(msg, kind = '') {
    const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg; this.$toasts.append(el);
    setTimeout(() => el.classList.add('out'), 2600); setTimeout(() => el.remove(), 3100);
  },
  modal({ title = '', html = '', buttons = [{ id: 'ok', label: t('ok'), kind: 'primary' }], dismissible = true, cls = '' }) {
    return new Promise(res => {
      const el = document.createElement('div'); el.className = 'mdl ' + cls;
      el.innerHTML = `<div class="mdl-bg"></div><div class="panel">${title ? `<h2>${title}</h2>` : ''}<div class="mbody">${html}</div><div class="btns">${buttons.map(b => `<button class="btn ${b.kind || ''}" data-m="${b.id}">${b.label}</button>`).join('')}</div></div>`;
      const prev = this.modalEl; let done = false;
      const close = v => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => el.remove(), 180); this.modalEl = prev; res(v); };
      el.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { unlock(); sfx('click'); close(b.dataset.m); }));
      if (dismissible) { el.querySelector('.mdl-bg').addEventListener('click', () => close(null)); el.dismiss = () => close(null); }
      el.close = close; this.$modal.append(el); this.modalEl = el;
    });
  },
  async confirm(msg, yes = t('yes'), no = t('no')) { return (await this.modal({ html: `<p class="msg">${msg}</p>`, buttons: [{ id: 'y', label: yes, kind: 'primary' }, { id: 'n', label: no }] })) === 'y'; },
  alert(msg, title = '') { return this.modal({ title, html: `<p class="msg">${msg}</p>` }); },
  async howTo(id) {
    const pages = t('h.' + id).split('\n').map(p => p.split('::')); let i = 0, ic = MODE[id] ? MODE[id].icon : '♞';
    while (true) {
      const [h, b] = pages[i], last = i === pages.length - 1;
      const r = await this.modal({ title: `${ic} ${h}`, html: `<p class="msg how">${b}</p><div class="dots">${pages.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>`, buttons: [...(i > 0 ? [{ id: 'p', label: t('prev') }] : []), { id: last ? 'x' : 'n', label: last ? t('got') : t('next'), kind: 'primary' }], cls: 'how' });
      if (r === 'n') i++; else if (r === 'p') i--; else break;
    }
  },
  async firstTimeHowTo(id) { if (!S.seen['how_' + id] && I18N_HAS('h.' + id)) { S.seen['how_' + id] = 1; save(); await this.howTo(id); } },
  // ---------- showcase (3D backdrop for menus) ----------
  showShowcase() {
    if (this.view) { this.view.dispose(); this.view = null; }
    this.stage.clearWorld(); const p = this.preview || {};
    const v = this.view = new BoardView(this.stage, { orbit: true, interactive: false, setId: p.set || S.eq.set, boardId: p.board || S.eq.board });
    v.setPieces(Position.fromFen(SHOWCASE_FEN).pieces()); v.tgt.pitch = 0.7; v.tgt.dist = v.fitDist * 0.95; v.tgt.ty = 0.3; v.userZoom = true; this.stage.setShift(0.2);
  },
  hideShowcase() { if (this.view) { this.view.dispose(); this.view = null; } this.stage.setShift(0); },
  // ---------- modes ----------
  openMode(id) { const impl = IMPL[id]; if (!impl) return this.toast(t('soon')); if (impl.menu) impl.menu(this); else this.openSetup(id); },
  async openSetup(id) {
    const m = MODE[id], saved = (S.prog.setup && S.prog.setup[id]) || {}; const v = { opp: saved.opp || 'ai', color: saved.color ?? 'r', level: saved.level || S.prog.ai.lastLevel || 4, time: saved.time ?? 0 };
    if (m.noLocal && v.opp === 'local') v.opp = 'ai';
    const seg = (key, opts, labelFn) => `<div class="seg" data-key="${key}">${opts.map(o => `<button class="${String(v[key]) === String(o) ? 'on' : ''}" data-act="seg" data-key="${key}" data-val="${o}" data-nosfx="1">${labelFn(o)}</button>`).join('')}</div>`;
    const fields = m.setup.map(f => {
      if (f === 'opp') return `<label>${t('opp')}</label>${seg('opp', ['ai', 'local', 'lan'].filter(o => !(o === 'lan' && !m.lan) && !(o === 'local' && m.noLocal)), o => t('opp.' + o))}`;
      if (f === 'color') return `<div class="f-color"><label>${t('color')}</label>${seg('color', ['0', 'r', '1'], o => t('color.' + o))}</div>`;
      if (f === 'level') return `<div class="f-level"><label>${t('aiLevel')}: <b class="js-lv">${v.level} · ${t('lv.' + v.level)}</b></label><input type="range" min="1" max="10" value="${v.level}" data-act="lvl" data-nosfx="1" class="range"></div>`;
      if (f === 'time') return `<div class="f-time"><label>${t('time')}</label>${seg('time', TIMES.map(x => x.id), o => t('time.' + o))}</div>`;
    }).join('');
    this.setupVals = v;
    const el = this.modal({ title: `${m.icon} ${t('m.' + id + '.n')}`, html: `<p class="mdesc">${t('m.' + id + '.d')}</p><div class="form">${fields}</div>`, buttons: [{ id: 'go', label: t('start'), kind: 'primary' }, ...(I18N_HAS('h.' + id) ? [{ id: 'how', label: t('howto') }] : [])], cls: 'setup' });
    const syncVis = () => { const lan = v.opp === 'lan', loc = v.opp === 'local'; const q = s => $(s, this.modalEl); q('.f-level') && (q('.f-level').style.display = v.opp === 'ai' ? '' : 'none'); q('.f-color') && (q('.f-color').style.display = loc ? 'none' : ''); };
    this.setupSync = syncVis; syncVis();
    for (;;) {
      const r = await el;
      if (r === 'how') { await this.howTo(id); return this.openSetup(id); }
      if (r !== 'go') return;
      S.prog.setup = S.prog.setup || {}; S.prog.setup[id] = { ...v }; if (v.opp === 'ai') S.prog.ai.lastLevel = v.level; save();
      if (v.opp === 'lan') return this.openLobby(id, { ...v });
      return this.startMode(id, { ...v });
    }
  },
  openLobby(id, v) { const l = IMPL.lobby; if (l) l.menu(this, id, v); else this.toast(t('soon')); },
  async startMode(id, opts = {}) {
    const impl = IMPL[id]; if (!impl) return; unlock(); this.exitMode(true); this.hideShowcase(); this.stage.clearWorld(); this.$tabs.hidden = true; this.$screen.innerHTML = ''; this.$screen.className = 'screen';
    this.mode = { id, opts }; const meta = MODE[id] || {}; music(meta.cat === 'action' ? 'battle' : meta.cat === 'puzzle' ? 'calm' : 'calm');
    try { this.mode.inst = await impl.start(this, opts); } catch (e) { console.error(e); this.toast('⚠ ' + (e.message || e)); this.exitMode(); }
  },
  exitMode(silent = false) {
    if (this.mode && this.mode.inst && this.mode.inst.stop) { try { this.mode.inst.stop(); } catch (e) { console.error(e); } }
    this.mode = null; this.backs.length = 0; this.$hud.innerHTML = ''; this.$hud.className = ''; this.$modal.innerHTML = ''; this.modalEl = null;
    if (silent) return; this.stage.clearWorld(); music('menu'); this.showShowcase(); this.render();
  },
};
const I18N_HAS = k => t(k) !== k;
function setSetting(k, v, el) {
  S.settings[k] = v; save();
  if (k === 'sfx' || k === 'music') { applyVol(); if (k === 'music') music('menu'); }
  if (k === 'quality') { if (v !== 'auto') app.stage.applyQuality(v); }
  if (k === 'camSens') { if (app.view) app.view.sens = v; }
  if (k === 'lang') { setLang(v); app.render(); }
}
const modeCard = m => `<button class="mcard" style="--c1:${m.c[0]};--c2:${m.c[1]}" data-act="mode" data-id="${m.id}"><span class="mc-ic">${m.icon}</span><span class="mc-t"><b>${t('m.' + m.id + '.n')}</b><small>${t('m.' + m.id + '.d')}</small></span><span class="mc-tags"><i>👤 ${m.players}</i>${m.lan ? '<i>📶 ' + t('lan') + '</i>' : ''}</span></button>`;
const topbar = () => `<header class="topbar"><button class="lvl" data-act="go" data-to="quests"><span class="ring"><b class="js-lvl">${S.level}</b></span><span class="xpbar"><i class="js-xp" style="width:${Math.floor((S.xp / xpNeed(S.level)) * 100)}%"></i></span></button><div class="wallet"><span class="pill">🪙 <b class="js-coins">${fmtN(S.coins)}</b></span><span class="pill">💎 <b class="js-gems">${fmtN(S.gems)}</b></span></div><button class="ibtn" data-act="go" data-to="settings" aria-label="settings">⚙️</button></header>`;
const swatch = (k, it) => {
  if (k === 'set') { const pc = d => `<i style="background:radial-gradient(circle at 35% 30%,color-mix(in srgb,${d.e || d.c} 55%,#fff),${d.c} 72%)"></i>`; return `<div class="sw sw-set">${pc(it.w)}${pc(it.b)}</div>`; }
  if (k === 'board') return `<div class="sw sw-board" style="--l:${it.l};--d:${it.d};--f:${it.frame}"></div>`;
  return `<div class="sw sw-fx" style="background:radial-gradient(circle,${it.c2},${it.c1} 55%,transparent 72%)"></div>`;
};
const priceTag = p => !p ? `<span class="free">${t('free')}</span>` : `${p.coins ? `<span>🪙 ${fmtN(p.coins)}</span>` : ''}${p.gems ? `<span>💎 ${p.gems}</span>` : ''}`;
let storeTab = 'set';
export const SCREENS = {
  home() {
    ensureDaily(); const dq = S.daily.quests;
    return `${topbar()}<section class="hero"><h1>${t('app.title')}</h1><p>${t('app.sub')}</p></section>
    <div class="body"><button class="cta" data-act="quick"><span class="cta-ic">♞</span><span class="cta-t"><b>${t('quick')}</b><small>${t('quick.sub')}</small></span></button>
    ${dailyReady() ? `<button class="daily" data-act="daily"><span>🎁</span><b>${t('daily.title')}</b><em>${t('claim')}</em></button>` : ''}
    <h3 class="sec">${t('featured')}</h3><div class="rail">${FEATURED.map(id => modeCard(MODE[id])).join('')}</div>
    <h3 class="sec">${t('quests.daily')}</h3><div class="qmini">${dq.map(q => { const d = QUEST_POOL.find(x => x.id === q.id); return `<div class="q ${q.done ? 'done' : ''}"><span>${t('q.' + q.id)}</span><i><b style="width:${Math.floor((q.p / d.n) * 100)}%"></b></i></div>`; }).join('')}</div></div>`;
  },
  modes() { return `${topbar()}<div class="body"><h2 class="ptitle">${t('modes.title')}</h2>${CATS.map(c => `<h3 class="sec">${t('cat.' + c)}</h3><div class="grid">${MODES.filter(m => m.cat === c).map(modeCard).join('')}</div>`).join('')}</div>`; },
  store() {
    const list = { set: SETS, board: BOARDS, fx: FX }[storeTab];
    return `${topbar()}<div class="body"><h2 class="ptitle">${t('store.title')}</h2><div class="tabs2">${['set', 'board', 'fx'].map(k => `<button class="${storeTab === k ? 'on' : ''}" data-act="stab" data-k="${k}">${t('store.' + k)}</button>`).join('')}</div>
    <div class="items">${list.map(it => { const own = owns(storeTab, it.id), eq = S.eq[storeTab] === it.id; return `<div class="item ${eq ? 'eq' : ''}" data-act="preview" data-k="${storeTab}" data-id="${it.id}">${swatch(storeTab, it)}<b>${t(storeTab + '.' + it.id)}</b><div class="price">${own ? '' : priceTag(it.price)}</div><button class="btn ${eq ? '' : 'primary'}" data-act="${own ? 'equip' : 'buy'}" data-k="${storeTab}" data-id="${it.id}" ${eq ? 'disabled' : ''}>${eq ? t('equipped') : own ? t('equip') : t('buy')}</button></div>`; }).join('')}</div></div>`;
  },
  quests() {
    ensureDaily(); const st = k => S.stats[k] || 0;
    return `${topbar()}<div class="body"><h2 class="ptitle">${t('quests.title')}</h2>
    ${dailyReady() ? `<button class="daily" data-act="daily"><span>🎁</span><b>${t('daily.title')}</b><em>${t('claim')}</em></button>` : `<div class="streak">${[1, 2, 3, 4, 5, 6, 7].map(d => `<i class="${d <= ((S.daily.streak - 1) % 7) + 1 ? 'on' : ''}">${d}</i>`).join('')}</div>`}
    <h3 class="sec">${t('quests.daily')}</h3><div class="qlist">${S.daily.quests.map((q, i) => { const d = QUEST_POOL.find(x => x.id === q.id); return `<div class="qrow ${q.done ? 'done' : ''}"><div><b>${t('q.' + q.id)}</b><i class="bar"><u style="width:${Math.floor((q.p / d.n) * 100)}%"></u></i><small>${q.p}/${d.n}</small></div><button class="btn ${q.done && !q.claimed ? 'primary' : ''}" data-act="qclaim" data-i="${i}" ${q.done && !q.claimed ? '' : 'disabled'}>${q.claimed ? '✓' : '🪙 ' + d.r.coins}</button></div>`; }).join('')}</div>
    <h3 class="sec">${t('stats')}</h3><div class="stats">${['wins', 'games', 'captures', 'puzzles', 'souls_kills', 'war_kills'].map(k => `<div><b>${fmtN(st(k))}</b><small>${t('st.' + k)}</small></div>`).join('')}</div>
    <h3 class="sec">${t('quests.ach')}</h3><div class="achs">${ACHS.map(a => `<div class="ach ${S.ach[a.id] ? 'on' : ''}"><span>${S.ach[a.id] ? '🏆' : '🔒'}</span><b>${t('a.' + a.id)}</b><small>🪙 ${a.r.coins}${a.r.gems ? ' 💎 ' + a.r.gems : ''}</small></div>`).join('')}</div></div>`;
  },
  settings() {
    const s = S.settings, tog = (k, lab) => `<label class="row"><span>${lab}</span><input type="checkbox" class="switch" ${s[k] ? 'checked' : ''} data-act="tog" data-k="${k}" data-nosfx="1"></label>`;
    const rng = (k, lab, min, max, step) => `<label class="row col"><span>${lab}</span><input type="range" class="range" min="${min}" max="${max}" step="${step}" value="${s[k]}" data-set="${k}"></label>`;
    return `${topbar()}<div class="body"><h2 class="ptitle">${t('set.title')}</h2><div class="sset">
    <div class="row"><span>${t('set.lang')}</span><div class="seg">${['fa', 'en'].map(l => `<button class="${getLang() === l ? 'on' : ''}" data-act="lang" data-l="${l}">${t('lang.' + l)}</button>`).join('')}</div></div>
    ${rng('sfx', t('set.sfx'), 0, 1, 0.05)}${rng('music', t('set.music'), 0, 1, 0.05)}${tog('vibrate', t('set.vib'))}
    <div class="row"><span>${t('set.quality')}</span><div class="seg">${['auto', 'low', 'med', 'high'].map(q => `<button class="${s.quality === q ? 'on' : ''}" data-act="qual" data-q="${q}">${t('set.q.' + q)}</button>`).join('')}</div></div>
    ${rng('camSens', t('set.cam'), 0.4, 2, 0.1)}${tog('assist', t('set.assist'))}${tog('autoQueen', t('set.autoq'))}${tog('coords', t('set.coords'))}
    <button class="btn danger wide" data-act="reset">${t('set.reset')}</button><p class="about">${t('set.about', { v: VERSION })}</p></div></div>`;
  },
};
export const ACT = {
  go: d => app.go(d.to), mode: d => app.openMode(d.id),
  quick() { app.startMode('classic', { opp: 'ai', color: 'r', level: S.prog.ai.lastLevel || 4, time: 0, variant: 'standard' }); },
  seg(d, el) { const v = app.setupVals; v[d.key] = d.key === 'level' || d.key === 'time' ? +d.val : d.val; el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); app.setupSync && app.setupSync(); },
  lvl(d, el) { /* click on range handled by input */ },
  async daily() { const r = claimDaily(); if (!r) return; sfx('coin'); vibrate(30); await app.alert(`${t('daily.got', { r: `🪙 ${r.coins}${r.gems ? ' 💎 ' + r.gems : ''}` })}<br><small>${t('daily.day', { n: r.day })} — ${t('daily.come')}</small>`, '🎁 ' + t('daily.title')); app.render(); },
  qclaim(d) { const r = claimQuest(+d.i); if (r) { sfx('coin'); app.render(); } },
  stab(d) { storeTab = d.k; app.render(); },
  buy(d, el, e) { e.stopPropagation(); const it = getItem(d.k, d.id); if (!canAfford(it.price)) { sfx('error'); return app.toast(t('notEnough'), 'bad'); } buy(d.k, d.id); sfx('buy'); app.toast('✓ ' + t('bought'), 'gold'); applyPreview(d.k, d.id); app.render(); },
  equip(d, el, e) { e.stopPropagation(); equip(d.k, d.id); applyPreview(d.k, d.id); app.render(); },
  preview(d) { applyPreview(d.k, d.id); },
  lang(d) { setSetting('lang', d.l); }, qual(d) { setSetting('quality', d.q); app.render(); }, tog() {},
  async reset() { if (await app.confirm(t('set.reset.q'))) { resetAll(); setLang(S.settings.lang); app.showShowcase(); app.go('home'); } },
};
function applyPreview(k, id) {
  if (k === 'fx') { const v = app.view; if (v) app.stage.captureFx(0, 0.4, 0, id); return; }
  app.preview = { ...(app.preview || {}), [k]: id }; if (!app.mode) app.showShowcase();
}
document.addEventListener('input', e => { const el = e.target.closest('[data-act="lvl"]'); if (el && app.setupVals) { app.setupVals.level = +el.value; const j = $('.js-lv', app.modalEl); if (j) j.textContent = `${el.value} · ${t('lv.' + el.value)}`; } });
document.addEventListener('change', e => { const el = e.target.closest('[data-act="tog"]'); if (el) setSetting(el.dataset.k, el.checked ? 1 : 0); });
export function setPreviewReset() { app.preview = null; }
