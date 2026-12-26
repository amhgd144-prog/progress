# Release checks

Restore a 2.0.1 catalog and verify the renamed Y-raise retains its ID. Check lower traps, serratus anterior and quadratus lumborum in both the editor and Progress. Confirm the Kelso shrug shows lower traps as secondary. Check a hidden legacy movement still appears in history after re-export.

For catalog upgrades, check an empty install and a schema 2 restore with a custom Reverse Crunch. Verify the custom ID survives, then check a different logging category stays separate. In Exercises, edit Kelso Shrug (T-Bar) and verify Mid back is primary and Grip is stabilizing. Reopen offline and find Supported Split Squat (Dumbbell).

Run npm test on Node 20+. Tests cover core calculations, seed coverage, CSV, backup migration, profiles and offline asset inventory. Browser checks require a separate test profile and sample data.

1. Serve with node scripts/preview.mjs. Open localhost:8080. Use a mobile viewport and verify light and dark themes.
2. Restore a test schema 1 file then a schema 2 file. Verify profiles, exact dates, notes and timed sets after export and restore. Reject damaged input without replacing records.
3. Log four bench sets and a note for one person. Restart from a two-set template. Check extra rows, previous note, history and partner isolation. Add one extra. Verify the template stays unchanged.
4. Drag weight and reps in both directions, type a decimal, scroll vertically, then try row deletion outside the field. Add, replace and remove for one person. Restore through Add back. Check independent timers, folding, progress and cancel discard.
5. Use the example in CALCULATIONS.md. Switch profile, open a muscle, open the workout, edit its date. Assign a custom movement, clear it, and check old session totals.
6. After the service worker activates, reload offline with a Duo session in progress. Check draft recovery, muscle views and completion. Repeat after updating from the prior release at the same URL.
