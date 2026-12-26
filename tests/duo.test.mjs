// Unit tests for Setlog Duo Mode (core logic, migration, isolation, timers,
// backups, Strong CSV, skipping, offline SW cache). Run via `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../setlog/js/core/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'setlog');
const read = (p) => fs.readFileSync(p, 'utf8');
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

const bench = core.SEED_EXERCISES.find((e) => e.name === 'Bench Press (Barbell)');
const pullupWeighted = core.SEED_EXERCISES.find((e) => e.name === 'Pull Up (Weighted)');
const exById = new Map(core.SEED_EXERCISES.map((e) => [e.id, e]));
const findExercise = (name) => core.SEED_EXERCISES.find((e) => e.name.toLowerCase() === name.toLowerCase()) || null;

// ---------- 1. Solo Mode regression ----------
test('solo mode regression: legacy active workout normalizes and default CSV keeps Strong format', () => {
  const legacyActive = {
    id: 'a1',
    name: 'Push',
    startedAt: 1000,
    exercises: [{ id: 'e1', exerciseId: bench.id, sets: [{ id: 's1', type: 'normal', w: '80', r: '8', done: true }] }],
    rest: { start: 1000, end: 91000, total: 90, label: bench.name },
  };
  const norm = core.normalizeActiveDraft(legacyActive);
  assert.equal(norm.mode, 'solo');
  assert.equal(norm.profileId, 'p1');
  assert.equal(norm.rest.total, 90);
  assert.equal(core.isDuoActive(norm), false);
  assert.equal(core.activeRestFor(norm, 'p1').total, 90);
  assert.equal(core.activeRestFor(norm, 'p2'), null);

  const w = {
    id: 'w1',
    name: 'Push',
    startedAt: Date.UTC(2026, 9, 1, 16, 0, 0),
    endedAt: Date.UTC(2026, 9, 1, 17, 0, 0),
    exercises: [{ id: 'e1', exerciseId: bench.id, sets: [{ id: 's1', type: 'normal', w: 80, r: 8 }] }],
  };
  const csv = core.exportCSV({ workouts: [w], exercises: exById });
  assert.ok(csv.startsWith('Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n'));
});

// ---------- 2. Database migration (safe & idempotent) ----------
test('migration assigns legacy records to p1, inherits name, and is repeatable/idempotent', () => {
  const legacy = {
    exercises: core.SEED_EXERCISES.slice(0, 3),
    workouts: [
      { id: 'old-w', name: 'Push', startedAt: 1000, endedAt: 4000, exercises: [] },
      { id: 'p2-w', profileId: 'p2', name: 'Pull', startedAt: 2000, endedAt: 5000, exercises: [] },
    ],
    templates: [{ id: 't1', name: 'Shared', exercises: [] }],
    measurements: [
      { id: 'old-m', type: 'bodyweight', value: 80, at: 1000 },
      { id: 'p2-m', profileId: 'p2', type: 'bodyweight', value: 62, at: 2000 },
    ],
    kv: {
      profile: { name: 'Alex' },
      meta: { lastBackupAt: 12345 },
      active: { id: 'act1', name: 'Running', startedAt: 3000, exercises: [] },
    },
  };

  const pass1 = core.migrateDataForDuo(legacy);
  assert.equal(pass1.changed, true);
  assert.equal(pass1.workoutsMigrated, 1);
  assert.equal(pass1.measurementsMigrated, 1);
  assert.equal(pass1.activeMigrated, true);
  assert.equal(pass1.data.workouts.find((w) => w.id === 'old-w').profileId, 'p1');
  assert.equal(pass1.data.workouts.find((w) => w.id === 'p2-w').profileId, 'p2');
  assert.equal(pass1.data.measurements.find((m) => m.id === 'old-m').profileId, 'p1');
  assert.equal(pass1.data.measurements.find((m) => m.id === 'p2-m').profileId, 'p2');
  assert.equal(pass1.data.kv.profiles[0].name, 'Alex');
  assert.equal(pass1.data.kv.profiles[1].name, 'Partner');
  assert.equal(pass1.data.kv.meta.lastBackupAt, 12345);
  assert.equal(pass1.data.kv.meta.duoMigrated, 1);
  assert.equal(pass1.data.kv.active.mode, 'solo');
  assert.equal(pass1.data.kv.active.profileId, 'p1');

  // second pass produces zero changes (idempotent)
  const pass2 = core.migrateDataForDuo(pass1.data);
  assert.equal(pass2.changed, false);
  assert.equal(pass2.workoutsMigrated, 0);
  assert.equal(pass2.measurementsMigrated, 0);
  assert.equal(pass2.activeMigrated, false);
});

// ---------- 3. Independent logging & unit conversion in Duo lanes ----------
test('duo lanes keep independent weights, reps, set counts, types, notes and convert units separately', () => {
  const duo = core.normalizeActiveDraft({
    id: 'duo-1',
    mode: 'duo',
    name: 'Push',
    startedAt: 1000,
    exercises: [
      {
        id: 'entry-1',
        exerciseId: bench.id,
        byProfile: {
          p1: {
            skipped: false,
            notes: 'Pause bottom',
            showNotes: true,
            sets: [
              { id: 'p1-s1', type: 'warmup', w: '60', r: '8', d: '', t: '', done: true },
              { id: 'p1-s2', type: 'normal', w: '100', r: '5', d: '', t: '', done: true },
            ],
          },
          p2: {
            skipped: false,
            notes: 'Close grip',
            showNotes: true,
            sets: [
              { id: 'p2-s1', type: 'normal', w: '50', r: '10', d: '', t: '', done: false },
              { id: 'p2-s2', type: 'drop', w: '40', r: '12', d: '', t: '', done: false },
              { id: 'p2-s3', type: 'failure', w: '30', r: '15', d: '', t: '', done: false },
            ],
          },
        },
      },
    ],
    rests: { p1: null, p2: null },
  });

  core.convertDraftUnits(duo, { unit: 'kg', distUnit: 'km' }, { unit: 'lb', distUnit: 'km' });
  assert.equal(duo.exercises[0].byProfile.p1.sets[1].w, '220.5');
  assert.equal(duo.exercises[0].byProfile.p2.sets[0].w, '110.2');
  assert.equal(duo.exercises[0].byProfile.p1.sets.length, 2);
  assert.equal(duo.exercises[0].byProfile.p2.sets.length, 3);
  assert.equal(duo.exercises[0].byProfile.p1.notes, 'Pause bottom');
  assert.equal(duo.exercises[0].byProfile.p2.notes, 'Close grip');
  assert.equal(duo.exercises[0].byProfile.p2.sets[1].type, 'drop');
  assert.equal(duo.exercises[0].byProfile.p2.sets[2].type, 'failure');
});

// ---------- 4. Simultaneous rest timers ----------
test('duo rest timers are independent and simultaneous', () => {
  const duo = core.normalizeActiveDraft({
    id: 'duo-t',
    mode: 'duo',
    name: 'Pull',
    startedAt: 0,
    exercises: [],
    rests: {
      p1: { start: 0, end: 90000, total: 90, label: 'Deadlift' },
      p2: { start: 10000, end: 130000, total: 120, label: 'Row' },
    },
  });
  assert.equal(core.hasAnyRunningRest(duo), true);
  assert.equal(core.activeRestFor(duo, 'p1').label, 'Deadlift');
  assert.equal(core.activeRestFor(duo, 'p2').label, 'Row');

  // expiring p1 leaves p2 running
  duo.rests.p1 = null;
  assert.equal(core.hasAnyRunningRest(duo), true);
  assert.equal(core.activeRestFor(duo, 'p1'), null);
  assert.equal(core.activeRestFor(duo, 'p2').end, 130000);

  duo.rests.p2 = null;
  assert.equal(core.hasAnyRunningRest(duo), false);
});

// ---------- 5. Independent PRs, stats, previous values & bodyweight ----------
test('stats, PRs, previous sets and bodyweight calculations never cross-contaminate profiles', () => {
  const allWorkouts = [
    {
      id: 'w-p1-1', profileId: 'p1', name: 'Push', startedAt: 1000, endedAt: 4000,
      exercises: [{ id: 'e1', exerciseId: bench.id, sets: [{ id: 's1', type: 'normal', w: 120, r: 5 }] }],
    },
    {
      id: 'w-p2-1', profileId: 'p2', name: 'Push', startedAt: 1000, endedAt: 4000,
      exercises: [{ id: 'e2', exerciseId: bench.id, sets: [{ id: 's2', type: 'normal', w: 50, r: 8 }] }],
    },
    {
      id: 'w-p2-2', profileId: 'p2', name: 'Push', startedAt: 5000, endedAt: 8000,
      exercises: [{ id: 'e3', exerciseId: bench.id, sets: [{ id: 's3', type: 'normal', w: 55, r: 8 }] }],
    },
  ];

  const p1Stats = core.buildStats(core.filterByProfile(allWorkouts, 'p1'), exById, 'epley');
  const p2Stats = core.buildStats(core.filterByProfile(allWorkouts, 'p2'), exById, 'epley');

  assert.equal(core.previousSetsFrom(p1Stats.byExercise.get(bench.id))[0].w, 120);
  assert.equal(core.previousSetsFrom(p2Stats.byExercise.get(bench.id))[0].w, 55);
  assert.equal(p1Stats.prsByWorkout.get('w-p1-1'), undefined);
  assert.ok(p2Stats.prsByWorkout.get('w-p2-2').length >= 1, 'p2 55kg must be a PR even though p1 lifted 120kg');

  // bodyweight isolation for weighted bodyweight volume
  const ms = [
    { id: 'm1', profileId: 'p1', type: 'bodyweight', value: 90, at: 500 },
    { id: 'm2', profileId: 'p2', type: 'bodyweight', value: 60, at: 500 },
  ];
  assert.equal(core.bodyweightFrom(core.filterByProfile(ms, 'p1'), 1000), 90);
  assert.equal(core.bodyweightFrom(core.filterByProfile(ms, 'p2'), 1000), 60);
  core.configureCalc({
    bwWeighted: true,
    bodyweightAt: (at) => core.bodyweightFrom(core.filterByProfile(ms, 'p2'), at),
  });
  assert.equal(core.setVolume({ w: 10, r: 5 }, pullupWeighted.category, 1000), 350);
  core.configureCalc({ bwWeighted: false, bodyweightAt: () => null });
});

// ---------- 6. Recovery after refresh ----------
test('normalizeActiveDraft recovers partial duo drafts safely without losing sets or timers', () => {
  const partial = {
    id: 'duo-rec',
    mode: 'duo',
    name: 'Legs',
    startedAt: 100,
    exercises: [
      {
        id: 'ex-1',
        exerciseId: bench.id,
        byProfile: {
          p1: { sets: [{ id: 'a', type: 'normal', w: '90', r: '5', done: true }] },
        },
      },
    ],
    rests: { p1: { start: 100, end: 60100, total: 60, label: 'Bench' } },
  };
  const recovered = core.normalizeActiveDraft(partial);
  assert.deepEqual(recovered.profileIds, ['p1', 'p2']);
  assert.equal(recovered.exercises[0].byProfile.p1.sets[0].w, '90');
  assert.deepEqual(recovered.exercises[0].byProfile.p2.sets, []);
  assert.equal(recovered.rests.p1.total, 60);
  assert.equal(recovered.rests.p2, null);
});

// ---------- 7. Backup & restore (v1 -> v2 and v2 round-trip) ----------
test('backups accept legacy v1 into p1 and round-trip v2 with both profiles intact', () => {
  const v1 = JSON.stringify({
    app: 'setlog',
    schema: 1,
    appVersion: '1.6.0',
    exportedAt: '2026-10-14T10:00:00.000Z',
    data: {
      exercises: [],
      workouts: [{ id: 'legacy-1', name: 'Old', startedAt: 1000, endedAt: 2000, exercises: [] }],
      templates: [],
      measurements: [{ id: 'lm-1', type: 'bodyweight', value: 78, at: 1000 }],
      kv: { profile: { name: 'Sam' } },
    },
  });
  const parsedV1 = core.parseBackup(v1, core.SEED_EXERCISES);
  assert.equal(parsedV1.data.workouts[0].profileId, 'p1');
  assert.equal(parsedV1.data.measurements[0].profileId, 'p1');
  assert.equal(parsedV1.data.kv.profiles[0].name, 'Sam');

  const v2Raw = core.makeBackup({
    exercises: core.SEED_EXERCISES.slice(0, 2),
    workouts: [
      { id: 'w1', profileId: 'p1', duoGroupId: 'g1', name: 'Push', startedAt: 1, endedAt: 2, exercises: [] },
      { id: 'w2', profileId: 'p2', duoGroupId: 'g1', name: 'Push', startedAt: 1, endedAt: 2, exercises: [] },
    ],
    templates: [{ id: 't1', name: 'Push', exercises: [] }],
    measurements: [
      { id: 'm1', profileId: 'p1', type: 'bodyweight', value: 82, at: 1 },
      { id: 'm2', profileId: 'p2', type: 'bodyweight', value: 64, at: 1 },
    ],
    kv: {
      profiles: [{ id: 'p1', name: 'Alex', color: '#2a78d6' }, { id: 'p2', name: 'Jordan', color: '#1f9d55' }],
      activeProfile: 'p2',
      meta: {},
    },
  }, '1.7.0', new Date('2026-12-01T10:00:00.000Z'));

  const parsedJson = JSON.parse(v2Raw);
  assert.equal(parsedJson.schema, 2);
  const back = core.parseBackup(v2Raw, core.SEED_EXERCISES);
  assert.equal(back.data.kv.profiles[0].name, 'Alex');
  assert.equal(back.data.kv.profiles[1].name, 'Jordan');
  assert.equal(back.data.kv.profiles[1].color, '#1f9d55');
  assert.equal(back.data.kv.activeProfile, 'p2');
  assert.equal(core.filterByProfile(back.data.workouts, 'p1').length, 1);
  assert.equal(core.filterByProfile(back.data.workouts, 'p2').length, 1);
});

// ---------- 8. Strong CSV import/export per profile ----------
test('Strong CSV imports same-timestamp workouts into p1 and p2 without ID collisions', () => {
  const csvText = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-10-10 18:00:00,"Push",50m,"Bench Press (Barbell)",1,80,8,0,0,"","",
`;
  const r1 = core.parseStrongCSV(csvText, { weightUnit: 'kg', findExercise, profileId: 'p1', workouts: [] });
  const r2 = core.parseStrongCSV(csvText, { weightUnit: 'kg', findExercise, profileId: 'p2', workouts: [] });
  assert.equal(r1.workouts[0].profileId, 'p1');
  assert.equal(r2.workouts[0].profileId, 'p2');
  assert.notEqual(r1.workouts[0].id, r2.workouts[0].id);

  const combined = core.exportCSV({
    workouts: [...r1.workouts, ...r2.workouts],
    exercises: exById,
    includeProfile: true,
    profileNames: { p1: 'Alex', p2: 'Jordan' },
  });
  assert.ok(combined.startsWith('Profile,Date,Workout Name,'));
  assert.match(combined, /\nAlex,/);
  assert.match(combined, /\nJordan,/);
});

// ---------- 9. Independent skipping and extra sets ----------
test('skipping an exercise for one person keeps the other person sets and excludes skipped lane on finish', () => {
  const duo = core.normalizeActiveDraft({
    id: 'duo-skip',
    mode: 'duo',
    name: 'Full',
    startedAt: 0,
    exercises: [
      {
        id: 'e1',
        exerciseId: bench.id,
        byProfile: {
          p1: { skipped: true, notes: '', sets: [{ id: 's1', type: 'normal', w: '100', r: '5', done: true }] },
          p2: {
            skipped: false,
            notes: '',
            sets: [
              { id: 's2', type: 'normal', w: '40', r: '10', done: true },
              { id: 's3', type: 'normal', w: '40', r: '10', done: true },
              { id: 's4', type: 'normal', w: '40', r: '8', done: false },
            ],
          },
        },
      },
    ],
    rests: { p1: null, p2: null },
  });

  assert.equal(core.duoEntryHasCompletedSets(duo.exercises[0], 'p1'), true);
  const prog = core.countActiveProgress(duo);
  assert.equal(prog.byProfile.p1.done, 0);
  assert.equal(prog.byProfile.p2.done, 2);
  assert.equal(prog.byProfile.p2.typed, 1);

  const d1 = core.extractProfileWorkoutDraft(duo, 'p1');
  const d2 = core.extractProfileWorkoutDraft(duo, 'p2');
  assert.equal(d1.exercises.length, 0);
  assert.equal(d2.exercises.length, 1);
  assert.equal(d2.exercises[0].sets.length, 3);
});

// ---------- 10. Offline SW cache & version sync ----------
test('service worker caches core/duo.js, matches APP_VERSION, and keeps core/duo.js browser-free', () => {
  const sw = read(path.join(APP, 'sw.js'));
  const store = read(path.join(APP, 'js/store.js'));
  const swVer = /const VERSION = 'setlog-v([^']+)';/.exec(sw)?.[1];
  const appVer = /export const APP_VERSION = '([^']+)';/.exec(store)?.[1];
  assert.equal(swVer, '2.0.2');
  assert.equal(swVer, appVer);
  assert.ok(sw.includes("'./js/core/duo.js'"));
  const duoSrc = stripComments(read(path.join(APP, 'js/core/duo.js')));
  assert.equal(duoSrc.match(/\b(window|document|localStorage|sessionStorage|navigator|location|indexedDB|fetch|XMLHttpRequest)\b/), null);
});
