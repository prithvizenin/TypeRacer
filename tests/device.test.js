import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectNonDesktop } from '../src/device.js';

const DESKTOP = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36', maxTouchPoints: 0, coarsePointer: false, smallScreen: false };

test('desktop browsers are allowed', () => {
  assert.equal(detectNonDesktop(DESKTOP), false);
  assert.equal(detectNonDesktop({ ...DESKTOP, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }), false);
  assert.equal(detectNonDesktop({ ...DESKTOP, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }), false);
});

test('phones are blocked by UA', () => {
  assert.equal(detectNonDesktop({ ...DESKTOP, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), true);
  assert.equal(detectNonDesktop({ ...DESKTOP, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }), true);
});

test('tablets are blocked by UA, even large/landscape', () => {
  assert.equal(detectNonDesktop({ ...DESKTOP, userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', smallScreen: false }), true);
  assert.equal(detectNonDesktop({ ...DESKTOP, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X710)' }), true);
});

test('iPadOS desktop-mode UA is caught via touch + coarse pointer', () => {
  assert.equal(detectNonDesktop({ ...DESKTOP, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5, coarsePointer: true }), true);
});

test('a touchscreen laptop (fine pointer) is still allowed', () => {
  assert.equal(detectNonDesktop({ ...DESKTOP, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 10, coarsePointer: false }), false);
});

test('empty/unknown env defaults to allowed (desktop)', () => {
  assert.equal(detectNonDesktop({}), false);
  assert.equal(detectNonDesktop(), false);
});
