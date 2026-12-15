import { DurableObject } from 'cloudflare:workers';

/* Play Or Die room server. It only passes messages between the players of one room;
   the host's page runs the rules. Nothing is stored: a room lives in memory while people are in it. */

const CODE = /^[a-z0-9]{6}$/;
const MAX_PEERS = 8;            // seats at the table
const MAX_BYTES = 6000;         // one message
const GRACE = 30_000;           // a dropped player keeps the seat this long
const SILENT = 100_000;         // no ping for this long: treat the connection as lost
const IDLE = 60 * 60_000;       // nobody did anything for this long: close the room
const RATE = 30, BURST = 60;    // messages per second from one player

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/ws\/([^/]+)$/);
    if (!m) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    // only this site's own pages may connect
    let from = null; try { from = new URL(req.headers.get('Origin')).host; } catch {}
    if (from !== url.host) return new Response('Forbidden', { status: 403 });
    if (!CODE.test(m[1])) return new Response('Bad room code', { status: 400 });
    const ip = req.headers.get('CF-Connecting-IP') || 'local';
    if (env.JOINS && !(await env.JOINS.limit({ key: ip })).success) return new Response('Too many tries', { status: 429 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const int = v => (Number.isSafeInteger(v) ? v : 0);

export class Room extends DurableObject {
  peers = new Map();   // id -> { id, token, ws, presence, gone }
  sockets = new Set(); // every open socket, also those that have not said hello
  host = null;
  started = false;
  active = Date.now();
  tick = null;

  async fetch() {
    if (this.sockets.size >= MAX_PEERS * 3) return new Response('Busy', { status: 503 });
    const [client, ws] = Object.values(new WebSocketPair());
    ws.accept();
    const s = { ws, peer: null, tokens: BURST, t: Date.now(), seen: Date.now() };
    this.sockets.add(s);
    this.tick ??= setInterval(() => this.sweep(), 5000);
    setTimeout(() => { if (!s.peer) this.drop(s, 'hello'); }, 8000);
    ws.addEventListener('message', e => { try { this.hear(s, e.data); } catch { this.drop(s, 'bad'); } });
    const end = () => this.closed(s);
    ws.addEventListener('close', end);
    ws.addEventListener('error', end);
    return new Response(null, { status: 101, webSocket: client });
  }

  send(p, msg) { if (p.ws) try { p.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch {} }
  others(id, msg) { const t = JSON.stringify(msg); for (const p of this.peers.values()) if (p.id !== id) this.send(p, t); }
  drop(s, why) { try { s.ws.send(JSON.stringify({ t: 'e', why })); } catch {} try { s.ws.close(4000, why); } catch {} this.closed(s); }

  hear(s, data) {
    if (!this.sockets.has(s)) return;
    const now = Date.now();
    s.tokens = Math.min(BURST, s.tokens + (now - s.t) / 1000 * RATE); s.t = s.seen = now;
    if (--s.tokens < 0) return this.drop(s, 'flood');
    if (typeof data !== 'string' || data.length > MAX_BYTES) return this.drop(s, 'big');
    const m = JSON.parse(data);
    if (!isObj(m)) return this.drop(s, 'bad');
    if (m.t === 'ping') { s.ws.send('{"t":"pong"}'); return; }
    if (!s.peer) return m.t === 'hello' ? this.hello(s, m) : this.drop(s, 'bad');
    const p = s.peer;
    if (m.t === 'bye') return this.leave(p);
    if (m.t === 'kick') { const q = this.peers.get(m.peer); if (p.id === this.host && q && q !== p) { const w = q.ws; q.ws = null; this.leave(q); try { w?.send('{"t":"e","why":"kicked"}'); w?.close(4000, 'kicked'); } catch {} } return; }
    if (m.t === 'p' && isObj(m.pr)) this.presence(p, m.pr);
  }

  hello(s, m) {
    const no = why => this.drop(s, why);
    if (typeof m.token === 'string' && m.token) {           // coming back after a lost connection
      const p = [...this.peers.values()].find(q => q.token === m.token);
      if (!p) return no('gone');
      const old = p.ws; p.ws = s.ws; p.gone = 0; s.peer = p;
      if (old && old !== s.ws) try { old.close(4001, 'replaced'); } catch {}
      return this.welcome(p);
    }
    if (m.create === true) { if (this.peers.size) return no('taken'); this.started = false; }
    else { if (!this.host) return no('none'); if (this.started) return no('started'); if (this.peers.size >= MAX_PEERS) return no('full'); }
    const p = { id: crypto.randomUUID().slice(0, 13), token: crypto.randomUUID(), ws: s.ws, presence: {}, gone: 0 };
    if (m.create === true) this.host = p.id;
    this.peers.set(p.id, p); s.peer = p; this.active = Date.now();
    this.welcome(p);
    this.others(p.id, { t: 'j', peer: p.id });
  }

  welcome(p) {
    this.send(p, { t: 'w', you: p.id, token: p.token, host: this.host, peers: [...this.peers.values()].map(q => ({ peer: q.id, pr: q.presence })) });
  }

  /* each kind of message is rebuilt here, so only known fields travel, and only from the right side */
  presence(p, pr) {
    const isHost = p.id === this.host; this.active = Date.now();
    if (isObj(pr.me)) {
      const me = { nm: String(pr.me.nm ?? '').slice(0, 12), ck: int(pr.me.ck) };
      p.presence = { ...p.presence, me }; this.others(p.id, { t: 'p', peer: p.id, pr: { me } });
    }
    if (isHost && isObj(pr.g) && Array.isArray(pr.g.P) && pr.g.P.length > 1) {
      this.started = true; p.presence = { ...p.presence, g: pr.g }; this.others(p.id, { t: 'p', peer: p.id, pr: { g: pr.g } });
    }
    if (!isHost && isObj(pr.a) && (pr.a.w === 'b' || pr.a.w === 'm')) {
      const a = { n: int(pr.a.n), w: pr.a.w, i: int(pr.a.i), u: int(pr.a.u) };
      p.presence = { ...p.presence, a }; const h = this.peers.get(this.host); if (h) this.send(h, { t: 'p', peer: p.id, pr: { a } });
    }
  }

  closed(s) {
    if (!this.sockets.delete(s)) return;
    const p = s.peer;
    if (p && p.ws === s.ws && this.peers.has(p.id)) { p.ws = null; p.gone = Date.now(); }
    this.rest();
  }

  leave(p) {
    if (!this.peers.delete(p.id)) return;
    const ws = p.ws; p.ws = null;
    this.others(p.id, { t: 'l', peer: p.id });
    if (p.id === this.host) this.end('host');
    if (ws) try { ws.close(1000, 'bye'); } catch {}
    this.rest();
  }

  end(why) {
    this.host = null; this.started = false;
    for (const s of [...this.sockets]) { s.peer = null; this.drop(s, why); }
    this.peers.clear();
  }

  sweep() {
    const now = Date.now();
    for (const s of [...this.sockets]) if (now - s.seen > SILENT) { try { s.ws.close(4002, 'silent'); } catch {} this.closed(s); }
    for (const p of [...this.peers.values()]) if (p.gone && now - p.gone > GRACE) this.leave(p);
    if (this.peers.size && now - this.active > IDLE) this.end('idle');
    this.rest();
  }

  rest() { if (!this.sockets.size && !this.peers.size && this.tick) { clearInterval(this.tick); this.tick = null; } }
}
