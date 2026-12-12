// Cloudflare Worker entry: serves the built static site (via Pages assets in
// production, or as a fallback here) and hands WebSocket upgrades to the
// matchmaking Durable Object. One DO instance = one room; a second DO is the
// global matchmaker queue. This scales horizontally by design — Cloudflare
// runs as many instances as needed for thousands of concurrent racers.
//
// Deploy: npx wrangler deploy   (see wrangler.toml)
import { RoomDO, MatchmakerDO } from './rooms.js';

export { RoomDO, MatchmakerDO };

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/healthz') return json({ ok: true, ts: Date.now() });

    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return json({ error: 'websocket upgrade required' }, 426);
      }
      // route each connection to a matchmaker-chosen room DO
      const mm = env.MATCHMAKER.idFromName('global');
      const stub = env.MATCHMAKER.get(mm);
      return stub.fetch(request);
    }

    // static assets (Pages) — falls through to assets binding if configured
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return json({ error: 'not found' }, 404);
  },
};
