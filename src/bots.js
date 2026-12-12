// Speed mapping matches physics.stepCar: fraction/sec = wpm*5/60/textLength.

export const BOT_FIELDS = {
  easy: [25, 40, 55],
  normal: [35, 55, 80],
  hard: [50, 75, 105],
};
export const BOT_NAMES = ['Ada', 'Bolt', 'Comet'];
export const BOT_COLOURS = ['#e5534b', '#3fb950', '#bc8cff'];

export function createBot(targetWpm, rng = Math.random) {
  let progress = 0, speed = 0, pace = 1, paceTimer = 0, mistakeLeft = 0, mistakeCooldown = 4000 + rng() * 6000;

  function update(dtMs, textLength = 300) {
    const base = targetWpm * 5 / 60 / Math.max(1, textLength);
    const dt = Math.min(Math.max(dtMs, 0), 100) / 1000;
    let target = base * pace;
    paceTimer -= dtMs;
    if (paceTimer <= 0) {
      pace = 0.75 + rng() * 0.55;           // burst or ease off
      paceTimer = 1500 + rng() * 3000;
    }
    if (mistakeLeft > 0) { mistakeLeft -= dtMs; target *= 0.45; }
    else {
      mistakeCooldown -= dtMs;
      if (mistakeCooldown <= 0) { mistakeLeft = 600 + rng() * 900; mistakeCooldown = 5000 + rng() * 8000; }
    }
    // ease speed toward target (same feel as player physics)
    const rate = target > speed ? 0.008 : 0.02;
    const d = target - speed, max = rate * dt;
    speed += Math.abs(d) <= max ? d : Math.sign(d) * max;
    if (speed < 0) speed = 0;
    progress = Math.min(1, progress + speed * dt);
    return { progress, speed, finished: progress >= 1, boosting: pace > 1.15 && mistakeLeft <= 0, stutterMs: mistakeLeft > 0 ? mistakeLeft : 0 };
  }
  return { update, targetWpm };
}
