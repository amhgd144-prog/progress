// Duo Mode helpers shared across state, persistence, backup and tests.
// Pure data logic: no DOM, no storage, no framework imports.
import { uid } from './units.js';

export const PROFILE_IDS = ['p1', 'p2'];

export const PROFILE_COLORS = [
  '#2a78d6', // blue
  '#e06d3b', // coral orange
  '#1f9d55', // green
  '#8a6fe0', // violet
  '#d55181', // rose
  '#0d9488', // teal
  '#c94159', // berry
  '#b87400', // amber
];

export const DEFAULT_PROFILES = [
  { id: 'p1', name: '', color: PROFILE_COLORS[0] },
  { id: 'p2', name: 'Partner', color: PROFILE_COLORS[1] },
];

export const isValidHexColor = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c.trim());

/** Valid profile id ('p1' or 'p2'), defaulting safely to 'p1'. */
export const validProfileId = (id) => (id === 'p2' ? 'p2' : 'p1');

/** Profile owning a stored workout or measurement (legacy records belong to 'p1'). */
export const profileOfRecord = (rec) => (rec && rec.profileId === 'p2' ? 'p2' : 'p1');

export const duoPartnerId = (id) => (id === 'p2' ? 'p1' : 'p2');

export const isDuoActive = (active) => !!(active && active.mode === 'duo');

/** Normalize the two-profile array; inherits legacy kv.profile.name into p1 if blank. */
export function normalizeProfiles(raw, legacyProfileName = '') {
  const src = Array.isArray(raw) ? raw : [];
  const find = (id) => src.find((p) => p && p.id === id) || {};
  const r1 = find('p1');
  const r2 = find('p2');
  const legacy = typeof legacyProfileName === 'string' ? legacyProfileName.trim() : '';
  const n1 = typeof r1.name === 'string' ? r1.name.trim() : '';
  const n2 = typeof r2.name === 'string' ? r2.name.trim() : '';
  return [
    {
      id: 'p1',
      name: n1 || legacy,
      color: isValidHexColor(r1.color) ? r1.color.trim().toLowerCase() : DEFAULT_PROFILES[0].color,
    },
    {
      id: 'p2',
      name: n2 || DEFAULT_PROFILES[1].name,
      color: isValidHexColor(r2.color) ? r2.color.trim().toLowerCase() : DEFAULT_PROFILES[1].color,
    },
  ];
}

/** Return a copy with profileId assigned if missing/invalid, plus whether it changed. */
export function migrateRecordProfile(rec) {
  if (!rec || typeof rec !== 'object') return { record: rec, changed: false };
  if (rec.profileId === 'p1' || rec.profileId === 'p2') return { record: rec, changed: false };
  return { record: { ...rec, profileId: 'p1' }, changed: true };
}

/** Empty lane state for one user inside a shared Duo exercise entry. */
export function emptyDuoLane(sets = []) {
  return {
    skipped: false,
    notes: '',
    showNotes: false,
    focus: null,
    restSec: null,
    sets,
  };
}

/** Safely normalize a recovered active workout (Solo legacy, Solo v2, or Duo). */
export function normalizeActiveDraft(active) {
  if (!active || typeof active !== 'object') return null;
  if (active.mode === 'duo') {
    const profileIds = Array.isArray(active.profileIds) && active.profileIds.length === 2
      ? [validProfileId(active.profileIds[0]), validProfileId(active.profileIds[1])]
      : ['p1', 'p2'];
    const rests = {
      p1: active.rests && active.rests.p1 ? active.rests.p1 : null,
      p2: active.rests && active.rests.p2 ? active.rests.p2 : null,
    };
    const exercises = Array.isArray(active.exercises) ? active.exercises.map((e) => {
      const bp = e.byProfile && typeof e.byProfile === 'object' ? e.byProfile : {};
      const normLane = (pid) => {
        const l = bp[pid];
        if (!l || typeof l !== 'object') return emptyDuoLane([]);
        return {
          skipped: !!l.skipped,
          notes: typeof l.notes === 'string' ? l.notes : '',
          showNotes: !!l.showNotes || !!(l.notes && l.notes.trim()),
          focus: l.focus || null,
          restSec: l.restSec !== undefined ? l.restSec : null,
          sets: Array.isArray(l.sets) ? l.sets : [],
        };
      };
      return {
        id: e.id || uid(),
        exerciseId: e.exerciseId,
        supersetId: e.supersetId || null,
        restSec: e.restSec !== undefined ? e.restSec : null,
        focus: e.focus || null,
        byProfile: { p1: normLane('p1'), p2: normLane('p2') },
      };
    }) : [];
    return {
      ...active,
      kind: 'workout',
      mode: 'duo',
      profileIds: profileIds[0] === profileIds[1] ? ['p1', 'p2'] : profileIds,
      exercises,
      rests,
    };
  }
  return {
    ...active,
    kind: 'workout',
    mode: 'solo',
    profileId: validProfileId(active.profileId),
    exercises: Array.isArray(active.exercises) ? active.exercises : [],
    rest: active.rest || null,
  };
}

/**
 * Idempotent, repeatable migration of loaded database/backup payloads.
 * Assigns every legacy workout and measurement without profileId to 'p1',
 * initializes kv.profiles (inheriting kv.profile.name), and normalizes kv.active.
 */
export function migrateDataForDuo(data) {
  let workoutsMigrated = 0;
  let measurementsMigrated = 0;
  let activeMigrated = false;

  const workouts = (data.workouts || []).map((w) => {
    const r = migrateRecordProfile(w);
    if (r.changed) workoutsMigrated++;
    return r.record;
  });
  const measurements = (data.measurements || []).map((m) => {
    const r = migrateRecordProfile(m);
    if (r.changed) measurementsMigrated++;
    return r.record;
  });

  const kv = { ...(data.kv || {}) };
  const legacyName = kv.profile && typeof kv.profile.name === 'string' ? kv.profile.name : '';
  const hadProfiles = Array.isArray(kv.profiles) && kv.profiles.length === 2
    && kv.profiles.every((p) => p && (p.id === 'p1' || p.id === 'p2') && isValidHexColor(p.color));
  const profiles = normalizeProfiles(kv.profiles, legacyName);
  const profilesChanged = !hadProfiles
    || JSON.stringify(profiles) !== JSON.stringify(kv.profiles);
  kv.profiles = profiles;

  const activeProfile = validProfileId(kv.activeProfile);
  const activeProfileChanged = kv.activeProfile !== activeProfile;
  kv.activeProfile = activeProfile;

  if (kv.active !== undefined && kv.active !== null) {
    const norm = normalizeActiveDraft(kv.active);
    if (JSON.stringify(norm) !== JSON.stringify(kv.active)) {
      kv.active = norm;
      activeMigrated = true;
    }
  }

  const meta = { ...(kv.meta || {}) };
  const metaChanged = meta.duoMigrated !== 1;
  meta.duoMigrated = 1;
  kv.meta = meta;

  const changed = !!(workoutsMigrated || measurementsMigrated || profilesChanged || activeProfileChanged || activeMigrated || metaChanged);
  return {
    data: { ...data, workouts, measurements, kv },
    changed,
    workoutsMigrated,
    measurementsMigrated,
    activeMigrated,
    profilesChanged,
  };
}

/** Strict profile filter for workouts or measurements. */
export const filterByProfile = (list, profileId) => {
  const pid = validProfileId(profileId);
  return (list || []).filter((item) => profileOfRecord(item) === pid);
};

/** Return the active rest timer object for a profile (works for Solo and Duo). */
export function activeRestFor(active, profileId) {
  if (!active) return null;
  if (isDuoActive(active)) return (active.rests && active.rests[validProfileId(profileId)]) || null;
  if (profileId && validProfileId(active.profileId) !== validProfileId(profileId)) return null;
  return active.rest || null;
}

/** Does a Duo draft contain any running rest timer? */
export function hasAnyRunningRest(active) {
  if (!active) return false;
  if (isDuoActive(active)) return !!(active.rests && (active.rests.p1 || active.rests.p2));
  return !!active.rest;
}

/** Extract a Solo-shaped workout draft view for one person from a Duo draft. */
export function extractProfileWorkoutDraft(duoDraft, profileId, { includeSkipped = false } = {}) {
  const pid = validProfileId(profileId);
  const exercises = [];
  for (const e of duoDraft.exercises || []) {
    const lane = e.byProfile && e.byProfile[pid];
    if (!lane) continue;
    if (lane.skipped && !includeSkipped) continue;
    exercises.push({
      id: `${e.id}-${pid}`,
      sharedEntryId: e.id,
      exerciseId: e.exerciseId,
      notes: lane.notes || '',
      showNotes: !!lane.showNotes,
      supersetId: e.supersetId || null,
      restSec: lane.restSec !== null && lane.restSec !== undefined ? lane.restSec : (e.restSec ?? null),
      focus: lane.focus || null,
      sets: lane.sets || [],
    });
  }
  return {
    id: `${duoDraft.id}-${pid}`,
    kind: 'workout',
    mode: 'solo',
    profileId: pid,
    name: duoDraft.name,
    notes: duoDraft.notes || '',
    startedAt: duoDraft.startedAt,
    templateId: duoDraft.templateId || null,
    exercises,
  };
}

/** Does this Duo entry lane have any checked-off sets? */
export function duoEntryHasCompletedSets(entry, profileId) {
  const lane = entry && entry.byProfile && entry.byProfile[validProfileId(profileId)];
  return !!(lane && Array.isArray(lane.sets) && lane.sets.some((s) => s.done));
}

/** Count completed and typed-but-unchecked sets for Solo or Duo active drafts. */
export function countActiveProgress(active) {
  const countSets = (exercises, getSets, skipFn = () => false) => {
    let done = 0;
    let typed = 0;
    for (const e of exercises || []) {
      if (skipFn(e)) continue;
      for (const s of getSets(e) || []) {
        if (s.done) done++;
        else if (['w', 'r', 'd', 't'].some((k) => String(s[k] || '').trim())) typed++;
      }
    }
    return { done, typed };
  };
  if (!active) return { done: 0, typed: 0, byProfile: {} };
  if (!isDuoActive(active)) {
    const c = countSets(active.exercises, (e) => e.sets);
    return { ...c, byProfile: { [validProfileId(active.profileId)]: c } };
  }
  const p1 = countSets(active.exercises, (e) => e.byProfile?.p1?.sets, (e) => !!e.byProfile?.p1?.skipped);
  const p2 = countSets(active.exercises, (e) => e.byProfile?.p2?.sets, (e) => !!e.byProfile?.p2?.skipped);
  return {
    done: p1.done + p2.done,
    typed: p1.typed + p2.typed,
    byProfile: { p1, p2 },
  };
}
