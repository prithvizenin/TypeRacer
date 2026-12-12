const KEY = 'typeracer.stats.v1';
const COLOUR_KEY = 'typeracer.colour.v1';
const MUTE_KEY = 'typeracer.muted.v1';

export function loadStats() {
  try { return { bestWpm: 0, wins: 0, races: 0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { bestWpm: 0, wins: 0, races: 0 }; }
}
export function saveResult({ wpm, won, accuracy = 1, place = 4, total = 4 }) {
  const s = loadStats();
  s.races++; if (won) s.wins++; s.bestWpm = Math.max(s.bestWpm, Math.round(wpm));
  // Nitro Type-style points: (100 + WPM/2) * accuracy, plus placement bonus
  const pts = Math.round((100 + wpm / 2) * Math.max(0, Math.min(1, accuracy)))
    + (place === 1 ? 150 : place === 2 ? 75 : place === 3 ? 40 : 15);
  s.points = (s.points || 0) + pts;
  s.lastPoints = pts;
  // milestone titles (earned forever, shown next to your name)
  s.titles = s.titles || [];
  const earn = (t) => { if (!s.titles.includes(t)) { s.titles.push(t); s.newTitles = [...(s.newTitles || []), t]; } };
  if (s.races >= 1) earn('First Lap');
  if (s.wins >= 1) earn('Winner');
  if (s.wins >= 10) earn('Champion');
  if (s.bestWpm >= 60) earn('Speedster');
  if (s.bestWpm >= 100) earn('Keyboard Cat');
  if (s.races >= 50) earn('Regular');
  if (s.races >= 200) earn('Marathon Racer');
  if ((s.points || 0) >= 10000) earn('High Roller');
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  return s;
}
export function levelFor(points) {
  // level n starts at 250*(n-1)*n/2 points: L1=0, L2=250, L3=750, L4=1500...
  let lvl = 1, need = 0;
  while (points >= need + 250 * lvl) { need += 250 * lvl; lvl++; }
  const into = points - need, span = 250 * lvl;
  return { level: lvl, into, span, pct: Math.min(100, Math.round(into / span * 100)) };
}
export function loadColour(def) { try { return localStorage.getItem(COLOUR_KEY) || def; } catch { return def; } }
export function saveColour(c) { try { localStorage.setItem(COLOUR_KEY, c); } catch {} }
const MODEL_KEY = 'typeracer.model.v1';
export function loadModel(def) { try { return localStorage.getItem(MODEL_KEY) || def; } catch { return def; } }
export function saveModel(m) { try { localStorage.setItem(MODEL_KEY, m); } catch {} }
export function loadMuted() { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } }
export function saveMuted(m) { try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch {} }
const TRAIL_KEY = 'typeracer.trail.v1';
export function loadTrail(def) { try { return localStorage.getItem(TRAIL_KEY) || def; } catch { return def; } }
export function saveTrail(t) { try { localStorage.setItem(TRAIL_KEY, t); } catch {} }
// Earnable trails: id, label, points needed to unlock, 3D particle config
export const TRAILS = [
  { id: 'none',    name: 'None',        need: 0,     color: '#8b949e', kind: 'none' },
  { id: 'binary',  name: 'Binary',      need: 0,     color: '#3fb950', kind: 'binary' },
  { id: 'flames',  name: 'Flames',      need: 500,   color: '#ff7b3d', kind: 'flames' },
  { id: 'nitro',   name: 'Nitro Glow',  need: 1500,  color: '#58a6ff', kind: 'nitro' },
  { id: 'rainbow', name: 'Rainbow',     need: 4000,  color: '#bc8cff', kind: 'rainbow' },
];
