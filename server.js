// Pedal Rush online server: serves the game and relays race rooms over WebSockets.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
// The game can sit in a "public" folder or right next to this file.
const PUBLIC = fs.existsSync(path.join(__dirname, 'public', 'index.html')) ? path.join(__dirname, 'public') : __dirname;
const HIDDEN = new Set(['server.js', 'package.json', 'package-lock.json']);
const MAX_ROOM = 16;
const ROOM_RE = /^[a-z0-9][a-z0-9_.-]{0,47}$/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
  let file = decodeURIComponent(url === '/' ? '/index.html' : url);
  const full = path.resolve(PUBLIC, '.' + file);
  if (!full.startsWith(PUBLIC + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  if (HIDDEN.has(path.basename(full)) || full.includes(path.sep + 'node_modules' + path.sep)) { res.writeHead(404); res.end('Not found'); return; }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });
const rooms = new Map(); // room name -> Map(id -> client)

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast(room, msg, exceptId) {
  const r = rooms.get(room); if (!r) return;
  const data = JSON.stringify(msg);
  for (const [id, c] of r) if (id !== exceptId && c.ws.readyState === 1) c.ws.send(data);
}

wss.on('connection', (ws) => {
  const id = crypto.randomBytes(6).toString('hex');
  let room = null, presence = {}, tokens = 80, last = Date.now();
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw) => {
    // simple rate limit: about 60 messages a second, bursts up to 80
    const now = Date.now(); tokens = Math.min(80, tokens + (now - last) * 0.06); last = now;
    if (tokens < 1) return; tokens -= 1;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;

    if (m.t === 'join' && !room) {
      const name = String(m.room || '');
      if (!ROOM_RE.test(name)) { send(ws, { t: 'error', code: 'bad_room' }); return; }
      let r = rooms.get(name);
      if (!r) { r = new Map(); rooms.set(name, r); }
      if (r.size >= MAX_ROOM) { send(ws, { t: 'error', code: 'room_full' }); return; }
      room = name;
      r.set(id, { ws, get presence() { return presence; } });
      send(ws, { t: 'welcome', id, peers: [...r].filter(([pid]) => pid !== id).map(([pid, c]) => ({ id: pid, presence: c.presence })) });
      broadcast(room, { t: 'p', id, patch: {} }, id);
      return;
    }

    if (m.t === 'p' && room && m.patch && typeof m.patch === 'object' && !Array.isArray(m.patch)) {
      const next = Object.assign({}, presence);
      for (const k of Object.keys(m.patch)) {
        if (!/^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(k)) continue;
        if (m.patch[k] === null) delete next[k]; else next[k] = m.patch[k];
      }
      if (JSON.stringify(next).length > 4096) return;
      presence = next;
      broadcast(room, { t: 'p', id, patch: m.patch }, id);
    }
  });

  ws.on('close', () => {
    if (!room) return;
    const r = rooms.get(room);
    if (r) { r.delete(id); if (r.size === 0) rooms.delete(room); }
    broadcast(room, { t: 'leave', id });
  });
});

// drop dead connections and keep the rest alive behind Render's proxy
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; try { ws.ping(); } catch {}
  }
}, 25000);

server.listen(PORT, () => console.log(`Pedal Rush running on port ${PORT}, game file: ${fs.existsSync(path.join(PUBLIC, 'index.html')) ? path.join(PUBLIC, 'index.html') : 'MISSING index.html'}`));
