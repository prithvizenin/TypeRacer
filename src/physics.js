// fraction/sec for a given WPM = WPM * (5 chars/word) / 60 / textLength  (typed-progress rate)
const ACCEL_RATE = 2.2;   // per-second lerp toward target when accelerating (smooth, weighty ramp)
const DECEL_RATE = 1.1;   // coasting down when you stop typing — slower than accel so it glides
const BOOST_STREAK = 5;
const BOOST_MULT = 1.6;
const STUTTER_MS = 350;   // a mistake visibly bogs the car down
const STUTTER_MULT = 0.25;

export function createCar() {
  return { x: 0, speed: 0, targetSpeed: 0, boosting: false, stutterMs: 0, pitch: 0, accel: 0, prevSpeed: 0 };
}

export function stepCar(car, dtMs, input) {
  const dt = Math.min(Math.max(dtMs, 0), 100) / 1000; // clamp: tab-hidden protection
  const { rollingWpm = 0, accuracy = 1, streak = 0, mistakeThisFrame = false, textLength = 300 } = input;
  if (mistakeThisFrame) car.stutterMs = STUTTER_MS;

  car.boosting = streak >= BOOST_STREAK && rollingWpm > 0;
  // Target speed matches your typed-progress rate, so car & typing finish together.
  let target = (rollingWpm * 5 / 60 / Math.max(1, textLength)) * (0.4 + 0.6 * accuracy);
  if (car.boosting) target *= BOOST_MULT;
  if (car.stutterMs > 0) target *= STUTTER_MULT;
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

  let nx = car.x + car.speed * dt;
  // Nudge toward typed progress only forward (never backwards/teleport).
  if (typeof input.progress === 'number' && input.progress > nx && input.progress - nx < 0.05) nx = input.progress;
  car.x = Math.min(1, Math.max(car.x, nx));
  car.stutterMs = Math.max(0, car.stutterMs - dtMs);
  car.prevSpeed = prevSpeed;
  return car;
}
