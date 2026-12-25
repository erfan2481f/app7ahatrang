// LAN lobby for 2-player turn-based modes (classic, variants, kung-fu).
import { t, addStrings } from '../core/i18n.js';
import { S } from '../core/save.js';
import { Net, DuoNet, isNative } from './net.js';
import { randi, esc, sleep } from '../core/util.js';
import { MODE } from '../data/modes.js';
import { fen960 } from '../engine/chess.js';
addStrings({
  'lan.title': 'بازی با دو گوشی', 'lan.hint': 'هر دو گوشی باید به یک وای‌فای وصل باشن (یا یکی هات‌اسپات روشن کنه و اون یکی بهش وصل بشه).', 'lan.host': 'ساخت بازی (میزبان)', 'lan.join': 'پیوستن به بازی', 'lan.yourip': 'آدرس این گوشی', 'lan.tell': 'به دوستت بگو «پیوستن به بازی» رو بزنه و این آدرس رو وارد کنه.', 'lan.wait': 'در انتظار دوست…',
  'lan.ip': 'آدرس میزبان', 'lan.found': 'بازی‌های پیدا شده', 'lan.none': 'هنوز بازی‌ای پیدا نشد…', 'lan.connect': 'اتصال', 'lan.connecting': 'در حال اتصال…', 'lan.fail': 'اتصال برقرار نشد. آدرس و وای‌فای رو چک کن.', 'lan.name': 'نام تو', 'lan.player': 'بازیکن', 'lan.waitStart': 'منتظر شروع بازی توسط میزبان…', 'lan.joined': '{n} وصل شد!', 'lan.webnote': 'نسخه‌ی مرورگر: برای تست با دو تب باز کن.',
}, {
  'lan.title': 'Two-phone game', 'lan.hint': 'Both phones must be on the same Wi-Fi (or one phone turns on its hotspot and the other joins it).', 'lan.host': 'Host a game', 'lan.join': 'Join a game', 'lan.yourip': 'This phone address', 'lan.tell': 'Tell your friend to tap "Join a game" and type this address.', 'lan.wait': 'Waiting for a friend…',
  'lan.ip': 'Host address', 'lan.found': 'Games found', 'lan.none': 'No games found yet…', 'lan.connect': 'Connect', 'lan.connecting': 'Connecting…', 'lan.fail': 'Could not connect. Check the address and Wi-Fi.', 'lan.name': 'Your name', 'lan.player': 'Player', 'lan.waitStart': 'Waiting for the host to start…', 'lan.joined': '{n} connected!', 'lan.webnote': 'Browser build: open two tabs to test.',
});
const myName = () => S.name || (S.settings.lang === 'fa' ? 'بازیکن ' : 'Player ') + (100 + randi(900));
export const lobbyImpl = {
  async menu(app, modeId, v) {
    for (;;) {
      const r = await app.modal({ title: '📶 ' + t('lan.title'), html: `<p class="mdesc">${t('lan.hint')}</p>${isNative ? '' : `<p class="mdesc">${t('lan.webnote')}</p>`}`, buttons: [{ id: 'host', label: t('lan.host'), kind: 'primary' }, { id: 'join', label: t('lan.join') }, { id: 'x', label: t('back') }] });
      if (r === 'host') { if (await this.host(app, modeId, v)) return; } else if (r === 'join') { if (await this.join(app, modeId, v)) return; } else return;
    }
  },
  async host(app, modeId, v) {
    let link; try { link = await Net.host(); } catch (e) { app.toast('⚠ ' + (e.message || e), 'bad'); return false; }
    const ips = await Net.ips(), name = myName(), m = MODE[modeId];
    Net.beacon({ mode: modeId, name, v: m.variant || '' });
    const p = app.modal({ title: '📶 ' + t('lan.host'), html: `<p class="mdesc">${t('lan.yourip')}</p><div class="ipbox">${ips.map(i => `<b>${esc(i)}</b>`).join('') || '<b>—</b>'}</div><p class="mdesc">${t('lan.tell')}</p><p class="msg wait">${t('lan.wait')}</p>`, buttons: [{ id: 'x', label: t('cancel') }], dismissible: false }); const el = app.modalEl;
    let guest = null;
    link.onmsg = (o, id) => { if (o.k === 'hello' && !guest) { guest = { id, name: o.name || t('guest') }; el.close('go'); } };
    link.onclose = () => { if (!guest) return; };
    const r = await p; Net.stopBeacon();
    if (r !== 'go') { link.close(); return false; }
    const hostColor = (v.color === undefined || v.color === 'r') ? randi(2) : +v.color, opts = { variant: m.variant || 'standard', time: v.time, level: 4, fen: (m.variant === 'chess960') ? fen960() : undefined, hostName: name, guestName: guest.name };
    link.send({ k: 'start', mode: modeId, opts, guestColor: hostColor ^ 1 });
    const net = new DuoNet(link, hostColor, name, guest.name); app.startMode(modeId, { ...v, opp: 'lan', net, variant: opts.variant, fen: opts.fen, time: v.time }); return true;
  },
  async join(app, modeId, v) {
    const name = myName(); let ip = (S.prog.lastIp || ''), found = new Map();
    const p = app.modal({ title: '📶 ' + t('lan.join'), html: `<label class="flab">${t('lan.ip')}</label><input id="ipin" class="ipin" inputmode="decimal" dir="ltr" placeholder="192.168.1.5" value="${esc(ip)}"><label class="flab">${t('lan.found')}</label><div id="rooms" class="rooms"><small>${t('lan.none')}</small></div><p class="msg" id="lstat"></p>`, buttons: [{ id: 'go', label: t('lan.connect'), kind: 'primary' }, { id: 'x', label: t('cancel') }], dismissible: false }); const el = app.modalEl;
    const rooms = el.querySelector('#rooms'), inp = el.querySelector('#ipin'), stat = el.querySelector('#lstat');
    Net.discover((rip, info) => { if (found.has(rip)) return; found.set(rip, info); rooms.innerHTML = [...found].map(([a, i]) => `<button class="room" data-ip="${esc(a)}">${esc(MODE[i.mode] ? MODE[i.mode].icon : '♞')} ${esc(i.name || a)} <small>${esc(a)}</small></button>`).join(''); rooms.querySelectorAll('.room').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.ip; })); });
    let link = null, startMsg = null;
    for (;;) {
      const r = await p.then(x => x); if (r !== 'go') { Net.stopDiscover(); return false; }
      break;
    }
    Net.stopDiscover(); ip = inp.value.trim(); S.prog.lastIp = ip;
    app.toast(t('lan.connecting'));
    try { link = await Net.join(ip); } catch (e) { app.toast(t('lan.fail'), 'bad'); return false; }
    const w = app.modal({ title: '📶 ' + t('lan.join'), html: `<p class="msg wait">${t('lan.waitStart')}</p>`, buttons: [{ id: 'x', label: t('cancel') }], dismissible: false }); const wel = app.modalEl;
    link.onmsg = o => { if (o.k === 'start') { startMsg = o; wel.close('go'); } };
    link.onclose = () => wel.close('x'); link.send({ k: 'hello', name });
    const r2 = await w; if (r2 !== 'go' || !startMsg) { link.close(); return false; }
    const o = startMsg.opts, net = new DuoNet(link, startMsg.guestColor, name, o.hostName);
    app.startMode(startMsg.mode, { opp: 'lan', net, variant: o.variant, fen: o.fen, time: o.time, level: 4, color: String(startMsg.guestColor) }); return true;
  },
};
