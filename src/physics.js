// fraction/sec for a given WPM = WPM * (5 chars/word) / 60 / textLength  (typed-progress rate)
const ACCEL_RATE = 2.2;   // per-second lerp toward target when accelerating (smooth, weighty ramp)
const DECEL_RATE = 1.1;   // coasting down when you stop typing — slower than accel so it glides
const BOOST_STREAK = 5;
const BOOST_MULT = 1.6;
const STUTTER_MS = 350;   // a mistake visibly bogs the car down
const STUTTER_MULT = 0.25;

const NOS_MS = 900, NOS_MULT = 2.2;
export function createCar() {
  return { x: 0, speed: 0, targetSpeed: 0, boosting: false, stutterMs: 0, pitch: 0, accel: 0, prevSpeed: 0, nosMs: 0, nosActive: false };
}
export function triggerNos(car) { car.nosMs = NOS_MS; car.nosActive = true; }

export function stepCar(car, dtMs, input) {
  const dt = Math.min(Math.max(dtMs, 0), 100) / 1000; // clamp: tab-hidden protection
  const { rollingWpm = 0, accuracy = 1, streak = 0, mistakeThisFrame = false, textLength = 300 } = input;
  if (mistakeThisFrame) car.stutterMs = STUTTER_MS;

  car.boosting = streak >= BOOST_STREAK && rollingWpm > 0;
  // Target speed matches your typed-progress rate, so car & typing finish together.
  let target = (rollingWpm * 5 / 60 / Math.max(1, textLength)) * (0.4 + 0.6 * accuracy);
  if (car.boosting) target *= BOOST_MULT;
  if (car.stutterMs > 0) target *= STUTTER_MULT;
  car.nosActive = car.nosMs > 0;
  if (car.nosActive) target = Math.max(target * NOS_MULT, 0.22); // surge even if you just fired it
  car.targetSpeed = target;

  // Exponential approach (frame-rate independent): speed chases target.
  const rate = target > car.speed ? ACCEL_RATE : DECEL_RATE;
  const prevSpeed = car.speed;
  car.speed += (target - car.speed) * (1 - Math.exp(-rate * dt));
  if (target === 0 && car.speed < 0.00005) car.speed = 0; // settle to a full stop
  if (car.speed < 0) car.speed = 0;

  // Body feel for the renderer: longitudinal accel -> nose pitch/dive.
  const rawAccel = dt > 0 ? (car.speed - prevSpeed) / dt : 0;
  car.accel = (car.accel ?? 0) * 0.7 + rawAccel * 0.3;
  car.pitch = Math.max(-0.09, Math.min(0.09, -(car.accel ?? 0) * 0.35));

  // Position is tied to typed progress: the car can NEVER be ahead of the
  // correctly-typed text, and only reaches the finish (x=1) when typing is
  // complete. It trails progress smoothly (weight/lag), catches up faster
  // when boosting and slower when stuttering from a mistake. Monotonic:
  // backspacing a correct char never moves the car backwards.
  if (typeof input.progress === 'number') {
    const goal = Math.min(1, Math.max(car.x, input.progress));
    // Once typing is complete (input.finished), sprint the remaining gap so
    // the car visibly crosses the line instead of freezing short of it —
    // especially after a backspace+retype, which resets streak/boost and
    // leaves the car trailing progress by more than usual.
    const catchRate = input.finished ? 8 : car.nosActive ? 7 : car.boosting ? 6 : car.stutterMs > 0 ? 1.2 : 3.5;
    let nx = car.x + (goal - car.x) * (1 - Math.exp(-catchRate * dt));
    if (goal - nx < 0.002) nx = goal; // settle exactly on progress (incl. the finish)
    car.speed = dt > 0 ? (nx - car.x) / dt : 0;
    car.x = nx;
  } else {
    // No progress input (menu demo): free-drive by speed, as before.
    car.x = Math.min(1, Math.max(car.x, car.x + car.speed * dt));
  }
  car.stutterMs = Math.max(0, car.stutterMs - dtMs);
  car.nosMs = Math.max(0, (car.nosMs ?? 0) - dtMs);
  car.prevSpeed = prevSpeed;
  return car;
}
