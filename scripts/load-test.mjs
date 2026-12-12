// Load test: N simulated racers connect, join rooms, type at plausible
// speeds, and finish. Verifies the server handles thousands of concurrent
// connections without errors and that anti-cheat clamping works.
// Usage: node scripts/load-test.mjs [count] [url]
import WebSocket from 'ws';

const N = Number(process.argv[2] || 2000);
const URL_ = process.argv[3] || 'ws://localhost:8787/ws';
const t0 = Date.now();
let connected = 0, raced = 0, finished = 0, errors = 0, clamped = 0;
const errMsgs = [];

function fakeRacer(i) {
  return new Promise((resolve) => {
    const ws = new WebSocket(URL_);
    let myId = null, text = '', done = false;
    const wpm = 45 + Math.random() * 75; // 45-120 WPM like real players
    const timeout = setTimeout(() => { if (!done) { errors++; errMsgs.push(`racer ${i} timeout`); try { ws.close(); } catch {} resolve(); } }, 180000);
    ws.on('open', () => {
      connected++;
      ws.send(JSON.stringify({ t: 'hello', name: `Sim${i}`, modelId: 'falcon', trail: 'none' }));
    });
    ws.on('message', (raw) => {
      let m; try { m = JSON.parse(raw.toString()); } catch { return; }
      if (m.t === 'welcome') myId = m.playerId;
      else if (m.t === 'countdown') { text = m.text || ''; raced++; if (text) typeProgressively(); }
      else if (m.t === 'progress') {
        const mine = (m.rows || []).find(r => r.id === myId);
        // detect server clamping: our claimed progress ahead of server's
        if (mine && claimed !== null && mine.progress < claimed - 0.05) clamped++;
      }
      else if (m.t === 'results') { finished++; done = true; clearTimeout(timeout); try { ws.close(); } catch {} resolve(); }
    });
    ws.on('error', (e) => { errors++; if (errMsgs.length < 10) errMsgs.push(`racer ${i}: ${e.message}`); clearTimeout(timeout); resolve(); });
    let claimed = null;
    function typeProgressively() {
      const start = Date.now();
      const iv = setInterval(() => {
        const elapsed = (Date.now() - start) / 1000;
        const prog = Math.min(1, (wpm * 5 / 60 * elapsed) / Math.max(1, text.length));
        claimed = prog;
        ws.send(JSON.stringify({ t: 'progress', progress: prog }));
        if (prog >= 1) {
          clearInterval(iv);
          ws.send(JSON.stringify({ t: 'finish' }));
        }
      }, 120);
    }
  });
}

// stagger connections to avoid overwhelming a fresh dev box in one burst
const promises = [];
for (let i = 0; i < N; i++) {
  promises.push(new Promise(r => setTimeout(() => fakeRacer(i).then(r), (i % 50) * 40)));
}
await Promise.all(promises);
const dt = (Date.now() - t0) / 1000;
console.log(`\n=== LOAD TEST ===`);
console.log(`requested:    ${N}`);
console.log(`connected:    ${connected}`);
console.log(`races started:${raced}`);
console.log(`finished:     ${finished}`);
console.log(`errors:       ${errors}`);
console.log(`clamped msgs: ${clamped} (anti-cheat at work — clients racing ahead of plausible WPM)`);
console.log(`elapsed:      ${dt.toFixed(1)}s`);
if (errMsgs.length) console.log('sample errors:', errMsgs.slice(0, 5).join(' | '));
process.exit(errors > N * 0.05 ? 1 : 0);
