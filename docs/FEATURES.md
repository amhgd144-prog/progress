# Shipped behavior

In 2.0.2 the muscle map and list cover 30 groups. Quadratus lumborum is a deep muscle shown approximately on the lower back. Use Exercises → More options → Show hidden exercises to review retired entries. Hiding keeps their workout records and IDs intact.

Front and back are shown together. Tapping either side selects the same group. Upper chest and Chest are separate. Mid back is a back group. Other chest contours have no separate statistics. The map uses native SVG titles and click targets. Dedicated hold identification, zoom and pan are pending.

The overview supports Weighted, Direct, Indirect and Stabilizer counts over 7, 14, 30 or 90 days or all time. Detail always shows six weekly **weighted** bars, regardless of overview metric and period. See [calculation rules](CALCULATIONS.md).

Upgrades refresh original built-in labels while retaining user-edited names and muscle overrides. Both the original and current labels of the 2.0.1 additions are recognized when checking for matching custom exercises.

The 210 built-ins include bilateral and unilateral H-rows, chest-supported T-bar rows, Kelso shrugs, machine wrist curls, timed holds and carries. A supported split squat uses hand support with both feet on the floor. A weighted reverse crunch assumes a pelvic curl with a load held between the legs.

For the 20 additions in 2.0.1, upgrade and restore skip a new built-in when a custom exercise has the same normalized name and logging category. Case, punctuation separators and spacing are ignored. Different names or formats can still appear separately. A built-in referenced by a restored workout or template is always supplied. Existing custom records keep their IDs and assignments, including explicit clears.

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
