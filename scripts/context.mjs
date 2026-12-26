// Export a focused text handoff without binaries, vendor code or user data.
import { readFileSync } from 'node:fs';
const scopes = {
  muscles: ['core/muscles', 'core/targets', 'anatomy', 'screens/muscles', 'pickers'],
  workout: ['workout-controls', 'editor', 'sheet', 'core/drafts', 'core/duo'],
  backup: ['io', 'core/backup', 'core/duo', 'core/csv', 'db'],
};
const scope = process.argv[2];
if (!Object.hasOwn(scopes, scope)) throw Error('Choose muscles, workout or backup');
for (const path of [
  'AGENTS.md',
  'README.md',
  'docs/FEATURES.md',
  'docs/ARCHITECTURE.md',
  'docs/DATA_MODEL.md',
  'docs/CALCULATIONS.md',
  'docs/TESTING.md',
  ...(scope === 'muscles' ? ['docs/ROADMAP.md'] : []),
  ...scopes[scope].map((x) => 'setlog/js/' + x + '.js'),
]) {
  console.log('===== ' + path + ' =====');
  console.log(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
}
