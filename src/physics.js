export const WPM_TO_FRACTION_PER_SEC = 1 / 600; // 60 WPM clean ≈ 0.1 fraction/sec target before factors
const ACCEL = 0.03;   // fraction/sec^2
const DECEL = 0.06;
const BOOST_STREAK = 5;
const BOOST_MULT = 1.6;
const STUTTER_MS = 220;

export function createCar() {
  return { x: 0, speed: 0, targetSpeed: 0, boosting: false, stutterMs: 0 };
}

export function stepCar(car, dtMs, input) {
  const dt = Math.min(Math.max(dtMs, 0), 100) / 1000; // clamp: tab-hidden protection
  const { rollingWpm = 0, accuracy = 1, streak = 0, mistakeThisFrame = false } = input;
  if (mistakeThisFrame) car.stutterMs = STUTTER_MS;

  car.boosting = streak >= BOOST_STREAK && rollingWpm > 0;
  let target = WPM_TO_FRACTION_PER_SEC * rollingWpm * (0.4 + 0.6 * accuracy);
  if (car.boosting) target *= BOOST_MULT;
  if (car.stutterMs > 0) target *= 0.45;
  car.targetSpeed = target;

  const rate = target > car.speed ? ACCEL : DECEL;
  const delta = target - car.speed;
  const maxChange = rate * dt;
  car.speed += Math.abs(delta) <= maxChange ? delta : Math.sign(delta) * maxChange;
  if (car.speed < 0) car.speed = 0;

  car.x = Math.min(1, Math.max(0, car.x + car.speed * dt));
  car.stutterMs = Math.max(0, car.stutterMs - dtMs);
  return car;
}
