# Persistence and migration

Schema 2 in 2.0.2 accepts three more role keys (`lowerTraps`, `serratus`, `ql`). Older builds reject backups that explicitly use these keys. Original seed names determine IDs even after a label change. A hidden exercise remains available to historical entries.

IndexedDB holds exercise definitions, templates, workouts, measurements and key-value settings. The active workout also has a localStorage recovery copy. Do not change storage names during an upgrade.

- JSON schema 1 records without a profile migrate to p1. Schema 2 keeps p1 and p2. Shared exercise IDs and templates are independent of display names. Keep IDs stable.
- Active Duo entries contain byProfile.p1 and byProfile.p2 lanes. A skipped lane remains editable via Add back. It is excluded from progress and the finished workout. Solo entries have sets directly.
- Saved weights use kg, distance km and durations seconds. Date fields are epoch milliseconds. CSV uses local time to seconds. Use JSON for a full restore. A saved category on a historical entry preserves the original logging format.
- Optional exercise.muscles maps group IDs to 0 primary, 1 secondary or 2 stabilizer. Missing uses built-in defaults by ID. An empty object intentionally clears all roles. Optional increment is a positive number in the displayed weight unit, default 2.5. These fields are shared. Session notes belong to individual entries.
- Validate before replacing. Keep fixtures for both schemas. Test old categories, unknown exercises, invalid roles, missing fields and round-trip export. Changes in classification affect derived views only.
