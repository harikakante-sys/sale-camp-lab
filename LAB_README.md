# Sale Camp LAB

A separate test copy of the Sale Camp app. The live app is not touched by anything here.

**What is different from the live app**

| | Live app | LAB |
|---|---|---|
| Photos | 3 old angles | 2 standard photos (from behind, from above) through a live camera with an outline guide and a live blur/light check |
| Body condition score (BCS) | no | optional field, with a how-to guide |
| Weight formula | old combined model (v1) | Settings switch: **new** (Raj's 16 Dec 2026 model, default) or **old** (v1). Both are worked out and saved on every goat. |
| Quality | old AI photo call, weight hint shown | no suggestion shown to anyone on the goat form. The weight rule's guess is saved quietly, and admin sees it next to the grader's grade. |
| Admin | totals, CSVs | plus: a "guesses vs the grader" panel, guesses on each goat's page, extra CSV columns, and a Settings screen that explains both formulas and compares them on goats already recorded |
| Data | camps, households, goats, app_settings, ps_list, rate cards | its own copies: lab_camps, lab_households, lab_goats, lab_app_settings, lab_ps_list (test names only), lab_rate_cards and lab_rate_card_lines (a copy of today's rates) |
| Shared with the live app | | only the goat-photos storage folder (photos have unique names). The formula-comparison screen also READS the live goats, read-only, to compare formulas on real recorded goats. |

**Photo model on the phone (experimental):** after each standard photo the phone cuts out the goat, turns it into 768 numbers and makes a 1st/2nd/3rd guess from the photo alone. The guess, how sure it was and the numbers are saved with the goat; the guess is shown on the goat form (admin can hide it for blind tests, and each goat records whether it was shown). It never changes the grade or the price. Files: `photo_model.js`, `models/` (outline model 11 MB, image model 24 MB, grade model 0.3 MB), `vendor/ort/` (the engine, 14 MB). Runs about 1 second per photo on a desktop; a phone is slower.

**Honest status of the grade model:** trained on 494 of your old photos and tested on 195 December goats it had not seen, it matched the grader 44% of the time, no better than guessing (always saying 1st would match 63%). So treat its guesses as noise for now. What matters is the 768 numbers saved per photo: after about 100 goats with the new standard photos and BCS, a better grade model can be trained from them without needing the photos.

## One-time set-up

1. **Database:** Supabase > SQL Editor > New query > paste all of `migrate_lab_1.sql` > Run. It only adds things.
   It changes no live table. Check: Table Editor shows `lab_camps`, `lab_households`, `lab_goats` (empty), `lab_ps_list` (2 test names), `lab_rate_cards` (your regions) and `lab_app_settings` (1 row, `weight_formula` = new).
2. **Website:** create a new GitHub repo named `sale-camp-lab` (Public, like the live one), turn on Pages (Settings > Pages > main branch, root), and upload these files, keeping the folders:
   `index.html`, `pricing.js`, `service-worker.js`, `manifest.json`, `photo_model.js`, `weight_ens_calculator.js`, `ens_model_export.json`, `icons/` (3 pictures), `vendor/` (supabase-js.min.js and the `ort` folder), `models/` (3 files). GitHub's web upload accepts files up to 25 MB; the biggest is 23 MB.
   Do not upload: `tests/`, `tools/`, `*.sql`, `*.md`, `CLAUDE.md`.
3. **Open** `https://<your-github-name>.github.io/sale-camp-lab/` on your phone, on Wi-Fi, and add it to the home screen (orange LAB icon).
4. **Settings > unlock admin > "Download / test the model now"** (about 35 MB, once). It should say the model works and how long it took.

## What to try on your phone

1. Pick a lab tester name, start a camp called TEST, add a household and a goat.
2. Tap a photo box: the camera should open with a goat outline, a tip, and a live message. Take both photos.
3. Fill the goat form. Under **Formula weight** you should see the new formula's kg and, in grey, the old one's.
4. Settings > unlock admin (PIN) > **Weight formula** switch > save another goat: the price should follow the formula you chose.
5. Settings > "See both formulas and how they compare" shows the comparison on real recorded goats.
6. Take both photos: a TEST panel shows the model's guess for each photo (and the weight rule's) under the photos.
7. Admin dashboard: the "Guesses vs the grader" panel (also blind goats only); open a goat to see the guesses next to the grade.
8. Settings: switch "Show model guesses on the goat form" to Hide for a blind run (grade first, guess later).

## Things to know

- Delete test goats any time from the Supabase Table Editor (`lab_goats`, `lab_households`, `lab_camps`). To remove the lab completely: `drop table lab_goats, lab_households, lab_camps, lab_app_settings, lab_rate_card_lines, lab_rate_cards, lab_ps_list;`
- The lab and the live app share one web address (`github.io/<name>/`), so the lab uses its own storage names (`lab_...`) and its own offline cache (`sale-camp-lab-...`). Never change those back to the live names.
- If the live app is updated and cleans its offline cache, the lab may lose its offline copy until it is opened once with internet. Its data is not affected.
- `weight_ens_calculator.js` and `ens_model_export.json` are the OLD formula (v1). The lab needs them for the switch.

- To retrain the grade model later: `tools/train_grade_model.py` (reads the saved `photo_model_vec_5/6` numbers and the grader's grades, writes `models/grade_model.json`). Upload the new file; nothing else changes.
- The outline model (YOLO11, Ultralytics) is AGPL-3.0 licensed: fine for an internal pilot, but review before a wide rollout.
