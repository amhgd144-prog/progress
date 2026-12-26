# Architecture

Paths below are relative to setlog/js. app.js registers routes. ui.js provides navigation, dialogs and segments. lib.js wraps local Preact and HTM. CSS lives in ../css/app.css.

Workout tab → sheet.js → editor.js → store.js → db.js. Keep editable strings in drafts. core/duo.js extracts each participant at finish. store.js provides profile-filtered sessions to views. workout-controls.js owns interaction helpers.

Exercises → pickers.js → screens/muscles.js → anatomy.js. The SVG and list share group IDs. core/targets.js is a reviewed table keyed by stable seed IDs. core/muscles.js resolves overrides and aggregates sessions. Progress reads saved workouts and derives totals on demand. No duplicate analytics database.

## Shared muscle map

`screens/progress.js` opens `Muscles` in `screens/muscles.js`. The exercise editor in `pickers.js` uses `MusclePicker` from the same module. Both pass color and selection callbacks to `Body` in `anatomy.js`. It mirrors SVG paths, uses `data-muscle` on clickable regions and leaves decorative contours transparent to pointer events. A group may have several paths. Both sides use the same key.

Keep `core/muscles.js` group IDs stable across paths, list controls, `core/targets.js` and backup validation. See `../css/app.css` for `.anatomy`, `.mus` and `.mrow`. The current two figures each take 48% of the row with a 340px SVG height cap. See `tests/muscles.test.mjs` for scoring and catalog tests. Browser checks cover rendering.

## Persistence and delivery

io.js handles file operations. core/backup.js validates JSON before replacement. core/csv.js handles interchange. core/seed.js supplies stable IDs and label refresh rules used during startup and restore. ../sw.js caches the static app. List every new runtime file there and mirror it at the corresponding repository root path.
