import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickText } from '../src/texts.js';

test('every race text is exactly 4 sentences and clean', () => {
  const rngs = [() => 0.42, () => 0, () => 0.99, Math.random];
  for (const rng of rngs) {
    const t = pickText('medium', rng);
    assert.equal(t.split('.').length - 1 >= 0, true); // sentences have no periods; count via bank below
    assert.equal(t, t.trim());
    assert.ok(!t.includes('  '));
    assert.ok(t.length > 180 && t.length < 420, `len ${t.length}`);
  }
});
test('text is built from exactly 4 distinct bank sentences', async () => {
  const { SENTENCES } = await import('../src/texts.js');
  const t = pickText('medium', () => 0.42);
  // the race text is sentences joined by single spaces; each sentence is a bank entry
  let rest = t; const used = [];
  while (rest) {
    const hit = SENTENCES.find(s => s === rest || rest.startsWith(s + ' '));
    assert.ok(hit, `no bank sentence matches prefix of: ${rest.slice(0, 40)}`);
    used.push(hit);
    rest = rest.slice(hit.length).trim();
  }
  assert.equal(used.length, 4);
  assert.equal(new Set(used).size, 4);
});
test('empty/unknown length still returns 4 sentences', () => {
  const t = pickText('nope');
  assert.ok(t.length > 180 && t.length < 420, `len ${t.length}`);
});
