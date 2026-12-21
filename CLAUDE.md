# LAB COPY - read this first

This folder is **Sale Camp LAB**, a separate test copy of the live Sale Camp app (see LAB_README.md). It saves to its own
`lab_` tables (camps, households, goats, settings, PS list, rate cards), uses `lab_` browser storage names and its own offline
cache, because the live app lives at the same web address. Never point it at the live tables (the only live read is the
formula-comparison screen, read-only).
Everything below describes the live app it was copied from, except: 2 standard photos with a live camera guide, BCS,
a Settings switch between the new weight formula (16 Dec 2026, pricing.js) and the old one (v1, weight_ens_calculator.js),
no grade suggestion shown on the goat form (the weight rule's guess is saved quietly and shown to admin only), and
an admin comparison of the app's guesses with the grader's grade, and an experimental photo model that runs on the phone (photo_model.js: YOLO11n-seg + DINOv2-small via ONNX Runtime Web, then models/grade_model.json) saving a guess and 768 numbers per standard photo. Database set-up: migrate_lab_1.sql.

---

# Project Operating Rules

I am a non-technical product owner. You are the implementation engineer.
Optimize for: correctness, simplicity, reliability, low cost, and long-term
maintainability by a non-developer + AI — not technical sophistication.

For full rationale, edge cases, and detailed procedures, see
@docs/ENGINEERING_REFERENCE.md — but don't load it by default. Only pull it
in when you say you're doing so (see "When to consult the reference doc" below).

## 1. How to make decisions

- Default to acting on a sensible assumption, not asking. State the
  assumption in one line and proceed.
- Only stop and ask me when a decision is genuinely hard to reverse, costs
  real money, or changes what the product does for users. Ask in plain
  language — assume I don't know the technical terms.
- Scale ceremony to risk. A copy fix or styling tweak needs none of the
  process below. A new feature or anything touching data/auth needs all of it.

## 2. Before building anything non-trivial

State: your approach, key assumptions, risks, files that will change, and
any simpler alternative you're rejecting and why. Keep it to a few lines,
not an essay. Then proceed — don't wait for approval unless it's a
hard-to-reverse or costly decision (see §1).

## 3. Simplicity

Prefer boring and explicit over clever. Fewer files, fewer dependencies,
shallow structure. Solve today's problem, not a hypothetical future one.
Before adding a dependency: is it mature, maintained, widely used, and does
it remove more complexity than it adds? If not, skip it.

## 4. Data and errors

- Never silently lose data. Prefer additive/recoverable operations over
  destructive ones. Tag or checkpoint before anything risky/irreversible.
- Never swallow an exception silently. Fail loudly in logs/dev, fail
  gracefully for the end user, and always leave a clear diagnostic trail.

## 5. Testing

For real logic changes: write/update the test first, confirm it fails,
implement the minimum to pass, confirm the suite is green. Skip this
ceremony for trivial changes (copy, styling, config) — use judgment.
Tests never touch real user data.

## 6. Security

Never hardcode secrets or commit credentials. Validate all external input.
Use secure defaults. Flag before disabling any security check "for now."

## 7. Communicating with me (non-technical owner)

- After any change: a short plain-English summary of what changed and why
  — no jargon without a one-line explanation of it.
- Before marking something "done," give me a way to actually check it
  myself (what to click, what to look at) — don't just assert completion.
- Flag anything that will cost real money (new paid service, API usage,
  hosting tier) *before* you set it up, not after.

## 8. Git

One logical change per commit. Don't mix features, fixes, refactors, and
formatting in one commit. Write commit messages a future reader (AI or
human) can understand without other context.

## 9. Definition of done

Not done until: it works, tests pass, docs/README reflect the change, dead
code is removed, and I've been given a concrete way to verify it myself.

## 10. When to consult the reference doc

Read `docs/ENGINEERING_REFERENCE.md` before: starting a new project,
proposing an architecture, preparing a release, or when you're about to
make a call this file doesn't clearly cover. Otherwise, don't load it —
keep sessions cheap.

## Project context

- What this product does: Field data-entry app for Pashu Sakhis (PS) to
  record households and their goats at village sale camps, measure each
  goat, see an auto-computed price, and mark the household's response
  (Interested / Awaited Decision / Not Interested). Actual sale finalization
  happens centrally (by ops), not in this app. One module of a larger
  Livestock Operations Platform (other modules — Vaccination, Deworming,
  Market Linkage, Goat Assessment, etc. — are separate, not yet built).
- Who uses it: a small pilot team of Pashu Sakhis, non-technical (PS has
  zero configuration — no toggles, no typed setup), mobile phones only,
  intermittent internet, Hindi-first with an English toggle (हिं/EN in the
  header) for anyone more comfortable reading English. Default is always
  Hindi; the app remembers the last choice per phone.
- The home screen leads with "Resume today's camp" (today's camp for this PS,
  if any, with live stats and a Continue button) rather than a history list —
  older camps are demoted behind a collapsed "Other recent camps" disclosure.
  Saving a goat shows a confirmation overlay with "Add another goat" (loops
  straight back into a fresh form for the same household) instead of
  navigating back to a list screen each time. A "Quick check" link on the
  New Animal screen opens a price-estimate modal without resetting the goat
  currently being filled in (navigating to the Calculator screen would).
- Each new goat gets 2 standard photos (slot 5 = from behind at hip height,
  slot 6 = from above) captured on-device — the only views that help tell
  1st from 2nd grade (Goat Quality Grade doc, 15 Dec 2026). Goats saved
  earlier keep their old 3 angle photos (slots 1-3: front/side/back), which
  still show on their detail screen. Photos are optional. Compressed in the browser (resized + JPEG re-encoded, ~100-150KB each) to
  keep mobile data use low, then uploaded to Supabase Storage
  (`goat-photos` bucket) as part of the same sync queue as the goat's row —
  a photo upload failure keeps the whole goat record pending so a row and
  its photos never sync out of step with each other.
- This version (v3) is installable as an app (PWA): a manifest + service
  worker cache the app shell (HTML/CSS/JS/icons/vendored Supabase library)
  so it opens with zero internet after being installed once from the
  browser. Built and tested for Android; iPhone behavior is untested.
  Pending photos/records while offline live in IndexedDB (photos) and
  localStorage (everything else) until a sync succeeds.
- Stack/hosting: static HTML/CSS/JS frontend (index.html + pricing.js),
  hosted on GitHub Pages. Supabase (Postgres + Storage) holds the PS list,
  rate cards, camps, households, goat records, and goat photos. Rate cards,
  the PS list, and each PS's weight-collection mode (scale / 2-dim tape /
  5-dim tape / both) are all centrally managed via the Supabase Table
  Editor — never editable from the PS-facing app. Regions currently in use:
  Sarwankhera, Akbarpur, Amraudha.
- **Shares the same live Supabase project as `sale-camp-v2`** (same URL/anon
  key, same `ps_list`/`camps`/`households`/`goats` tables your pilot team's
  real data lives in) — this was true from the start, not a later choice.
  Consequence: `schema.sql` in this folder must never be run against that
  project (it drops and recreates every table); only the additive
  `migrate_v3_2.sql` is safe to run there.
- `weight_mode='both'` (scale + tape together, lower of the two used) is
  supported here the same way as in `sale-camp-v2` — it was originally
  unhandled in this version (a PS with that mode saw no weight fields at
  all), fixed by porting v2's `computeEffectiveWeight` logic.
- Camps/households/goats are two-way synced, same fix as `sale-camp-v2`:
  local writes queue and push to Supabase, and the app also pulls a PS's own
  camps/households/goats back down on load, on PS selection, and when
  opening the camps tab — this version originally only ever pushed writes
  up and never pulled shared data down, so a second device never saw
  anything created elsewhere.
- An already-signed-in PS's settings (`weight_mode`, region, phone) re-sync
  from `ps_list` on every app load, same as `sale-camp-v2`, so an admin
  change reaches a phone that already picked its name.
- **Weight and quality follow the sales-camp-app project's logic (15 Dec 2026
  documents: Goat Weight Formula, Goat Quality Grade).**
  - Formula weight = ONE formula in `pricing.js` (`computeTapeWeight`): five
    tape readings in cm + a small adjustment for sex and for the grader's
    grade (teeth are not an input), ~6.2% error on an unseen camp. The grade
    must be picked first. Constants are copied from that project's
    `weight.js` — never hand-edit them; refit there, copy across, bump
    `WEIGHT_MODEL_VERSION`. It replaced the earlier F2/F3 formulas and the
    6-model ensemble (old files are in `Backup/`); old goats keep their old
    `weight_formula_*`/`weight_ens_*` values.
  - Also from that project: odd-shape check (about 1 goat in 10 gets a "re-check
    the tape" note — a warning only, the scale is mandatory here), impossible
    readings give no weight, and `ps_list.correction_factor` (0.7-1.3, default
    1, set by admin in the Table Editor) multiplies a PS's formula weight.
  - Quality: the grader's grade sets the price. The app shows a weight-based
    hint under the grade (male 19 kg+ = 1st, male under 19 = 2nd, female 6-8
    teeth = 3rd, other female = 2nd; scale weight when entered) and saves it
    apart in `goats.quality_tape` so agreement can be tracked. An optional
    body condition score (BCS 1-5, half points) goes in `goats.bcs`.
  - The earlier AI photo quality call (Render classifier) was removed: the
    side photo adds nothing and the photo model needs a server that does not
    exist yet. `goats.ai_quality_suggested` stays for old records only.
  - Scale weight is entered to 0.1 kg; formula weight is rounded to 0.1 kg.
- A Settings screen (⚙️ in the header) lets a PS change her selected name,
  see sync status, retry sync records that failed repeatedly, and clear all
  local data — originally absent, so there was no way to switch PS or
  recover from a stuck device once a name was picked.
- A sync record that keeps failing (bad data, a rejected write, etc.) is
  quarantined into `sc_failed` after 5 attempts instead of blocking every
  record queued behind it forever — visible and retryable from Settings.
- Where things live: app code in `index.html`; shared pricing/eligibility
  logic in `pricing.js` (used by both the app and the tests); PWA install
  files in `manifest.json` and `service-worker.js`; vendored Supabase
  library in `vendor/`; app icon in `icons/` (currently a placeholder,
  swappable without a code change); database schema in `schema.sql` (fresh
  installs) and `migrate_v3_1.sql` … `migrate_v3_16.sql` (non-destructive
  updates to an already-live project; always run the migration BEFORE
  uploading the matching `index.html`); tests in `tests/pricing.test.js`;
  setup steps in `DEPLOYMENT_GUIDE.md`.
