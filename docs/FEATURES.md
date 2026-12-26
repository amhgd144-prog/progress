# Shipped behavior

| Location | Expected behavior | Reference |
|---|---|---|
| Workout | Solo uses one profile. Duo shows separate sets, notes, timers and completion totals within each exercise. Shared templates stay reusable. | sheet.js, editor.js, core/duo.js |
| Add exercises | Choose Both or a name above Add exercises. After adding, selection returns to Both. | editor.js, store.js |
| Participant menu | Remove or replace for that person. The original lane stays recoverable via the exercise title → Add back until finishing. Skipped lanes contribute nothing. The title menu also manages the whole card. | editor.js |
| Set entry | Tap to type, drag right to increase and left to decrease unfinished weight or reps. One step per 18 CSS pixels. Default 2.5 display units or one rep. Edit exercise to change weight step. Swipe outside inputs for row deletion. | workout-controls.js |
| Last time | Latest five sessions for this person, including notes. Note icon indicates a note last time. Previous columns prefer matching template and compatible category. Expand extra sets and tap one to add an unchecked row. Templates stay unchanged. | workout-controls.js, core/sessions.js |
| Exercise arrow | Collapse or expand. Finishing every participating lane folds the card after a short delay. Expand to correct a set. | workout-controls.js |
| Progress → Exercises | Select exercise, person or both, range and metric. Inspect a point and open its session. | screens/progress.js |
| Progress → Muscles | Choose person, period and counting method. Tap either figure or ranked list for totals, six weekly bars, contributors and sessions. Tap a history row for the workout. | screens/muscles.js |
| Exercises → Create or Edit | Choose logging category including Weight + Time. Select a role then tap a region or list item. Tap again to clear. Changes reclassify both profiles’ history. | pickers.js |
| History | Log a past session or edit existing sets, notes and dates. Linked Duo timing can be changed together. | screens/history.js |
| Profile and Measure | Profile-specific settings, records, measurements, JSON restore and CSV interchange. Discarding an active workout requires confirmation. | screens/profile.js, screens/measure.js, io.js, sheet.js |

See DUO-1.8.md for precise import and timestamp behavior.
