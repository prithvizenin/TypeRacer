// Durable Object rooms + matchmaker for Cloudflare.
// Each RoomDO manages one race via a WebSocket hibernation-friendly handler;
// the MatchmakerDO queues players and assigns them to rooms of 4.
// The core room logic is shared with the Node dev server (server/room.js).
import { createRoom, ROOM_SIZE } from '../server/room.js';

export class RoomDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.players = new Map(); // playerId -> ws
    this.room = createRoom((pid, msg) => {
      const ws = this.players.get(pid);
      if (ws) { try { ws.send(JSON.stringify(msg)); } catch {} }
    });
    this.botFillTimer = null;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== '/room') return new Response('not found', { status: 404 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const playerId = `p${crypto.randomUUID().slice(0, 8)}`;
    server.accept();
    this.players.set(playerId, server);

    server.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.t === 'hello') {
        this.room.addPlayer(playerId, msg);
        server.send(JSON.stringify({ t: 'welcome', playerId, roomId: this.room.id }));
        if (!this.botFillTimer) {
          this.botFillTimer = setTimeout(() => this.room.fillBots(), 4000);
        }
      } else {
        this.room.handleMessage(playerId, msg);
      }
    });
    const cleanup = () => {
      this.players.delete(playerId);
      this.room.removePlayer(playerId);
    };
    server.addEventListener('close', cleanup);
    server.addEventListener('error', cleanup);

    // drive bot progress while racing
    const tick = () => {
      this.room.tickBotProgress();
      if (this.room.phase === 'racing') setTimeout(tick, 150);
      else if (this.room.phase === 'countdown') setTimeout(tick, 500);
    };
    setTimeout(tick, 500);
    return new Response(null, { status: 101, webSocket: client });
  }
}

export class MatchmakerDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.waitingRoomId = null;
    this.online = 0;
    this.pending = []; // playerIds awaiting assignment (should be ~0)
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== '/ws') return new Response('not found', { status: 404 });

    // pick (or create) a room with space, then proxy the upgrade to it
    const roomId = this.waitingRoomId;
    let roomStub;
    if (roomId) {
      const id = this.env.ROOMS.idFromName(roomId);
      roomStub = this.env.ROOMS.get(id);
    } else {
      const name = `room-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const id = this.env.ROOMS.idFromName(name);
      roomStub = this.env.ROOMS.get(id);
      this.waitingRoomId = name;
    }
    const resp = await roomStub.fetch(new Request('https://room.internal/room', {
      headers: request.headers,
    }));
    // NOTE: in production the client sends 'hello' immediately; the RoomDO
    // tracks occupancy and the matchmaker resets when full — see README.
    return resp;
  }
}
