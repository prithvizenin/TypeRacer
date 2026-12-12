import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBot, BOT_FIELDS } from '../src/bots.js';

function finishMs(bot, textLen = 300, cap = 600000) {
  let t = 0, last = bot.update(0, textLen);
  while (!last.finished && t < cap) { t += 100; last = bot.update(100, textLen); }
  return { t, last };
}

test('bot progresses and finishes a medium text in plausible time', () => {
  const { t, last } = finishMs(createBot(50, () => 0.5));
  assert.equal(last.finished, true);
  assert.ok(t > 30000 && t < 300000, `finish ms ${t}`);
});
test('fields are ascending triples', () => {
  for (const ws of Object.values(BOT_FIELDS)) {
    assert.equal(ws.length, 3); assert.ok(ws[0] < ws[1] && ws[1] < ws[2]);
  }
});
test('faster bot beats slower bot on same rng', () => {
  const fast = finishMs(createBot(100, () => 0.5));
  const slow = finishMs(createBot(20, () => 0.5));
  assert.ok(fast.t < slow.t);
});
test('bot speed varies (bursts and eases), never above plausible cap', () => {
  let seed = 7; const rng = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const bot = createBot(60, rng);
  const speeds = [];
  for (let i = 0; i < 200; i++) speeds.push(bot.update(100, 300).speed);
  assert.ok(Math.max(...speeds) < 0.25);
  assert.ok(new Set(speeds.map(s => s.toFixed(4))).size > 5, 'pace should vary');
});
