/* ═══════════════════════════════════════════════════════════════
   pricing.js — the ONE place goat eligibility + pricing math lives.

   Why this is its own file: index.html's Add Goat screen and its
   Calculator tab both need this exact same logic. Before, they used to
   duplicate it in two places (a real risk — a fix in one place and not
   the other silently creates two different prices for the same goat,
   which is exactly the ₹370 vs ₹385 mismatch this whole project started
   from). Now there is exactly one implementation, loaded by index.html
   via <script src="pricing.js">, and also loaded directly by
   tests/pricing.test.js under plain Node — no browser needed to test it.
   ═══════════════════════════════════════════════════════════════ */

// Which purchase category (if any) a goat falls into, from sex + teeth +
// weight. Business rule (confirmed by the product owner, updated
// 2026-08-22) — six rate-card-backed categories, all requiring a minimum
// weight to be eligible at all:
//   young_male_small    male, 0-2 teeth, <20kg
//   young_male_regular  male, 0-2 teeth, 20kg to <28kg
//   young_male_body     male, 0-2 teeth, >=28kg ("body" is a real priced
//                        category again — briefly removed 2026-08-12,
//                        reinstated 2026-08-22 with its own rate)
//   male_4teeth         male, 4 teeth, >=20kg (newly eligible — 4-teeth
//                        males were never purchasable before this)
//   old_female          female, 6-8 teeth, >=20kg (4-teeth females moved
//                        to their own category below; the weight floor is
//                        new — previously old_female had no weight test)
//   female_4teeth       female, 4 teeth, >=20kg (newly its own category —
//                        previously priced the same as 6/8-teeth females)
// A female with 0-2 teeth is priced from the matching male young category
// minus a flat discount (see FEMALE_YOUNG_DISCOUNT) rather than needing 3
// more rate card entries of her own — rateLookupKey below is which
// rate_card_lines row actually gets read. appliesCastration is only true
// for male_4teeth (updated 2026-08-23) — a 0-2-teeth male is still asked
// whether he's castrated (recorded on the goat either way), but it no
// longer changes his price; a 4-teeth male's price still drops ₹10/kg if
// he isn't.
const FEMALE_YOUNG_DISCOUNT = 10; // rupees per kg, below the equivalent male rate (was 20, lowered 2026-08-23)
const UNCASTRATED_DISCOUNT = 10;  // rupees per kg, for an uncastrated male_4teeth

function classify(sexVal, teethStr, weight) {
  const t = parseInt(teethStr, 10), w = parseFloat(weight);
  if (isNaN(t) || isNaN(w) || !sexVal) return null;

  if (t === 0 || t === 2) {
    let maleKey, femaleKey;
    if (w < 20) { maleKey = 'young_male_small'; femaleKey = 'young_female_small'; }
    else if (w < 28) { maleKey = 'young_male_regular'; femaleKey = 'young_female_regular'; }
    else { maleKey = 'young_male_body'; femaleKey = 'young_female_body'; }
    if (sexVal === 'male') return { key: maleKey, rateLookupKey: maleKey };
    if (sexVal === 'female') return { key: femaleKey, rateLookupKey: maleKey, femaleDiscount: FEMALE_YOUNG_DISCOUNT };
    return null;
  }
  // Floor lowered 2026-08-23 (was 20kg for all three) — a real field animal
  // at 19kg was being rejected outright mid-camp; product owner chose 18kg
  // for all three of these single-band categories instead.
  if (sexVal === 'male' && t === 4) {
    if (w < 18) return null;
    return { key: 'male_4teeth', rateLookupKey: 'male_4teeth', appliesCastration: true };
  }
  if (sexVal === 'female' && (t === 6 || t === 8)) {
    if (w < 18) return null;
    return { key: 'old_female', rateLookupKey: 'old_female' };
  }
  if (sexVal === 'female' && t === 4) {
    if (w < 18) return null;
    return { key: 'female_4teeth', rateLookupKey: 'female_4teeth' };
  }
  return null;
}

// ─── Weight from the tape ─────────────────────────────────────────────
// One formula for every goat: five tape readings (cm) + a small adjustment
// for sex and for the grader's quality grade. Teeth do NOT enter the formula
// (they only choose the rate-card category). Constants are copied unchanged
// from tape_quality_model.json, model tape-quality-2026-12-16, from the sales-camp-app
// project: fitted on 375 camp goats (14 camps, 14 Aug - 12 Dec 2026) plus 184
// crate goats; error 6.18% on a camp it has never seen, 5.74% on the 90% that
// pass the shape check. Never hand-edit these numbers; they come from a refit,
// and WEIGHT_MODEL_VERSION changes together with them.
//   ln W = CONST + sum EXP[k] * ln(reading k) + MALE*(male) + Q1ST*(1st) + Q3RD*(3rd)
const WEIGHT_MODEL_VERSION = 'tape-quality-2026-12-16';
const TAPE_CONST = -8.635705141014167;
const TAPE_EXP = { hg: 0.8334587119691182, bl: 0.5182877623305824, h: 0.5631402628821093,
                   rw: 0.1604746555603493, pg: 0.7704732518561395 };
const TAPE_MALE = 0.02162372124049855, TAPE_Q1ST = 0.03008577763355794, TAPE_Q3RD = -0.007763295373736463;

// Odd-shape check: distance of a goat's proportions from the goats the
// formula was fitted on. Above SHAPE_CHECK.cut (about 1 goat in 11) the tape
// is not trusted: re-measure or weigh.
const SHAPE_CHECK = {
  mean: [-0.09810296738808771, -0.007745166071765564, -1.6645161805630988, 0.10265383442561252],
  inv: [[261.49305118151665, -152.74383321659232, -3.562035730039825, -47.663025012623606], [-152.74383321659235, 276.0661075322737, -19.34573393334764, 24.698520631247014], [-3.5620357300398267, -19.34573393334764, 79.91250970072555, -11.99687615132259], [-47.66302501262361, 24.698520631247018, -11.996876151322592, 242.36902742294194]],
  cut: 2.8
};

// Values no goat has — a typing slip, not an unusual animal. Outside these
// (or a result outside 3-120 kg) the formula gives no weight at all.
const PLAUSIBLE_CM = { hg: [40, 110], bl: [35, 110], h: [40, 110], rw: [5, 30], pg: [40, 130] };
const FORMULA_KG_RANGE = [3, 120];
// Per-PS multiplier set by admin for a PS whose tape reads consistently long
// or short. Normally 1.
const CORRECTION_RANGE = [0.7, 1.3];

// Raw formula weight in kg. m = { hg, bl, h, rw, pg } in cm.
function tapeFormulaWeight(m, sexVal, quality) {
  const male = String(sexVal).toLowerCase().startsWith('m') ? 1 : 0;
  const z = TAPE_CONST + TAPE_EXP.hg * Math.log(m.hg) + TAPE_EXP.bl * Math.log(m.bl)
          + TAPE_EXP.h * Math.log(m.h) + TAPE_EXP.rw * Math.log(m.rw) + TAPE_EXP.pg * Math.log(m.pg)
          + TAPE_MALE * male + (quality === '1st' ? TAPE_Q1ST : quality === '3rd' ? TAPE_Q3RD : 0);
  return Math.exp(z);
}

// How unusual the goat's proportions are (distance of four log ratios).
function tapeShapeDistance(m) {
  const r = [Math.log(m.bl / m.hg), Math.log(m.h / m.hg), Math.log(m.rw / m.hg), Math.log(m.pg / m.hg)]
    .map((v, i) => v - SHAPE_CHECK.mean[i]);
  let d = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) d += r[i] * SHAPE_CHECK.inv[i][j] * r[j];
  return Math.sqrt(d);
}

// The whole tape calculation for one goat. m = { hg, bl, h, rw, pg } in cm.
// Returns { kg, rawKg, outOfRange, oddShape, shapeDistance }:
//   kg         formula weight to 0.1 kg (after the PS correction), or null when
//              a reading is impossible / the result is outside 3-120 kg
//   outOfRange keys of readings outside PLAUSIBLE_CM (a typing slip to re-enter)
//   oddShape   true when the shape check says re-measure or weigh
function computeTapeWeight(m, sexVal, quality, correctionFactor) {
  const reading = { hg: +m.hg, bl: +m.bl, h: +m.h, rw: +m.rw, pg: +m.pg };
  const outOfRange = Object.keys(PLAUSIBLE_CM)
    .filter(k => !(reading[k] >= PLAUSIBLE_CM[k][0] && reading[k] <= PLAUSIBLE_CM[k][1]));
  const out = { kg: null, rawKg: null, outOfRange, oddShape: false, shapeDistance: null };
  if (outOfRange.length) return out;
  let cf = parseFloat(correctionFactor);
  if (!(cf >= CORRECTION_RANGE[0] && cf <= CORRECTION_RANGE[1])) cf = 1;
  out.rawKg = tapeFormulaWeight(reading, sexVal, quality);
  out.shapeDistance = tapeShapeDistance(reading);
  out.oddShape = out.shapeDistance > SHAPE_CHECK.cut;
  const kg = Math.round(out.rawKg * cf * 10) / 10;
  out.kg = (kg >= FORMULA_KG_RANGE[0] && kg <= FORMULA_KG_RANGE[1]) ? kg : null;
  return out;
}

// ─── Quality suggestion ───────────────────────────────────────────────
// A hint shown beside the grader's own pick — never used for the price. Rule
// from the Goat Quality Grade document: matches the grader on about 65% of
// 434 goats (always saying "2nd": 35%). Every fitted model on the tape did
// worse. `kg` is the scale weight when there is one, else the formula weight.
const MALE_FIRST_GRADE_MIN_KG = 19;
function suggestQualityFromTape(sexVal, teeth, kg) {
  if (!(kg > 0) || teeth === '' || teeth == null) return null;
  if (String(sexVal).toLowerCase().startsWith('m')) return kg >= MALE_FIRST_GRADE_MIN_KG ? '1st' : '2nd';
  return parseInt(teeth, 10) >= 6 ? '3rd' : '2nd';
}

// An optional manually-entered price (e.g. from a trader/expert at the camp),
// discounted by the exact same buffer as the rate card price, so the two are
// always comparable on equal terms. Returns null for a blank/invalid entry or
// an unknown buffer, so "nothing entered" is never confused with "discounts
// to 0" by a caller.
function computeDiscountedExpertPrice(expertPrice, buffer) {
  const p = parseFloat(expertPrice);
  if (isNaN(p) || buffer == null) return null;
  return Math.round(p * buffer);
}

// Full price quote for a goat, given the currently-synced rate card for its
// region. `castrated` only matters for male goats (see classify()'s
// appliesCastration) — pass null/undefined for females, it's simply ignored.
// rateCache shape: { [region]: { version, buffer, lines: { "category|quality": ratePerKg } } }
function computeQuote(rateCache, region, sexVal, teethStr, weight, quality, castrated) {
  const cat = classify(sexVal, teethStr, weight);
  if (!cat) return { eligible: false };
  const rc = rateCache[region];
  if (!rc) return { eligible: true, category: cat, noRateCard: true };
  let rate = rc.lines[cat.rateLookupKey + '|' + quality];
  if (rate == null) return { eligible: true, category: cat, noRateCard: true };
  if (cat.appliesCastration && !castrated) rate -= UNCASTRATED_DISCOUNT;
  if (cat.femaleDiscount) rate -= cat.femaleDiscount;
  const finalPrice = Math.round(parseFloat(weight) * rate * rc.buffer);
  return { eligible: true, category: cat, noRateCard: false, rate, buffer: rc.buffer, finalPrice };
}

// Works both as a plain <script> in the browser (exposes window.PricingLib)
// and as a Node module for tests (module.exports) — no build step needed.
const PricingLib = { classify, computeQuote, computeDiscountedExpertPrice,
  WEIGHT_MODEL_VERSION, tapeFormulaWeight, tapeShapeDistance, computeTapeWeight, suggestQualityFromTape,
  PLAUSIBLE_CM, SHAPE_CHECK, FORMULA_KG_RANGE, CORRECTION_RANGE,
  TAPE_PARAMS: { const: TAPE_CONST, exp: TAPE_EXP, male: TAPE_MALE, q1st: TAPE_Q1ST, q3rd: TAPE_Q3RD } };
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PricingLib;
} else {
  window.PricingLib = PricingLib;
}
