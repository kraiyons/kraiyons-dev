import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeWords, missWords, placeOf, planWords } from './loop.ts';

const miss = (missBy: number | null, touched: 'rim' | 'board' | null = null) => ({ made: false, missBy, touched });

test('says what is known about a miss, and no more', () => {
  assert.equal(missWords(miss(-1.72)), '1.7 m short');
  assert.equal(missWords(miss(0.04)), 'a touch long');
  assert.equal(missWords(miss(0.4, 'rim')), 'hit rim, 0.4 m long');
  assert.equal(missWords(miss(null)), 'below the rim');
  assert.equal(missWords({ made: true, missBy: 0.1, touched: 'rim' }), 'in');
});

test('the change is the difference between the plans as shown', () => {
  const a = { angleDeg: 52, power: 0.344 };
  const b = { angleDeg: 52, power: 0.496 };
  assert.equal(planWords(a), '52°, power 34');
  assert.equal(planWords(b), '52°, power 50');
  assert.equal(changeWords(a, b), 'power +16');
  assert.equal(changeWords(b, { angleDeg: 58, power: 0.46 }), 'arc +6°, power −4');
  assert.equal(changeWords(a, { angleDeg: 43, power: 0.344 }), 'arc −9°');
  assert.equal(changeWords(a, { angleDeg: 52, power: 0.341 }), 'a hair less power');
});

test('shots sit on the line by how far they missed', () => {
  assert.equal(placeOf(miss(-1)), 0.25);
  assert.equal(placeOf(miss(-5)), 0);
  assert.equal(placeOf(miss(9)), 1);
  assert.equal(placeOf(miss(null)), null);
  assert.equal(placeOf({ made: true, missBy: 0.2, touched: null }), 0.5);
});
