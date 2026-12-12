import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCar, stepCar } from '../src/physics.js';

test('clean fast typing accelerates', () => {
  const car = createCar();
  for (let i = 0; i < 60; i++) stepCar(car, 100, { rollingWpm: 80, accuracy: 1, streak: 0, mistakeThisFrame: false });
  assert.ok(car.speed > 0.005 && car.x > 0);
});
test('stopping typing coasts to stop', () => {
  const car = createCar();
  stepCar(car, 16, { rollingWpm: 80, accuracy: 1, streak: 0, mistakeThisFrame: false });
  const v = car.speed;
  for (let i = 0; i < 300; i++) stepCar(car, 100, { rollingWpm: 0, accuracy: 1, streak: 0, mistakeThisFrame: false });
  assert.ok(car.speed < v * 0.05);
});
test('mistake stutter reduces speed vs clean same wpm', () => {
  const a = createCar(), b = createCar();
  for (let i = 0; i < 30; i++) {
    stepCar(a, 100, { rollingWpm: 60, accuracy: 1, streak: 0, mistakeThisFrame: false });
    stepCar(b, 100, { rollingWpm: 60, accuracy: 0.7, streak: 0, mistakeThisFrame: i === 15 });
  }
  assert.ok(a.x > b.x); assert.ok(b.stutterMs >= 0);
});
test('streak >=5 boosts target', () => {
  const a = createCar(), b = createCar();
  for (let i = 0; i < 80; i++) {
    stepCar(a, 100, { rollingWpm: 60, accuracy: 1, streak: 5, mistakeThisFrame: false });
    stepCar(b, 100, { rollingWpm: 60, accuracy: 1, streak: 0, mistakeThisFrame: false });
  }
  assert.ok(a.x > b.x);
});
test('car settles exactly on progress=1 after a corrected mistake (finish glitch regression)', () => {
  // Accuracy must be back to 1 once a mistake is backspaced+fixed — with the
  // stats fix, a clean retype reaches progress 1 and the car settles on it.
  const car = createCar();
  let progress = 0;
  for (let i = 0; i < 200; i++) {
    progress = Math.min(1, progress + 0.02);
    stepCar(car, 16, { rollingWpm: 80, accuracy: 1, streak: 0, mistakeThisFrame: false, textLength: 250, progress });
  }
  assert.equal(car.x, 1);
});

test('finished roll-out: car crosses line promptly even trailing without streak (backspace regression)', () => {
  const car = createCar();
  // Simulate: typing complete, streak reset by a corrected mistake, car
  // trailing progress at 0.93. With finished=true it must reach 1 fast.
  car.x = 0.93;
  for (let i = 0; i < 40; i++) {
    stepCar(car, 16, { rollingWpm: 0, accuracy: 1, streak: 0, mistakeThisFrame: false, textLength: 250, progress: 1, finished: true });
    if (car.x >= 1) break;
  }
  assert.equal(car.x, 1);
});

test('progress never pulls car backwards', () => {
  const car = createCar();
  stepCar(car, 100, { rollingWpm: 60, accuracy: 1, streak: 0, mistakeThisFrame: false, textLength: 300, progress: 0.9 });
  const x1 = car.x;
  stepCar(car, 100, { rollingWpm: 60, accuracy: 1, streak: 0, mistakeThisFrame: false, textLength: 300, progress: 0.1 });
  assert.ok(car.x >= x1, `x went ${x1} -> ${car.x}`);
});
test('huge dt is clamped (tab hidden does not teleport)', () => {
  const a = createCar();
  stepCar(a, 60000, { rollingWpm: 100, accuracy: 1, streak: 0, mistakeThisFrame: false });
  assert.ok(a.x < 0.05, `x=${a.x}`);
});
