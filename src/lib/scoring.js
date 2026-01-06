/**
 * Grade thresholds and helpers for nutrition scoring.
 */

const SUGAR_THRESHOLDS = [
  { limit: 5, points: 0, flag: false },
  { limit: 12.5, points: 1, flag: false },
  { limit: 22.5, points: 2, flag: false },
  { limit: Infinity, points: 3, flag: true },
];

const SALT_THRESHOLDS = [
  { limit: 0.3, points: 0, flag: false },
  { limit: 1.5, points: 2, flag: false },
  { limit: Infinity, points: 3, flag: true },
];

const SAT_FAT_THRESHOLDS = [
  { limit: 1.5, points: 0, flag: false },
  { limit: 5, points: 1, flag: false },
  { limit: Infinity, points: 3, flag: true },
];

/**
 * Evaluate a nutrient value against thresholds.
 * @param {number | undefined} value
 * @param {{limit: number, points: number, flag: boolean}[]} thresholds
 * @param {string} label
 */
function assess(value, thresholds, label) {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return { points: 0, flag: false, driver: `No ${label} data; treated as neutral.` };
  }

  for (const step of thresholds) {
    if (value <= step.limit) {
      const severity = step.flag ? 'High' : step.points === 0 ? 'Low' : 'Moderate';
      return {
        points: step.points,
        flag: step.flag,
        driver: `${severity} ${label} (${value}g per 100g).`,
      };
    }
  }

  return { points: 0, flag: false, driver: `${label} data unavailable.` };
}

/**
 * Convert risk points to a letter grade.
 * @param {number} points
 */
function pointsToGrade(points) {
  if (points <= 1) return 'A';
  if (points <= 3) return 'B';
  if (points <= 5) return 'C';
  if (points <= 7) return 'D';
  return 'E';
}

/**
 * Calculate an overall grade, drivers, and red flags.
 * @param {object} params
 * @param {string | undefined} params.nutriscoreGrade
 * @param {{ sugars_100g?: number, salt_100g?: number, saturated_fat_100g?: number }} params.nutrients
 * @param {number | undefined | null} [params.novaGroup]
 * @param {number | undefined | null} [params.additivesCount]
 * @param {number | undefined | null} [params.ingredientsCount]
 */
export function calculateScore(params) {
  const { nutriscoreGrade, nutrients, novaGroup, additivesCount, ingredientsCount } = params;

  const sugar = assess(nutrients.sugars_100g, SUGAR_THRESHOLDS, 'sugar');
  const salt = assess(nutrients.salt_100g, SALT_THRESHOLDS, 'salt');
  const satFat = assess(nutrients.saturated_fat_100g, SAT_FAT_THRESHOLDS, 'saturated fat');

  const computedPoints = sugar.points + salt.points + satFat.points;
  const baseGrade = nutriscoreGrade ? nutriscoreGrade.toUpperCase() : pointsToGrade(computedPoints);

  const drivers = [sugar, salt, satFat]
    .sort((a, b) => b.points - a.points)
    .map((entry) => entry.driver)
    .filter(Boolean);

  while (drivers.length < 3) {
    drivers.push('Limited profile data; assumed neutral impact.');
  }

  return {
    grade: baseGrade,
    redFlags: {
      sugar: sugar.flag,
      salt: salt.flag,
      saturatedFat: satFat.flag,
    },
    drivers: drivers.slice(0, 3),
    novaGroup: inferNovaGroup(novaGroup, ingredientsCount, additivesCount),
  };
}

/**
 * Estimate NOVA group when not provided.
 * @param {number | undefined | null} novaGroup
 * @param {number | undefined | null} ingredientsCount
 * @param {number | undefined | null} additivesCount
 */
export function inferNovaGroup(novaGroup, ingredientsCount, additivesCount) {
  if (novaGroup !== undefined && novaGroup !== null) return novaGroup;

  const additives = additivesCount ?? 0;
  const ingredients = ingredientsCount ?? 0;

  if (additives >= 3 || ingredients >= 10) return 4;
  if (ingredients >= 5) return 3;
  if (ingredients > 0) return 2;
  return null;
}

export const thresholds = {
  sugar: SUGAR_THRESHOLDS,
  salt: SALT_THRESHOLDS,
  saturatedFat: SAT_FAT_THRESHOLDS,
};
