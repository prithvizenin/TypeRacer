// Platform-agnostic race-room logic (shared by the Cloudflare Worker Durable
// Object and the local Node dev server). Transport-agnostic: callers attach
// send(playerId, msg) and feed inbound JSON messages.
import { pickText } from '../src/texts.js';
import { createBot, BOT_FIELDS, BOT_NAMES } from '../src/bots.js';

export const ROOM_SIZE = 4;
export const MAX_PLAUSIBLE_WPM = 260; // anti-cheat: clamp claimed progress
const COUNTDOWN_MS = 3000;

let roomSeq = 0;

export function createRoom(send) {
  const id = `r${++roomSeq}-${Math.random().toString(36).slice(2, 8)}`;
  const players = new Map(); // id -> {id,name,modelId,trail,isBot,bot,progress,finishedAt}
  let phase = 'lobby'; // lobby | countdown | racing | done
  let text = '';
  let startedAt = 0;
  let timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  const roster = () => [...players.values()].map(p => ({
    id: p.id, name: p.name, modelId: p.modelId, trail: p.trail,
    isBot: !!p.isBot, wpm: p.wpm || null,
  }));
  const broadcast = (msg) => { for (const p of players.values()) if (!p.isBot) send(p.id, msg); };

  function addPlayer(pid, info = {}) {
    if (players.size >= ROOM_SIZE || phase !== 'lobby') return false;
    players.set(pid, {
      id: pid, name: (info.name || 'Racer').slice(0, 20), modelId: info.modelId || 'falcon',
      trail: info.trail || 'none', progress: 0, finishedAt: null,
    });
    broadcast({ t: 'roster', players: roster() });
    maybeStart();
    return true;
  }

  function maybeStart() {
    if (phase !== 'lobby' || players.size < ROOM_SIZE) return;
    phase = 'countdown';
    text = pickText('medium');
    startedAt = Date.now() + COUNTDOWN_MS;
    broadcast({ t: 'countdown', text, startInMs: COUNTDOWN_MS, roster: roster() });
    later(() => {
      phase = 'racing';
      // bots join the race simulation on the server
      players.forEach(p => { if (!p.isBot) return; });
      broadcast({ t: 'go', at: startedAt });
    }, COUNTDOWN_MS);
  }

  let lastTickAt = 0;
  // Drives bot progress with real elapsed time (ticker rate independent).
  function tickBotProgress(now = Date.now()) {
    if (phase !== 'racing') return;
    const dt = Math.min(500, Math.max(0, now - (lastTickAt || startedAt)));
    lastTickAt = now;
    for (const p of players.values()) {
      if (!p.isBot || p.finishedAt) continue;
      p.state = p.bot.update(dt, text.length);
      p.progress = p.state.progress;
      if (p.progress >= 1 && !p.finishedAt) p.finishedAt = now;
    }
    broadcastProgress();
    maybeFinishRace();
  }

  let lastBroadcastAt = 0;
  function broadcastProgress(force = false) {
    // Throttle room-wide progress fan-out to ~5/s (150ms tick callers).
    // Without this, 4 fast typists each trigger a broadcast on every
    // keystroke-batch — quadratic traffic that saturates one process.
    const now = Date.now();
    if (!force && now - lastBroadcastAt < 150) return;
    lastBroadcastAt = now;
    broadcast({
      t: 'progress',
      rows: [...players.values()].map(p => ({ id: p.id, progress: p.progress, finished: !!p.finishedAt })),
    });
  }

  function handleMessage(pid, msg) {
    const p = players.get(pid);
    if (!p) return;
    if (msg.t === 'progress' && typeof msg.progress === 'number') {
      if (phase !== 'racing' || p.finishedAt) return;
      // Anti-cheat: progress can't run ahead of what's plausible at max WPM
      // since the green light, nor go backwards (monotonic), clamped 0..1.
      const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000);
      const maxProgress = Math.min(1, (MAX_PLAUSIBLE_WPM * 5 / 60 * elapsedSec) / Math.max(1, text.length));
      p.progress = Math.min(Math.max(p.progress, msg.progress), maxProgress, 1);
      if (p.progress >= 1 && !p.finishedAt) { p.finishedAt = Date.now(); broadcastProgress(true); }
      maybeFinishRace();
    } else if (msg.t === 'finish') {
      // Client claims finished — only honoured if its validated progress is ~1.
      if (phase === 'racing' && !p.finishedAt && p.progress >= 0.999) {
        p.finishedAt = Date.now();
        maybeFinishRace();
      }
    } else if (msg.t === 'leave') {
      removePlayer(pid);
    }
  }

  function maybeFinishRace() {
    if (phase !== 'racing') return;
    const humans = [...players.values()].filter(p => !p.isBot);
    // End when all humans finish — or after a generous timeout so idle/slow
    // players can never block results for the whole room.
    const elapsed = Date.now() - startedAt;
    if ((humans.length && humans.every(p => p.finishedAt)) || elapsed > 120000) endRace();
  }

  function endRace() {
    phase = 'done';
    clearTimers();
    const entries = [...players.values()]
      .map(p => ({ id: p.id, name: p.name, isBot: !!p.isBot, finishedAt: p.finishedAt, progress: p.progress }))
      .sort((a, b) => {
        if (a.finishedAt && b.finishedAt) return a.finishedAt - b.finishedAt;
        if (a.finishedAt) return -1;
        if (b.finishedAt) return 1;
        return b.progress - a.progress;
      });
    broadcast({ t: 'results', entries });
    later(() => destroy(), 30000); // room lives on briefly for late results msgs
  }

  function fillBots() {
    // called by matchmaker if not enough humans in time
    const need = ROOM_SIZE - players.size;
    const names = BOT_NAMES.filter(n => ![...players.values()].some(p => p.name === n));
    for (let i = 0; i < need; i++) {
      const bp = { botId: `bot-${id}-${i}` };
      const wpm = pickFrom(BOT_FIELDS.normal);
      players.set(bp.botId, {
        id: bp.botId, name: names[i] || `Bot ${i + 1}`, modelId: 'falcon', trail: 'none',
        isBot: true, wpm, bot: createBot(wpm), progress: 0, finishedAt: null, state: null,
      });
    }
    broadcast({ t: 'roster', players: roster() });
    maybeStart();
  }

  function removePlayer(pid) {
    players.delete(pid);
    broadcast({ t: 'roster', players: roster() });
    if (phase === 'countdown' && players.size < ROOM_SIZE) {
      clearTimers(); phase = 'lobby';
      broadcast({ t: 'reset' });
    }
    if (![...players.values()].some(p => !p.isBot)) destroy();
  }

  function destroy() {
    clearTimers();
  }

  return {
    id, addPlayer, removePlayer, handleMessage, fillBots, tickBotProgress,
    get phase() { return phase; },
    get size() { return players.size; },
    get humans() { return [...players.values()].filter(p => !p.isBot).length; },
    destroy,
  };
}

function pickFrom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
