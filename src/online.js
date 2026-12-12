// Thin WebSocket client for the multiplayer server (Node dev or Cloudflare
// Worker). Same wire protocol as server/room.js.
// URL: ?ws=wss://your-server/ws overrides; default same-host /ws.
let ws = null;
let handlers = {};

export function wsUrl() {
  try {
    const loc = (typeof location !== 'undefined') ? location : null;
    const q = loc ? new URLSearchParams(loc.search).get('ws') : null;
    if (q) return q;
    const proto = loc && loc.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = loc ? loc.host : 'localhost:8787';
    return `${proto}//${host}/ws`;
  } catch { return 'ws://localhost:8787/ws'; }
}

export function connectOnline(onEvent) {
  handlers = onEvent || {};
  try { ws?.close(); } catch {}
  if (typeof WebSocket === 'undefined') return null;
  try { ws = new WebSocket(wsUrl()); } catch { ws = null; return null; }
  ws.onopen = () => handlers.onopen?.();
  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    handlers.onMessage?.(msg);
  };
  ws.onclose = () => handlers.onClose?.();
  ws.onerror = () => handlers.onClose?.();
  return ws;
}

export function sendOnline(msg) {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(msg)); } catch {}
  }
}

export function closeOnline() {
  try { ws?.close(); } catch {}
  ws = null;
}

export function isOnline() { return !!(ws && ws.readyState === 1); }
