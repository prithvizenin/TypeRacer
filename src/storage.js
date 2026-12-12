const KEY = 'typeracer.stats.v1';
const COLOUR_KEY = 'typeracer.colour.v1';
const MUTE_KEY = 'typeracer.muted.v1';

export function loadStats() {
  try { return { bestWpm: 0, wins: 0, races: 0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { bestWpm: 0, wins: 0, races: 0 }; }
}
export function saveResult({ wpm, won }) {
  const s = loadStats();
  s.races++; if (won) s.wins++; s.bestWpm = Math.max(s.bestWpm, Math.round(wpm));
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  return s;
}
export function loadColour(def) { try { return localStorage.getItem(COLOUR_KEY) || def; } catch { return def; } }
export function saveColour(c) { try { localStorage.setItem(COLOUR_KEY, c); } catch {} }
const MODEL_KEY = 'typeracer.model.v1';
export function loadModel(def) { try { return localStorage.getItem(MODEL_KEY) || def; } catch { return def; } }
export function saveModel(m) { try { localStorage.setItem(MODEL_KEY, m); } catch {} }
export function loadMuted() { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } }
export function saveMuted(m) { try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch {} }
