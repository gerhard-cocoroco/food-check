import assert from 'node:assert';
import test from 'node:test';
import { calculateScore, inferNovaGroup } from './scoring.js';

test('uses nutriscore grade when available', () => {
  const result = calculateScore({
    nutriscoreGrade: 'b',
    nutrients: { sugars_100g: 30, salt_100g: 2, saturated_fat_100g: 6 },
  });

  assert.strictEqual(result.grade, 'B');
  assert.deepStrictEqual(result.redFlags, {
    sugar: true,
    salt: true,
    saturatedFat: true,
  });
});

test('computes fallback grade from nutrients', () => {
  const result = calculateScore({
    nutriscoreGrade: undefined,
    nutrients: { sugars_100g: 4, salt_100g: 0.2, saturated_fat_100g: 0.8 },
  });

  assert.strictEqual(result.grade, 'A');
  assert.deepStrictEqual(result.redFlags, {
    sugar: false,
    salt: false,
    saturatedFat: false,
  });
});

test('produces drivers with limited data', () => {
  const result = calculateScore({
    nutriscoreGrade: undefined,
    nutrients: { sugars_100g: undefined, salt_100g: undefined, saturated_fat_100g: undefined },
  });

  assert.strictEqual(result.drivers.length, 3);
  assert.ok(result.drivers.every((text) => text.length > 0));
});

test('infers nova group from ingredients and additives', () => {
  assert.strictEqual(inferNovaGroup(undefined, 12, 0), 4);
  assert.strictEqual(inferNovaGroup(undefined, 6, 1), 3);
  assert.strictEqual(inferNovaGroup(undefined, 2, 0), 2);
  assert.strictEqual(inferNovaGroup(1, 10, 5), 1);
});
