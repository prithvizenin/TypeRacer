export const WPM_TO_FRACTION_PER_SEC = 1 / 3600; // reference at 300 chars; stepCar scales by textLength
// fraction/sec for a given WPM = WPM * (5 chars/word) / 60 / textLength  (typed-progress rate)
const ACCEL = 0.008;  // fraction/sec^2 — gentle ramp so speed feels like a car, not a switch
const DECEL = 0.02;
const BOOST_STREAK = 5;
const BOOST_MULT = 1.6;
const STUTTER_MS = 220;

export function createCar() {
  return { x: 0, speed: 0, targetSpeed: 0, boosting: false, stutterMs: 0 };
}

export function stepCar(car, dtMs, input) {
  const dt = Math.min(Math.max(dtMs, 0), 100) / 1000; // clamp: tab-hidden protection
  const { rollingWpm = 0, accuracy = 1, streak = 0, mistakeThisFrame = false, textLength = 300 } = input;
  if (mistakeThisFrame) car.stutterMs = STUTTER_MS;

  car.boosting = streak >= BOOST_STREAK && rollingWpm > 0;
  // Target speed matches your typed-progress rate, so car & typing finish together.
  let target = (rollingWpm * 5 / 60 / Math.max(1, textLength)) * (0.4 + 0.6 * accuracy);
  if (car.boosting) target *= BOOST_MULT;
  if (car.stutterMs > 0) target *= 0.45;
  car.targetSpeed = target;

  const rate = target > car.speed ? ACCEL : DECEL;
  const delta = target - car.speed;
  const maxChange = rate * dt;
  car.speed += Math.abs(delta) <= maxChange ? delta : Math.sign(delta) * maxChange;
  if (car.speed < 0) car.speed = 0;

  car.x = Math.min(1, Math.max(0, car.x + car.speed * dt));
  // Blend toward true typed progress if provided (keeps car & typing in sync).
  if (typeof input.progress === 'number') {
    car.x = Math.min(1, Math.max(0, car.x * 0.7 + input.progress * 0.3));
  }
  car.stutterMs = Math.max(0, car.stutterMs - dtMs);
  return car;
}
