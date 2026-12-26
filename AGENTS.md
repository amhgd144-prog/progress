# Working on Setlog Duo

For each completed update, run the checks below, review the diff, commit only the requested changes, and push to origin (amhgd144-prog/setlog-duo) unless the user asks to hold. Verify the remote commit and report any failed push. Never force-push or include personal exports.

Read README.md and docs/FEATURES.md. Identify the requested behavior, affected modules and tests before editing. Only implement the current request. Roadmap ideas need an explicit request. Preserve all unrelated features. Treat docs/upstream/, any older docs/dev/ files and DUO-1.8.md as historical material.

Work from setlog/ for runtime changes. The tracked root index.html, sw.js, manifest.webmanifest, js/, css/ and icons/ mirror the app for GitHub Pages. Synchronize changed runtime files in both locations and check parity before publishing. Keep prototypes outside both runtime trees. See docs/ROADMAP.md for the agreed artwork scope and approval point.

- Keep the app static, offline, private and mobile-first. Bundle assets locally. Keep vendor code intact and avoid new dependencies. Match existing themes, spacing, one-handed controls and English copy.
- Keep calculations in js/core, outside UI and persistence. Reuse existing helpers. Pass the profile ID explicitly. Never assume two profiles have the same exercises or number of sets.
- Preserve old JSON, CSV precision and active drafts. Review docs/DATA_MODEL.md before changing storage. Test old data and separate profiles.
- For behavior changes, update the feature reference, examples or formulas, regression tests and changelog together. For releases synchronize APP_VERSION and sw.js VERSION and cache every runtime file.
- Run npm test and the relevant browser checks in docs/TESTING.md. Report changes, untested paths and any assumptions. Never include user backups in distributions.
