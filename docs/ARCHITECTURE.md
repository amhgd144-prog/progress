# Architecture

Paths below are relative to setlog/js. app.js registers routes. ui.js provides navigation, dialogs and segments. lib.js wraps local Preact and HTM. CSS lives in ../css/app.css.

Workout tab → sheet.js → editor.js → store.js → db.js. Keep editable strings in drafts. core/duo.js extracts each participant at finish. store.js provides profile-filtered sessions to views. workout-controls.js owns interaction helpers.

Exercises → pickers.js → screens/muscles.js → anatomy.js. The SVG and list share group IDs. core/targets.js is a reviewed table keyed by stable seed IDs. core/muscles.js resolves overrides and aggregates sessions. Progress reads saved workouts and derives totals on demand. No duplicate analytics database.

io.js handles file operations. core/backup.js validates JSON before replacement. core/csv.js handles interchange. ../sw.js caches the static app. New runtime modules must be listed there.
