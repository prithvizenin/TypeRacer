import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickText } from '../src/texts.js';

test('short/medium/long lengths are in range and clean', () => {
  const ranges = { short: [120, 180], medium: [280, 340], long: [480, 560] };
  for (const [k, [lo, hi]] of Object.entries(ranges)) {
    const t = pickText(k, () => 0.42);
    assert.ok(t.length >= lo && t.length <= hi, `${k}: ${t.length}`);
    assert.equal(t, t.trim());
    assert.ok(!t.includes('  '));
  }
});
test('empty/unknown length falls back to medium', () => {
  assert.ok(pickText('nope').length >= 280);
});
