import { targets } from './targets.js';
export const groups = {
  upper: 'Upper chest',
  chest: 'Chest',
  serratus: 'Serratus anterior',
  front: 'Front delts',
  side: 'Side delts',
  rear: 'Rear delts',
  traps: 'Upper traps',
  lowerTraps: 'Lower traps',
  mid: 'Mid back',
  lats: 'Lats',
  spine: 'Spinal erectors',
  ql: 'Quadratus lumborum',
  cuff: 'Rotator cuff',
  biceps: 'Biceps',
  brach: 'Brachialis / brachioradialis',
  triceps: 'Triceps',
  flex: 'Wrist flexors',
  ext: 'Wrist extensors',
  grip: 'Grip / finger flexors',
  abs: 'Abs',
  oblique: 'Obliques',
  hip: 'Hip flexors',
  glutes: 'Gluteus maximus',
  outer: 'Hip abductors',
  inner: 'Adductors',
  quads: 'Quadriceps',
  hams: 'Hamstrings',
  calf: 'Gastrocnemius',
  soleus: 'Soleus',
  shin: 'Tibialis anterior',
};
export const roles = ['Primary', 'Secondary', 'Stabilizer'];
export function mapping(ex) {
  if (ex?.muscles) return { ...ex.muscles };
  const m = {};
  if (Object.hasOwn(targets, ex?.id))
    targets[ex.id].forEach((list, i) => {
      if (list) for (const k of list.split(',')) m[k] = i;
    });
  return m;
}
export function totals(workouts, exercises, since, until = Infinity, factor = 0.5) {
  const result = Object.fromEntries(
    Object.keys(groups).map((k) => [k, { counts: [0, 0, 0], weighted: 0, rows: [] }]),
  );
  const missing = new Set();
  for (const w of workouts) {
    if (w.startedAt < since || w.startedAt >= until) continue;
    for (const e of w.exercises) {
      const sets = e.sets.filter((s) => s.type !== 'warmup');
      if (!sets.length) continue;
      const ex = exercises.get(e.exerciseId),
        m = mapping(ex);
      if (!Object.keys(m).length) missing.add(e.exerciseId);
      for (const [k, r] of Object.entries(m)) {
        if (!result[k] || !roles[r]) continue;
        const a = result[k];
        a.counts[r] += sets.length;
        a.weighted += sets.length * [1, factor, 0][r];
        a.rows.push({ w, ex, e, sets, r });
      }
    }
  }
  return { result, missing };
}
