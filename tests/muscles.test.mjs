import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_EXERCISES } from '../setlog/js/core/seed.js';
import { targets } from '../setlog/js/core/targets.js';
import { groups, mapping, totals } from '../setlog/js/core/muscles.js';
import { makeBackup, parseBackup } from '../setlog/js/core/backup.js';

test('every seed has a reviewed entry and every muscle has exactly one role per exercise', () => {
  assert.deepEqual(Object.keys(targets).sort(), SEED_EXERCISES.map((x) => x.id).sort());
  assert.deepEqual(
    Object.keys(targets)
      .filter((k) => !targets[k].length)
      .sort(),
    ['x-stretching', 'x-warm-up', 'x-yoga'],
  );
  for (const [id, lists] of Object.entries(targets)) {
    const keys = lists.flatMap((s) => s.split(','));
    assert.equal(keys.length, new Set(keys).size, id);
    assert.ok(
      keys.every((k) => Object.hasOwn(groups, k)),
      id,
    );
    assert.ok(lists.length <= 3);
  }
});

const ex = { id: 'x-bench-press-barbell', category: 'barbell', name: 'Bench' };
const db = new Map([[ex.id, ex]]);
const session = {
  startedAt: 100,
  exercises: [{ exerciseId: ex.id, sets: [{ type: 'warmup' }, { type: 'normal' }, { type: 'drop' }] }],
};
test('period boundaries, working sets, fractional secondary sets and stabilizer exclusions', () => {
  const { result: r } = totals([session, { ...session, startedAt: 200 }], db, 100, 200);
  assert.equal(r.chest.weighted, 2);
  assert.deepEqual(r.triceps.counts, [0, 2, 0]);
  assert.equal(r.triceps.weighted, 1);
  assert.equal(r.cuff.weighted, 0);
  assert.equal(r.cuff.counts[2], 2);
  assert.equal(totals([session], db, 0, 200, 0.25).result.triceps.weighted, 0.5);
  assert.equal(totals([session], db, 101).result.chest.weighted, 0);
});
test('reassignment reclassifies history without rewriting it, including explicit clear', () => {
  const copy = structuredClone(session);
  const catalog = new Map([[ex.id, { ...ex, muscles: { triceps: 0 } }]]);
  assert.equal(totals([session], catalog, 0).result.triceps.weighted, 2);
  catalog.get(ex.id).muscles = {};
  assert.ok(totals([session], catalog, 0).missing.has(ex.id));
  assert.deepEqual(session, copy);
});
test('old defaults and custom roles survive JSON restore', () => {
  const restore = (row) =>
    parseBackup(makeBackup({ exercises: [row], workouts: [] }, '2.0.0')).data.exercises[0];
  assert.equal(mapping(restore(ex)).chest, 0);
  const custom = { ...ex, id: 'custom', muscles: { abs: 2, front: 1, side: 0 }, increment: 1.25 };
  assert.deepEqual(restore(custom), custom);
  assert.throws(() => restore({ ...ex, muscles: { abs: 8 } }));
  assert.throws(() => restore({ ...ex, increment: -1 }));
});
