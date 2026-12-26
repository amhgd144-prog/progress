# Setlog Duo 2.0.2

An offline workout tracker for one or two people sharing a phone. This fork builds on [Setlog](https://github.com/laurinlibossek/setlog). The static app lives in setlog/. No accounts, API, database server or build step. See LICENSE.

## Android and updates

1. Finish any open workout and export a JSON backup from Profile → Settings. Keep it private.
2. Keep the same site address. This repository tracks the Pages runtime at the root as well as the source in `setlog/`. When publishing manually, extract only the Pages archive into the published directory. Keep index.html and sw.js together. Never publish personal files.
3. Open your usual HTTPS address online in the same Chrome profile. Accept Update if offered. Close all Setlog windows and reopen. For a first install use Chrome → Add to Home screen → Install.
4. Check both profiles. Only restore JSON if needed, since restore replaces local data. Never clear site data to update.
5. Turn on airplane mode, close and reopen, then check History and Progress → Muscles before leaving home. Keep regular JSON backups. Phone and desktop data are separate.

For desktop testing run `node scripts/preview.mjs` and visit http://localhost:8080. This serves only `setlog/`. See [release checks](docs/TESTING.md) for the test commands. No npm install needed.

## Project guide

Start with AGENTS.md and docs/FEATURES.md. Read docs/ARCHITECTURE.md for module ownership, docs/DATA_MODEL.md for compatibility and docs/CALCULATIONS.md for scoring. See docs/TESTING.md, docs/CHANGELOG.md and docs/ROADMAP.md. DUO-1.8.md covers the prior release. docs/upstream/ contains historical reference material only.

## Starting a new session

The source of truth for runtime edits is `setlog/`. Tests and preview use it. Mirror runtime changes to the corresponding root paths for Pages. Keep this README separate from `setlog/README.md`. A local ZIP or generated text export can be stale. Check the working tree and remote before editing.

For the next artwork discussion, read the [artwork brief](docs/ROADMAP.md) and [component guide](docs/ARCHITECTURE.md). No personal export is needed. The current release has 210 built-ins and 30 muscle groups.

For a portable subset run `node scripts/context.mjs muscles > Setlog_Source.txt` from the project root. Substitute `workout` or `backup` for those topics. Regenerate after changes. The script prints selected files only. Keep the generated copy out of Git.
