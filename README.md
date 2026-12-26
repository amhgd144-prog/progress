# Setlog Duo 2.0.2

An offline workout tracker for one or two people sharing a phone. This fork builds on [Setlog](https://github.com/laurinlibossek/setlog). The static app lives in setlog/. No accounts, API, database server or build step. See LICENSE.

## Android and updates

1. Finish any open workout and export a JSON backup from Profile → Settings. Keep it private.
2. For a site publishing from the repository root, extract the Pages archive and upload its contents to that root. Keep index.html and sw.js together. If your workflow publishes setlog/, update that directory from Source instead.
3. Open your usual HTTPS address online in the same Chrome profile. Accept Update if offered. Close all Setlog windows and reopen. For a first install use Chrome → Add to Home screen → Install.
4. Check both profiles. Only restore JSON if needed, since restore replaces local data. Never clear site data to update.
5. Turn on airplane mode, close and reopen, then check History and Progress → Muscles before leaving home. Keep regular JSON backups. Phone and desktop data are separate.

For desktop testing serve setlog/ on localhost, e.g. run node scripts/preview.mjs and visit http://localhost:8080. Node 20+ runs tests with npm test. No npm install needed.

## Project guide

Start with AGENTS.md and docs/FEATURES.md. Read docs/ARCHITECTURE.md for module ownership, docs/DATA_MODEL.md for compatibility and docs/CALCULATIONS.md for scoring. See docs/TESTING.md, docs/CHANGELOG.md and docs/ROADMAP.md. DUO-1.8.md covers the prior release. docs/upstream/ contains historical reference material only.

For a focused AI handoff run node scripts/context.mjs muscles > Setlog_Source.txt from the project root. Substitute workout or backup as needed. This exports a subset. Use the full Source archive for broader changes.
