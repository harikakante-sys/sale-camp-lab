/* Run with: node tests/pricing.test.js  (no install needed — uses Node's
   built-in assert module, per the "don't add a dependency you don't need"
   rule). Exits non-zero and prints the failing assertion if anything breaks. */
const assert = require('assert');
const { classify, computeQuote, computeDiscountedExpertPrice, tapeFormulaWeight, tapeShapeDistance, computeTapeWeight, suggestQualityFromTape } = require('../pricing.js');

/* ── classify(): eligibility + category boundaries (rules as of 2026-08-22) ── */

// Male, 0-2 teeth: three weight bands — small / regular / body (body is a
// real priced category again, not just a flag on regular).
assert.strictEqual(classify('male', '2', 15).key, 'young_male_small');
assert.strictEqual(classify('male', '2', 19.9).key, 'young_male_small');
assert.strictEqual(classify('male', '2', 20).key, 'young_male_regular', '20kg is the start of regular, not small');
assert.strictEqual(classify('male', '2', 27.9).key, 'young_male_regular');
assert.strictEqual(classify('male', '2', 28).key, 'young_male_body', '28kg is the start of body');
assert.strictEqual(classify('male', '0', 22).key, 'young_male_regular', 'milk teeth (0) counts as young, same as 2 teeth');
assert.strictEqual(classify('male', '2', 15).rateLookupKey, 'young_male_small');
assert.ok(!classify('male', '2', 15).appliesCastration, '0-2 teeth male price no longer depends on castration (changed 2026-08-23) — still asked in the UI, just not priced on it');

// Female, 0-2 teeth: same three weight bands as male, but priced from the
// matching male rate (rateLookupKey) minus a flat discount, and displayed
// under her own key so records never say "young_male_*" for a female goat.
assert.strictEqual(classify('female', '2', 15).key, 'young_female_small');
assert.strictEqual(classify('female', '2', 15).rateLookupKey, 'young_male_small', 'priced from the male small rate');
assert.strictEqual(classify('female', '2', 15).femaleDiscount, 10, 'discount lowered from 20 to 10 on 2026-08-23');
assert.strictEqual(classify('female', '0', 24).key, 'young_female_regular');
assert.strictEqual(classify('female', '0', 24).rateLookupKey, 'young_male_regular');
assert.strictEqual(classify('female', '2', 30).key, 'young_female_body');
assert.strictEqual(classify('female', '2', 30).rateLookupKey, 'young_male_body');
assert.ok(!classify('female', '2', 15).appliesCastration, 'females are never asked about castration');

// Male, 4 teeth: newly eligible (was never purchasable before 2026-08-22).
// Floor lowered 20kg -> 18kg on 2026-08-23 (a real 19kg field animal was
// being rejected mid-camp) — applies to all three single-band categories.
assert.strictEqual(classify('male', '4', 18).key, 'male_4teeth');
assert.strictEqual(classify('male', '4', 18).appliesCastration, true);
assert.strictEqual(classify('male', '4', 17.9), null, '4-teeth male under 18kg is not eligible');

// Old female, 6-8 teeth: now has an 18kg floor (previously no weight test at all).
assert.strictEqual(classify('female', '6', 18).key, 'old_female');
assert.strictEqual(classify('female', '8', 25).key, 'old_female');
assert.strictEqual(classify('female', '6', 17.9), null, '6-8 teeth female under 18kg is not eligible');

// Female, 4 teeth: now her own category (previously priced same as 6/8-teeth), 18kg floor.
assert.strictEqual(classify('female', '4', 18).key, 'female_4teeth');
assert.strictEqual(classify('female', '4', 17.9), null, '4-teeth female under 18kg is not eligible');

// Everything else stays ineligible.
assert.strictEqual(classify('male', '6', 20), null, '6-teeth male should not be eligible');
assert.strictEqual(classify(null, '2', 20), null, 'no sex selected yet');
assert.strictEqual(classify('male', '', 20), null, 'no teeth selected yet');
assert.strictEqual(classify('male', '2', null), null, 'no weight yet');

/* ── Tape weight formula (model tape-quality-2026-12-16, tape_quality_model.json from the
   sales-camp-app project). Expected values were worked out by a separate Python
   implementation of that file, so this copy of the formula cannot silently drift from
   the fitted one. (These are NOT Raj's own reference goats: his reference.json is for the
   17 Nov model, and an updated set has been asked for.) ── */
const referenceGoats = [
  { hg: 71.0, bl: 61.0, h: 76.0, rw: 13.0, pg: 74.0, sex: 'male', quality: '2nd', expectedKg: 25.42895743929581, shapeD: 2.018560456407035 },
  { hg: 63.0, bl: 57.0, h: 69.0, rw: 12.0, pg: 69.0, sex: 'male', quality: '2nd', expectedKg: 19.686645323214247, shapeD: 1.644969198453274 },
  { hg: 65.0, bl: 62.0, h: 67.0, rw: 12.0, pg: 74.0, sex: 'male', quality: '1st', expectedKg: 22.578323631280735, shapeD: 0.8326819457133772 },
  { hg: 64.0, bl: 59.0, h: 61.0, rw: 13.0, pg: 73.0, sex: 'male', quality: '1st', expectedKg: 20.653641427189662, shapeD: 1.1299507855059732 },
  { hg: 64.0, bl: 61.0, h: 65.0, rw: 12.0, pg: 69.0, sex: 'male', quality: '1st', expectedKg: 20.58727574356629, shapeD: 0.8627194150943562 },
  { hg: 61.0, bl: 49.0, h: 59.0, rw: 12.0, pg: 66.0, sex: 'female', quality: '3rd', expectedKg: 15.2238761267864, shapeD: 1.7792984110859893 },
  { hg: 84.0, bl: 61.0, h: 68.0, rw: 12.0, pg: 77.0, sex: 'female', quality: '2nd', expectedKg: 27.37248859928432, shapeD: 4.4174937565449826 },
  { hg: 71.0, bl: 58.0, h: 71.0, rw: 14.0, pg: 79.0, sex: 'male', quality: '1st', expectedKg: 26.148220485868652, shapeD: 1.8145914098466704 },
  { hg: 72.0, bl: 59.0, h: 73.0, rw: 13.0, pg: 80.0, sex: 'male', quality: '1st', expectedKg: 27.05145745119026, shapeD: 1.9180272212922975 },
  { hg: 70.0, bl: 62.0, h: 66.0, rw: 14.0, pg: 84.0, sex: 'male', quality: '1st', expectedKg: 26.915003755252613, shapeD: 1.506041285810312 },
  { hg: 67.0, bl: 65.0, h: 65.0, rw: 16.0, pg: 87.0, sex: 'female', quality: '2nd', expectedKg: 26.28043921583828, shapeD: 3.197617891499506 },
  { hg: 90.0, bl: 57.0, h: 62.0, rw: 13.0, pg: 83.0, sex: 'male', quality: '2nd', expectedKg: 29.141158213536027, shapeD: 5.9802859362105325 }
];
referenceGoats.forEach(g => {
  const raw = tapeFormulaWeight({ hg: g.hg, bl: g.bl, h: g.h, rw: g.rw, pg: g.pg }, g.sex, g.quality);
  assert.ok(Math.abs(raw - g.expectedKg) < 1e-9 * g.expectedKg, 'formula weight must match the Python analysis');
  const d = tapeShapeDistance({ hg: g.hg, bl: g.bl, h: g.h, rw: g.rw, pg: g.pg });
  assert.ok(Math.abs(d - g.shapeD) < 1e-9, 'shape distance must match the Python analysis');
});

/* ── computeTapeWeight(): limits, shape flag, rounding, per-PS correction ── */
const typical = { hg: 69, bl: 60, h: 66, rw: 13.5, pg: 78 };
// Worked example (male, 1st grade) for the 16 Dec model.
let tw = computeTapeWeight(typical, 'male', '1st');
assert.strictEqual(tw.kg, 24.6);
assert.deepStrictEqual(tw.outOfRange, []);
assert.strictEqual(tw.oddShape, false);
// Same readings, other sex/grade.
assert.strictEqual(computeTapeWeight(typical, 'female', '2nd').kg, 23.3);
assert.strictEqual(computeTapeWeight(typical, 'male', '3rd').kg, 23.6);
// A per-PS correction multiplies the weight; an out-of-range one is ignored (treated as 1).
assert.strictEqual(computeTapeWeight(typical, 'male', '1st', 0.9).kg, Math.round(tw.rawKg * 0.9 * 10) / 10);
assert.strictEqual(computeTapeWeight(typical, 'male', '1st', 5).kg, 24.6);
assert.strictEqual(computeTapeWeight(typical, 'male', '1st', null).kg, 24.6);
// A typing slip (paunch 7912 for 79) gives NO weight rather than a 1,365 kg goat.
tw = computeTapeWeight({ ...typical, pg: 7912 }, 'male', '1st');
assert.strictEqual(tw.kg, null);
assert.deepStrictEqual(tw.outOfRange, ['pg']);
// Blank readings are also "not a plausible reading".
assert.strictEqual(computeTapeWeight({ ...typical, rw: '' }, 'male', '1st').kg, null);
// An unusual shape is flagged but still gets a weight (the scale is the check).
tw = computeTapeWeight({ hg: 84, bl: 61, h: 68, rw: 12, pg: 77 }, 'female', '2nd');
assert.strictEqual(tw.oddShape, true);
assert.ok(tw.kg > 0);

/* ── suggestQualityFromTape(): the 4-line rule ── */
assert.strictEqual(suggestQualityFromTape('male', '2', 19), '1st');
assert.strictEqual(suggestQualityFromTape('male', '2', 18.9), '2nd');
assert.strictEqual(suggestQualityFromTape('female', '8', 30), '3rd');
assert.strictEqual(suggestQualityFromTape('female', '6', 20), '3rd');
assert.strictEqual(suggestQualityFromTape('female', '4', 20), '2nd');
assert.strictEqual(suggestQualityFromTape('female', '0', 12), '2nd');
assert.strictEqual(suggestQualityFromTape('male', '2', 0), null, 'no weight, no suggestion');
assert.strictEqual(suggestQualityFromTape('male', '', 25), null, 'no teeth, no suggestion');

/* ── computeQuote(): pricing math, including castration + female discount ── */
const rateCache = {
  Sojat: {
    version: 1,
    buffer: 0.95,
    lines: {
      'young_male_small|1st': 360, 'young_male_small|2nd': 350, 'young_male_small|3rd': 340,
      'young_male_regular|1st': 380, 'young_male_regular|2nd': 370, 'young_male_regular|3rd': 360,
      'young_male_body|1st': 390, 'young_male_body|2nd': 380, 'young_male_body|3rd': 360,
      'male_4teeth|1st': 340, 'male_4teeth|2nd': 330, 'male_4teeth|3rd': 320,
      'old_female|1st': 270, 'old_female|2nd': 260, 'old_female|3rd': 250,
      'female_4teeth|1st': 280, 'female_4teeth|2nd': 270, 'female_4teeth|3rd': 250,
    }
  }
};

// 0-2 teeth male: castrated vs not-castrated now price IDENTICALLY (changed
// 2026-08-23) — the question is still asked and recorded, it just no longer
// moves the price for this category.
let q = computeQuote(rateCache, 'Sojat', 'male', '2', 15, '1st', true);
assert.strictEqual(q.rate, 360);
assert.strictEqual(q.finalPrice, Math.round(15 * 360 * 0.95));

q = computeQuote(rateCache, 'Sojat', 'male', '2', 15, '1st', false);
assert.strictEqual(q.rate, 360, '0-2 teeth male: not-castrated must NOT be discounted anymore');
assert.strictEqual(q.finalPrice, Math.round(15 * 360 * 0.95));

// Body category is real and separately priced — not the same rate as regular.
q = computeQuote(rateCache, 'Sojat', 'male', '0', 30, '1st', true);
assert.strictEqual(q.category.key, 'young_male_body');
assert.strictEqual(q.rate, 390);

// Male 4-teeth: still the ONE male category where castration changes price.
q = computeQuote(rateCache, 'Sojat', 'male', '4', 20, '2nd', true);
assert.strictEqual(q.rate, 330);
q = computeQuote(rateCache, 'Sojat', 'male', '4', 20, '2nd', false);
assert.strictEqual(q.rate, 320, '4-teeth male: not-castrated is still ₹10/kg less');

// Female young (0-2 teeth) is priced from the matching male rate minus ₹10
// (was ₹20 before 2026-08-23) — castration never enters into it, whatever
// value is passed is ignored.
q = computeQuote(rateCache, 'Sojat', 'female', '2', 15, '1st');
assert.strictEqual(q.category.key, 'young_female_small');
assert.strictEqual(q.rate, 360 - 10, 'female small = male small rate minus 10');
q = computeQuote(rateCache, 'Sojat', 'female', '0', 24, '2nd');
assert.strictEqual(q.rate, 370 - 10, 'female regular = male regular rate minus 10');
q = computeQuote(rateCache, 'Sojat', 'female', '2', 29, '3rd');
assert.strictEqual(q.rate, 360 - 10, 'female body = male body rate minus 10');

// Old female (6-8 teeth) and female 4-teeth are independent, unaffected by
// the male castration/discount logic.
q = computeQuote(rateCache, 'Sojat', 'female', '8', 22, '3rd');
assert.strictEqual(q.rate, 250);
assert.strictEqual(q.finalPrice, Math.round(22 * 250 * 0.95));
q = computeQuote(rateCache, 'Sojat', 'female', '4', 22, '1st');
assert.strictEqual(q.rate, 280);

// Below the weight floor for a single-band category = not eligible, not "same rate".
q = computeQuote(rateCache, 'Sojat', 'female', '8', 15, '1st');
assert.strictEqual(q.eligible, false);
q = computeQuote(rateCache, 'Sojat', 'male', '4', 15, '1st', true);
assert.strictEqual(q.eligible, false);

// A region with no synced rate card should block pricing, not guess.
q = computeQuote(rateCache, 'Pali', 'male', '0', 25, '2nd', true);
assert.strictEqual(q.eligible, true);
assert.strictEqual(q.noRateCard, true);

/* ── computeDiscountedExpertPrice(): manually-entered price, same buffer as
   the rate card (added 2026-09-18) ── */
assert.strictEqual(computeDiscountedExpertPrice(9000, 0.95), Math.round(9000 * 0.95));
assert.strictEqual(computeDiscountedExpertPrice('9000', 0.95), Math.round(9000 * 0.95), 'should accept a string, same as every other numeric field on the form');
assert.strictEqual(computeDiscountedExpertPrice(null, 0.95), null, 'no expert price entered');
assert.strictEqual(computeDiscountedExpertPrice('', 0.95), null, 'blank input');
assert.strictEqual(computeDiscountedExpertPrice('abc', 0.95), null, 'garbage input');
assert.strictEqual(computeDiscountedExpertPrice(9000, null), null, 'buffer not loaded yet (e.g. rate card not synced) should not guess a discount');
assert.strictEqual(computeDiscountedExpertPrice(0, 0.95), 0, 'an entered 0 is a real value, not "nothing entered"');

console.log('All pricing tests passed.');
