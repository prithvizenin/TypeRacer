const WINDOW_MS = 5000;

export function createRaceStats(text, now = () => Date.now()) {
  const states = new Array(text.length).fill('pending');
  let index = 0;
  let streak = 0, bestStreak = 0;
  let totalKeys = 0, correctKeys = 0, mistakes = 0;
  let startedAt = null, finishedAt = null;
  let pausedTotal = 0, pauseStart = null;
  const correctTimes = []; // timestamps of correct keystrokes (for rolling WPM)

  function typeChar(ch) {
    if (typeof ch !== 'string' || ch.length !== 1 || index >= text.length) return { correct: false };
    const at = now();
    if (startedAt === null) startedAt = at;
    const correct = ch === text[index];
    states[index] = correct ? 'correct' : 'wrong';
    totalKeys++;
    if (correct) {
      correctKeys++; streak++; bestStreak = Math.max(bestStreak, streak);
      correctTimes.push(at);
    } else {
      mistakes++; streak = 0;
    }
    index++;
    if (index >= text.length && states.every(s => s === 'correct') && finishedAt === null) finishedAt = at;
    return { correct };
  }

  function backspace() {
    if (index === 0) return;
    index--;
    if (states[index] === 'wrong') { mistakes = Math.max(0, mistakes - 1); streak = 0; }
    else if (states[index] === 'correct') {
      streak = Math.max(0, streak - 1);
      const i = correctTimes.lastIndexOf(correctTimes[correctTimes.length - 1]);
      if (i >= 0) correctTimes.splice(i, 1); // undo its rolling-WPM credit
      correctKeys = Math.max(0, correctKeys - 1);
    }
    states[index] = 'pending';
    finishedAt = null;
  }

  function pause() {
    if (startedAt === null) return; // nothing to pause before typing starts
    if (pauseStart === null) pauseStart = now();
  }
  function resume() {
    if (pauseStart !== null) { pausedTotal += now() - pauseStart; pauseStart = null; }
  }

  function elapsedAt(atMs) {
    if (startedAt === null) return 0;
    const end = finishedAt !== null ? finishedAt : (pauseStart !== null ? pauseStart : atMs);
    return Math.max(0, end - startedAt - pausedTotal);
  }

  function snapshot(atMs = now()) {
    const elapsedMs = elapsedAt(atMs);
    const correctCompleted = states.reduce((n, s) => n + (s === 'correct' ? 1 : 0), 0);
    const accuracy = totalKeys === 0 ? 1 : correctKeys / totalKeys;
    const wpm = elapsedMs > 0 ? (correctCompleted / 5) / (elapsedMs / 60000) : 0;
    const windowStart = atMs - WINDOW_MS;
    let inWindow = 0;
    for (let i = correctTimes.length - 1; i >= 0 && correctTimes[i] >= windowStart; i--) inWindow++;
    const rollingWpm = inWindow === 0 ? 0 : (inWindow / 5) / (WINDOW_MS / 60000);
    return {
      index, correct: correctCompleted, mistakes, accuracy, wpm, rollingWpm,
      streak, bestStreak,
      progress: text.length ? correctCompleted / text.length : 0,
      finished: finishedAt !== null, elapsedMs,
    };
  }

  return { typeChar, backspace, pause, resume, snapshot, charState: i => states[i] ?? 'pending' };
}
