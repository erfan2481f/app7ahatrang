// LAN networking. Native (Android): Capacitor "Lan" plugin (TCP + UDP discovery). Browser: BroadcastChannel fallback (for testing with two tabs).
import { Capacitor, registerPlugin } from '@capacitor/core';
const native = Capacitor.isNativePlatform();
const NativeLan = native ? registerPlugin('Lan') : null;
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('chessrealms-lan') : null;
// ---- web fallback implementing the same API ----
const WebLan = (() => {
  const L = { ls: {}, id: Math.random().toString(36).slice(2), role: null, peers: new Map(), nextId: 1, up: null, beaconT: 0, info: '{}', disc: false };
  const fire = (e, d) => (L.ls[e] || []).forEach(f => f(d));
  if (bc) bc.onmessage = ev => {
    const m = ev.data; if (!m || m.from === L.id) return;
    if (m.t === 'beacon' && L.disc) fire('room', { ip: '127.0.0.1', info: m.info });
    else if (m.t === 'join' && L.role === 'host') { const id = L.nextId++; L.peers.set(id, m.from); bc.postMessage({ t: 'ok', to: m.from, from: L.id, id }); fire('peer', { id, ip: 'tab' }); }
    else if (m.t === 'ok' && m.to === L.id) { L.up = m.from; L.okRes && L.okRes(); }
    else if (m.t === 'msg' && m.to === L.id) { if (L.role === 'host') { for (const [id, f] of L.peers) if (f === m.from) fire('msg', { id, data: m.data }); } else fire('msg', { id: 0, data: m.data }); }
    else if (m.t === 'bye' && m.to === L.id) { if (L.role === 'host') { for (const [id, f] of L.peers) if (f === m.from) { L.peers.delete(id); fire('closed', { id }); } } else { L.up = null; fire('closed', { id: 0 }); } }
  };
  return {
    addListener: (e, f) => { (L.ls[e] = L.ls[e] || []).push(f); return Promise.resolve({ remove() {} }); },
    getIps: async () => ({ ips: ['127.0.0.1'] }),
    host: async () => { L.role = 'host'; L.peers.clear(); return { port: 8765 }; },
    join: () => new Promise((res, rej) => { L.role = 'client'; L.okRes = () => res({ ok: true }); bc.postMessage({ t: 'join', from: L.id }); setTimeout(() => rej(new Error('no host found')), 2500); }),
    send: async ({ id, data }) => { if (L.role === 'host') { for (const [pid, f] of L.peers) if (!id || id === pid) bc.postMessage({ t: 'msg', to: f, from: L.id, data }); } else if (L.up) bc.postMessage({ t: 'msg', to: L.up, from: L.id, data }); },
    close: async () => { if (L.role === 'host') for (const f of L.peers.values()) bc.postMessage({ t: 'bye', to: f, from: L.id }); else if (L.up) bc.postMessage({ t: 'bye', to: L.up, from: L.id }); L.peers.clear(); L.up = null; L.role = null; },
    beacon: async ({ info }) => { clearInterval(L.beaconT); L.beaconT = setInterval(() => bc.postMessage({ t: 'beacon', from: L.id, info }), 1000); },
    stopBeacon: async () => clearInterval(L.beaconT), discover: async () => { L.disc = true; }, stopDiscover: async () => { L.disc = false; },
  };
})();
export const Lan = native ? NativeLan : WebLan;
export const isNative = native;
// ---- Link: JSON message layer over a host or client connection ----
let active = null;
function dispatch(ev, kind) {
  const l = active; if (!l) return;
  if (kind === 'peer') { l.peers.set(ev.id, { ip: ev.ip }); l.onpeer && l.onpeer(ev.id, ev.ip); }
  else if (kind === 'msg') { let o = null; try { o = JSON.parse(ev.data); } catch (e) { return; } l.onmsg && l.onmsg(o, ev.id); }
  else if (kind === 'closed') { l.peers.delete(ev.id); l.onclose && l.onclose(ev.id); }
}
Lan.addListener('peer', e => dispatch(e, 'peer')); Lan.addListener('msg', e => dispatch(e, 'msg')); Lan.addListener('closed', e => dispatch(e, 'closed'));
export class Link {
  constructor(role) { this.role = role; this.peers = new Map(); this.onmsg = null; this.onpeer = null; this.onclose = null; this.closed = false; }
  send(obj, id) { if (this.closed) return; Lan.send({ data: JSON.stringify(obj), ...(id ? { id } : {}) }).catch(() => {}); }
  close() { if (this.closed) return; this.closed = true; if (active === this) active = null; Lan.close().catch(() => {}); Lan.stopBeacon().catch(() => {}); }
}
export const Net = {
  ips: async () => { try { return (await Lan.getIps()).ips || []; } catch (e) { return []; } },
  async host(port = 8765) { if (active) active.close(); const l = new Link('host'); active = l; await Lan.host({ port }); return l; },
  async join(ip, port = 8765) { if (active) active.close(); const l = new Link('client'); active = l; try { await Lan.join({ ip, port }); } catch (e) { active = null; throw e; } return l; },
  beacon: (info) => Lan.beacon({ info: JSON.stringify(info) }).catch(() => {}), stopBeacon: () => Lan.stopBeacon().catch(() => {}),
  discover(cb) { Lan.discover().catch(() => {}); Lan.addListener('room', e => { try { cb(e.ip, JSON.parse(e.info)); } catch (x) { /* ignore */ } }); }, stopDiscover: () => Lan.stopDiscover().catch(() => {}),
};
// Adapter used by turn-based games (2 players)
export class DuoNet {
  constructor(link, myColor, myName, theirName) { this.link = link; this.myColor = myColor; this.myName = myName; this.theirName = theirName; this.onMsg = null; this.onClose = null; link.onmsg = o => this.onMsg && this.onMsg(o); link.onclose = () => this.onClose && this.onClose(); }
  send(o) { this.link.send(o); }
  close() { this.link.close(); }
}
