import './data/strings-core.js';
import { S } from './core/save.js';
import { setLang, t, allStrings } from './core/i18n.js';
import { Stage } from './render/stage.js';
import { app, IMPL } from './ui/app.js';
import { music, unlock, suspend, resume } from './core/audio.js';
import { bus } from './core/util.js';
import { MODE } from './data/modes.js';
import { chessImpl } from './modes/chessgame.js';
import { registerAllModes } from './modes/register.js';

setLang(S.settings.lang); window.__i18n = allStrings;
function boot() {
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  const stage = new Stage(document.getElementById('gl'));
  app.init(stage); window.__app = app;
  for (const id of Object.keys(MODE)) { const m = MODE[id]; if (m.variant) IMPL[id] = { start: (a, o) => chessImpl.start(a, { ...o, variant: m.variant, modeId: id }) }; }
  registerAllModes(IMPL);
  const pause = () => { stage.running = false; suspend(); }, unpause = () => { stage.running = true; stage.last = performance.now(); resume(); };
  bus.on('apppause', pause); bus.on('appresume', unpause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else unpause(); });
  app.showShowcase(); app.render(); music('menu');
  setTimeout(() => document.getElementById('loading').classList.add('gone'), 500); setTimeout(() => document.getElementById('loading').remove(), 1300);
}
window.addEventListener('error', e => console.error('ERR', e.message));
try { boot(); } catch (e) { console.error(e); document.getElementById('loading').innerHTML = '<div style="padding:30px;text-align:center">⚠ ' + (e.message || e) + '</div>'; }
