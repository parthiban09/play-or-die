/* Connects the game to this site's room server. It offers the same calls the game already uses. */
(() => {
  'use strict';
  const WHY = { none: 'No open room with that code. Check it with your friend.', started: 'That game has already started.', full: 'That room is full.', taken: 'Could not open a room right now. Try again.' };
  const url = code => (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/' + code;

  function join(code, opts = {}) {
    return new Promise((ok, bad) => {
      const P = new Map(), subs = [], stateSubs = [];
      let ws = null, me = '', host = '', token = '', over = false, ready = false, lostAt = 0, last = 0, patch = null, timer = 0, mine = {};
      const view = ([peer, presence]) => ({ peer, kind: 'viewer', sameTab: peer === me, presence });
      const fire = c => { const ch = { joined: [], updated: [], left: [], ...c }; subs.forEach(f => { try { f(ch); } catch {} }); };
      const state = s => stateSubs.forEach(f => f(s));
      const raw = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
      const flush = () => { timer = 0; if (patch && ws && ws.readyState === 1 && ready) { const p = patch; patch = null; raw({ t: 'p', pr: p }); } };
      const finish = why => {               // the connection will not come back
        if (over) return; over = true; clearInterval(beat); state(why);
        const left = [...P].filter(([id]) => id !== me).map(view); left.forEach(v => P.delete(v.peer)); if (left.length) fire({ left });
      };
      const beat = setInterval(() => {
        if (over) return; raw({ t: 'ping' });
        if (ws && ws.readyState === 1 && Date.now() - last > 45000 && !document.hidden) ws.close();
      }, 15000);

      function open() {
        const w = ws = new WebSocket(url(code)); let fatal = '';
        w.onopen = () => { last = Date.now(); w.send(JSON.stringify(token ? { t: 'hello', token } : { t: 'hello', create: !!opts.create })); };
        w.onmessage = e => {
          if (w !== ws) return; last = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; }
          if (m.t === 'w') {
            me = m.you; host = m.host; token = m.token; lostAt = 0;
            const now = new Map(m.peers.map(q => [q.peer, q.pr || {}])), ch = { joined: [], updated: [], left: [] };
            for (const [id, pr] of [...P]) if (!now.has(id)) { P.delete(id); ch.left.push(view([id, pr])); }
            for (const [id, pr] of now) { if (id === me) { if (!P.has(me)) P.set(me, mine); continue; } ch[P.has(id) ? 'updated' : 'joined'].push(view([id, pr])); P.set(id, pr); }
            if (!ready) { ready = true; ok(api); } else { patch = { ...mine, ...patch }; state('ok'); fire(ch); }
            flush();
          } else if (m.t === 'j') { P.set(m.peer, {}); fire({ joined: [view([m.peer, {}])] }); }
          else if (m.t === 'p' && P.has(m.peer)) { P.set(m.peer, { ...P.get(m.peer), ...m.pr }); fire({ updated: [view([m.peer, P.get(m.peer)])] }); }
          else if (m.t === 'l' && P.has(m.peer)) { const v = view([m.peer, P.get(m.peer)]); P.delete(m.peer); fire({ left: [v] }); }
          else if (m.t === 'e') fatal = String(m.why);
        };
        w.onclose = () => {
          if (w !== ws || over) return;
          if (!ready) { over = true; clearInterval(beat); bad(Object.assign(new Error('join'), { text: WHY[fatal] || 'Could not reach the room. Check your internet and try again.' })); return; }
          if (fatal && fatal !== 'flood') return finish(fatal);
          if (!lostAt) { lostAt = Date.now(); state('lost'); }
          if (Date.now() - lostAt > 40000) return finish('lost-for-good');
          setTimeout(open, 1200);
        };
      }

      const api = {
        get me() { return me; }, get host() { return host; }, code,
        peers: () => [...P].map(view),
        onPeers: f => { subs.push(f); setTimeout(() => f({ joined: [...P].map(view), updated: [], left: [] }), 0); },
        onState: f => stateSubs.push(f),
        presence: async p => { mine = { ...mine, ...p }; P.set(me, mine); patch = { ...patch, ...p }; if (!timer) timer = setTimeout(flush, 40); },
        kick: peer => raw({ t: 'kick', peer }),
        leave: () => { raw({ t: 'bye' }); finish('left'); },
      };
      // closing or reloading the page gives the seat up at once; a lost connection does not
      addEventListener('pagehide', () => { if (!over) raw({ t: 'bye' }); });
      open();
    });
  }
  const lobby = { peers: () => [], onPeers: () => {}, presence: async () => {}, join };
  window.claude = { use: async n => (n === 'room' ? lobby : null) };
})();
