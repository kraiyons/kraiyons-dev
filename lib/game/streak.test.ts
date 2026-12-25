import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestFrom, dare, goalFrom } from './streak.ts';

test('only a whole number from 2 to 999 is a challenge', () => {
  assert.equal(goalFrom('?streak=2'), 2);
  assert.equal(goalFrom('?a=b&streak=999'), 999);
  for (const bad of ['', '?streak=', '?streak=1', '?streak=0', '?streak=1000', '?streak=-5', '?streak=5.5', '?streak=05', '?streak=5e1', '?streak=%205', '?streak=<b>5']) {
    assert.equal(goalFrom(bad), null, bad);
  }
});

test('the link carries the number and nothing else, and can be read back', () => {
  const { text, url } = dare(5, 'https://example.com');
  assert.equal(text, "I hit 5 in a row on Krai's court. Beat my streak.");
  assert.equal(url, 'https://example.com/?streak=5');
  assert.equal(goalFrom(new URL(url).search), 5);
  assert.equal(goalFrom(new URL(dare(4000, 'https://example.com').url).search), 999);
});

test('a stored best that makes no sense counts as none', () => {
  assert.equal(bestFrom('7'), 7);
  for (const bad of [null, '', 'NaN', '-3', '2.5', '{}']) assert.equal(bestFrom(bad), 0);
});
