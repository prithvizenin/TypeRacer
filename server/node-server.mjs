// Local/dev multiplayer server — same protocol as the Cloudflare Worker.
// Run: node server/node-server.mjs   (PORT env, default 8787)
//
// Scale notes (validated with scripts/load-test.mjs): a single shared
// ticker drives every room (no per-connection timers), progress broadcasts
// are throttled inside room.js, and the "players online" count is broadcast
// at most every 2s instead of on every join/leave (which is O(N^2)).
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { createRoom, ROOM_SIZE } from './room.js';

const PORT = Number(process.env.PORT || 8787);
const httpServer = http.createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, ts: Date.now(), online: sockets.size }));
  }
  res.writeHead(426); res.end('websocket only');
});
const wss = new WebSocketServer({ server: httpServer });
// Bigger listen backlog so thousands of simultaneous client connects queue
// cleanly instead of being refused/ECONNRESET during bursts.
httpServer.listen(PORT, 4096, () => console.log(`multiplayer server on ws://localhost:${PORT}`));

const sockets = new Map(); // playerId -> ws
const rooms = new Map();   // roomId -> room
let onlineCount = 0;
let onlineBroadcastDirty = false;

function broadcastOnline() {
  if (!onlineBroadcastDirty) return;
  onlineBroadcastDirty = false;
  const msg = JSON.stringify({ t: 'online', count: onlineCount });
  for (const ws of sockets.values()) if (ws.readyState === 1) ws.send(msg);
}

function send(pid, msg) {
  const ws = sockets.get(pid);
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(msg)); } catch {}
  }
}

const openRooms = []; // rooms still in lobby phase with space
function joinOrCreate(pid, info) {
  // prefer the room with the most players already waiting (fills fastest)
  let best = null;
  for (const r of openRooms) {
    if (r.phase === 'lobby' && r.size < ROOM_SIZE && (!best || r.size > best.size)) best = r;
  }
  if (best && best.addPlayer(pid, info)) {
    if (best.size >= ROOM_SIZE) { const i = openRooms.indexOf(best); if (i >= 0) openRooms.splice(i, 1); }
    return best;
  }
  const room = createRoom(send);
  rooms.set(room.id, room);
  room.addPlayer(pid, info);
  openRooms.push(room);
  if (room.size >= ROOM_SIZE) openRooms.splice(openRooms.indexOf(room), 1);
  // bot fill if the room doesn't fill quickly — keeps races snappy
  setTimeout(() => {
    if (room.phase === 'lobby' && room.humans >= 1) room.fillBots();
    const i = openRooms.indexOf(room); if (i >= 0) openRooms.splice(i, 1);
  }, 4000);
  return room;
}

// One shared ticker for all rooms (150ms). Replaces a per-connection
// setInterval, which at 3,000 connections means 3,000 timers waking the
// event loop constantly.
setInterval(() => {
  for (const room of rooms.values()) room.tickBotProgress();
  broadcastOnline();
}, 150);

wss.on('connection', (ws) => {
  const pid = `p${Math.random().toString(36).slice(2, 10)}`;
  sockets.set(pid, ws);
  onlineCount++;
  onlineBroadcastDirty = true;
  // welcome the newcomer immediately with the current count (no fan-out)
  send(pid, { t: 'online', count: onlineCount });
  let room = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.t === 'hello') {
      room = joinOrCreate(pid, msg);
      send(pid, { t: 'welcome', playerId: pid, roomId: room.id });
    } else if (room) {
      room.handleMessage(pid, msg);
    }
  });

  ws.on('close', () => {
    sockets.delete(pid);
    onlineCount = Math.max(0, onlineCount - 1);
    onlineBroadcastDirty = true;
    if (room) {
      room.removePlayer(pid);
      if (room.size === 0) rooms.delete(room.id);
      const i = openRooms.indexOf(room); if (i >= 0 && room.size === 0) openRooms.splice(i, 1);
    }
  });
  ws.on('error', () => { try { ws.close(); } catch {} });
});

setInterval(() => { /* reap empty rooms */ for (const [id, r] of rooms) if (r.size === 0) rooms.delete(id); }, 30000);
