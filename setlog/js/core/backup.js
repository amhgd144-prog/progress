// Backup files: everything in the app as one JSON file, and reading it back.
import { groups } from './muscles.js';
import { missingSeeds, refreshSeedNames } from './seed.js';
import { migrateDataForDuo } from './duo.js';

/** A backup file's text. `data` = { exercises, workouts, templates, measurements, kv }. */
export function makeBackup(data, appVersion, now = new Date()) {
  return JSON.stringify({
    app: 'setlog', schema: 2, appVersion, exportedAt: now.toISOString(), data,
  });
}

/** An error with an English message (a translation key) and its {placeholders}. */
function fail(message, vars) {
  const e = new Error(message);
  if (vars) e.vars = vars;
  return e;
}

/** Read a backup file. The built-in `seedExercises` are added back if the backup predates them. */
export function parseBackup(text, seedExercises = []) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { throw fail('This file isn’t valid JSON.'); }
  if (!obj || obj.app !== 'setlog' || !obj.data) throw fail('This isn’t a Setlog backup file.');
  const d = obj.data;
  const bad = part => { throw fail('The backup is damaged ({part}).', { part }); };
  if (![1,2].includes(obj.schema ?? 1)) throw new Error('Unsupported backup version. Update Setlog before restoring.');
  const object = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!object(d) || (d.kv != null && !object(d.kv))) bad('data');
  for (const k of ['exercises', 'workouts', 'templates', 'measurements']) {
    if (d[k] !== undefined && !Array.isArray(d[k])) throw fail('The backup is damaged ({part}).', { part: k });
  }
  if (!Array.isArray(d.workouts)) bad('workouts');
  for (const key of ['exercises','workouts','templates','measurements']) {
    const seen = new Set();
    for (const row of d[key] || []) {
      if (!object(row) || typeof row.id !== 'string' || !row.id || seen.has(row.id)) bad(key);
      seen.add(row.id);
      if (row.profileId != null && !['p1','p2'].includes(row.profileId)) bad('profile');
      if (key === 'exercises' && (!row.name || !row.category)) bad(key);
      if (key === 'exercises') {
        if (row.increment != null && (!Number.isFinite(row.increment) || row.increment <= 0)) bad('increment');
        if (row.muscles != null && (!object(row.muscles) || Object.entries(row.muscles).some(
          ([key, role]) => !Object.hasOwn(groups, key) || ![0, 1, 2].includes(role)
        ))) bad('muscles');
      }
      if (key === 'workouts' && row.startedAt != null && !Number.isFinite(row.startedAt)) bad(key);
      if (key === 'templates' || key === 'workouts') {
        if (!Array.isArray(row.exercises ?? [])) bad(key);
        for (const entry of row.exercises ?? []) {
          if (!entry?.exerciseId || !Array.isArray(entry.sets) || !entry.sets.every(object)) bad(key);
        }
      }
    }
  }
  // the backup itself counts as a backup: without this the reminder would come
  // back early after a restore (the file holds the time of the backup before it)
  const kv = { ...(d.kv || {}) };
  if (kv.profiles != null && (!Array.isArray(kv.profiles) ||
      new Set(kv.profiles.map(p => p?.id)).size !== kv.profiles.length ||
      kv.profiles.some(p => !['p1','p2'].includes(p?.id)))) bad('profiles');
  if (kv.settings != null && !object(kv.settings)) bad('settings');
  const madeAt = Date.parse(obj.exportedAt || '');
  if (Number.isFinite(madeAt)) kv.meta = { ...(kv.meta || {}), lastBackupAt: Math.max(kv.meta?.lastBackupAt || 0, madeAt) };
  // keep the built-in library even if the backup predates it
  const exercises = refreshSeedNames(d.exercises || [], seedExercises);
  const referenced = new Set();
  for (const w of [...d.workouts, ...(d.templates || [])]) {
    for (const e of w.exercises || []) referenced.add(e.exerciseId);
  }
  for (const e of missingSeeds(exercises, seedExercises, referenced)) exercises.push({ ...e });
  const known = new Set(exercises.map(e=>e.id));
  for (const w of [...d.workouts,...(d.templates || [])]) {
    for (const e of w.exercises || []) {
      if (!known.has(e.exerciseId)) bad('unknown exercise');
      for (const s of e.sets) for (const field of ['w','r','d','t','rpe']) {
        if (s[field] != null && !Number.isFinite(s[field])) bad('set values');
      }
    }
  }
  const migrated = migrateDataForDuo({
    exercises,
    workouts: d.workouts || [],
    templates: d.templates || [],
    measurements: d.measurements || [],
    kv,
  });
  return {
    schema: obj.schema || 1,
    exportedAt: Number.isFinite(madeAt) ? obj.exportedAt : null,
    data: migrated.data,
  };
}

