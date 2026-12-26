// App state, persistence and all data actions (Solo + Duo Mode).
// UI components subscribe to "topics" so a keystroke in the active workout
// doesn't re-render History.
import { tr } from './i18n.js';
import * as db from './db.js';
import { useEffect, useReducer } from './lib.js';
import { SEED_EXERCISES, SEED_VERSION } from './seed.js';
import { missingSeeds, refreshSeedNames } from './core/seed.js';
import { buildSampleData } from './demo.js';
import {
  buildStats, prsForNewWorkout, workoutVolume, configureCalc, DEFAULT_WARMUP, sessionsByExercise,
} from './calc.js';
import {
  uid, debounce, workoutNameForTime, slug,
} from './util.js';
import {
  entryToDraft, newEntryDraft, draftEntries, remapSupersets, convertDraftUnits,
} from './core/drafts.js';
import { applyWorkoutToTemplate, cleanTemplateExercises } from './core/templates.js';
import { suggestTemplate as suggestFrom } from './core/suggest.js';
import { previousSetsFrom, bodyweightFrom } from './core/sessions.js';
import {
  PROFILE_IDS, PROFILE_COLORS, DEFAULT_PROFILES, isValidHexColor, validProfileId, profileOfRecord,
  duoPartnerId, isDuoActive, normalizeProfiles, emptyDuoLane, normalizeActiveDraft, migrateDataForDuo,
  filterByProfile, activeRestFor, hasAnyRunningRest, extractProfileWorkoutDraft, countActiveProgress,
} from './core/duo.js';

export { templateChanges, templateDiffers } from './core/templates.js';
export {
  PROFILE_IDS, PROFILE_COLORS, isDuoActive, profileOfRecord, duoPartnerId,
  activeRestFor, hasAnyRunningRest, extractProfileWorkoutDraft, countActiveProgress,
  validProfileId,
} from './core/duo.js';

export const APP_VERSION = '2.0.2';

export const DEFAULT_SETTINGS = {
  unit: 'kg',
  distUnit: 'km',
  defaultRest: 120,
  sound: true,
  keepAwake: true,
  showExamples: true,
  askTemplateUpdate: true,
  language: 'auto', // 'auto' | 'en' | 'de'; mirrored to localStorage by i18n.js
  templateSort: 'name',
  formula: 'epley',
  dumbbellTwice: false,
  bwWeighted: false,
  bwAssisted: false,
  historyStart: null, // ms; workouts before it are ignored for previous values, records and charts
  prevSource: 'any', // 'any' | 'template'
  warmup: DEFAULT_WARMUP,
  bodyUnit: null, // null = same as the lifting unit
  sizeUnit: null, // null = cm with km, in with mi
  weekStart: 1,
  weeklyGoal: 3,
  theme: 'system',
  bar: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
};
const LB_PLATES = [45, 35, 25, 10, 5, 2.5];
const KG_PLATES = DEFAULT_SETTINGS.plates;

export const S = {
  ready: false,
  storage: 'ok', // 'ok' | 'memory'
  persisted: null,
  exercises: new Map(),
  workouts: [], // all profiles combined, newest first
  templates: [], // shared across both profiles
  measurements: [], // all profiles combined, newest first
  settings: { ...DEFAULT_SETTINGS },
  profile: { name: '' }, // legacy primary profile mirror (p1)
  profiles: DEFAULT_PROFILES.map((p) => ({ ...p })),
  activeProfile: 'p1',
  meta: {},
  active: null, // Solo or Duo running workout
  v: {},
};

// ---------- pub/sub ----------
const subs = new Map();
export function subscribe(topics, fn) {
  for (const t of topics) {
    if (!subs.has(t)) subs.set(t, new Set());
    subs.get(t).add(fn);
  }
  return () => { for (const t of topics) subs.get(t)?.delete(fn); };
}
export function emit(...topics) {
  const fns = new Set();
  for (const t of topics) {
    S.v[t] = (S.v[t] || 0) + 1;
    subs.get(t)?.forEach((f) => fns.add(f));
    subs.get('*')?.forEach((f) => fns.add(f));
  }
  fns.forEach((f) => f());
}
/** Re-render the calling component when any of the topics change. */
export function useStore(...topics) {
  const [, force] = useReducer((x) => x + 1, 0);
  const seen = topics.map((t) => S.v[t] || 0).join(',');
  useEffect(() => {
    const unsub = subscribe(topics, force);
    // an emit between this render and the subscription would otherwise be missed
    if (topics.map((t) => S.v[t] || 0).join(',') !== seen) force();
    return unsub;
  }, [topics.join(',')]);
  return S;
}

// Hooks the UI registers (toasts, timer sound) without a circular import.
export const ui = {
  toast: (msg) => console.log(msg),
  onRestDone: () => {},
  onSaveError: (e) => console.error(e),
};

// ---------- profiles ----------
export const profiles = () => S.profiles;
export const getProfile = (id = S.activeProfile) => {
  const pid = validProfileId(id);
  return S.profiles.find((p) => p.id === pid) || DEFAULT_PROFILES[pid === 'p2' ? 1 : 0];
};
export function profileLabel(id = S.activeProfile) {
  const pid = validProfileId(id);
  const p = getProfile(pid);
  if (p.name && p.name.trim()) return p.name.trim();
  return pid === 'p2' ? tr('Person 2') : tr('Person 1');
}
export function profileInitial(id = S.activeProfile) {
  const pid = validProfileId(id);
  const p = getProfile(pid);
  const name = p.name && p.name.trim();
  if (name) return name.charAt(0).toUpperCase();
  return pid === 'p2' ? '2' : '1';
}

const LS_ACTIVE_PROFILE = 'setlog.activeProfile';
function mirrorActiveProfile() {
  try { localStorage.setItem(LS_ACTIVE_PROFILE, S.activeProfile); } catch (e) { /* storage unavailable */ }
}
export function setActiveProfile(id) {
  const pid = validProfileId(id);
  if (S.activeProfile === pid) return;
  S.activeProfile = pid;
  mirrorActiveProfile();
  saveKV('activeProfile', pid);
  syncCalc();
  emit('activeProfile', 'workouts', 'measurements', 'profile', 'templates');
}
export function updateProfile(id, patch = {}) {
  const pid = validProfileId(id);
  const idx = S.profiles.findIndex((p) => p.id === pid);
  if (idx < 0) return;
  const cur = S.profiles[idx];
  const next = { ...cur };
  if (patch.name !== undefined) next.name = String(patch.name || '').trim();
  if (patch.color !== undefined && isValidHexColor(patch.color)) next.color = patch.color.trim().toLowerCase();
  S.profiles = S.profiles.map((p, i) => (i === idx ? next : p));
  saveKV('profiles', S.profiles.map((p) => ({ ...p })));
  if (pid === 'p1') {
    S.profile = { ...S.profile, name: next.name };
    saveKV('profile', { ...S.profile });
  }
  emit('profiles', 'profile');
}

// ---------- persistence ----------
function persist(p) {
  if (S.storage !== 'ok') return Promise.resolve();
  return p.catch((e) => { ui.onSaveError(e); throw e; }).catch(() => {});
}
const save = (store, obj) => persist(db.put(store, obj));
const saveMany = (store, arr) => persist(db.putMany(store, arr));
const remove = (store, id) => persist(db.del(store, id));
const saveKV = (k, v) => persist(db.kvSet(k, v));

const LS_ACTIVE = 'setlog.active';
function mirrorActive() {
  try {
    if (S.active) localStorage.setItem(LS_ACTIVE, JSON.stringify(S.active));
    else localStorage.removeItem(LS_ACTIVE);
  } catch (e) { /* storage may be unavailable */ }
}
const persistActive = debounce(() => {
  mirrorActive();
  saveKV('active', S.active ? JSON.parse(JSON.stringify(S.active)) : null);
}, 250);
export function flushActive() { persistActive.flush(); }

// ---------- loading ----------
export async function load() {
  let data = null;
  if (await db.probe()) {
    try { data = await db.loadAll(); } catch (e) { data = null; }
  }
  if (!data) {
    S.storage = 'memory';
    data = { exercises: [], workouts: [], templates: [], measurements: [], kv: {} };
  }

  const migrated = migrateDataForDuo(data);
  applyData(migrated.data);

  // persist migration safely & idempotently once
  if (migrated.changed && S.storage === 'ok') {
    const changedW = migrated.workoutsMigrated ? S.workouts.filter((w) => {
      const orig = (data.workouts || []).find((x) => x.id === w.id);
      return !orig || orig.profileId !== w.profileId;
    }) : [];
    const changedM = migrated.measurementsMigrated ? S.measurements.filter((m) => {
      const orig = (data.measurements || []).find((x) => x.id === m.id);
      return !orig || orig.profileId !== m.profileId;
    }) : [];
    if (changedW.length) await saveMany('workouts', changedW);
    if (changedM.length) await saveMany('measurements', changedM);
    await saveKV('profiles', S.profiles.map((p) => ({ ...p })));
    await saveKV('activeProfile', S.activeProfile);
    await saveKV('meta', { ...S.meta });
    if (migrated.activeMigrated) await saveKV('active', S.active ? JSON.parse(JSON.stringify(S.active)) : null);
  }

  // recover activeProfile from localStorage only if kv lacked one
  if (!data.kv?.activeProfile) {
    try {
      const lsProf = localStorage.getItem(LS_ACTIVE_PROFILE);
      if (lsProf === 'p1' || lsProf === 'p2') S.activeProfile = lsProf;
    } catch (e) { /* ignore */ }
  }
  mirrorActiveProfile();

  // recover the active workout from whichever copy is newer
  let lsActive = null;
  try { lsActive = JSON.parse(localStorage.getItem(LS_ACTIVE) || 'null'); } catch (e) { lsActive = null; }
  if (lsActive && (!S.active || (lsActive.updatedAt || 0) > (S.active.updatedAt || 0))) {
    S.active = normalizeActiveDraft(lsActive);
  }

  await ensureSeed();
  if (isPreview() && !S.meta.sampleLoaded && !S.workouts.length) await loadSampleData();
  S.ready = true;
  checkPersisted();
  if (hasAnyRunningRest(S.active)) watchRest();
  emit('exercises', 'workouts', 'templates', 'measurements', 'settings', 'profile', 'profiles', 'activeProfile', 'meta', 'active', 'ready');
}

function resetCaches() {
  statsCaches = { p1: null, p2: null };
  statsKeys = { p1: '', p2: '' };
  allCaches = { p1: null, p2: null };
  allKeys = { p1: -1, p2: -1 };
  allCombinedCache = null;
  allCombinedKey = -1;
  workoutsCaches = { p1: null, p2: null };
  workoutsKeys = { p1: -1, p2: -1 };
  measCaches = { p1: null, p2: null };
  measKeys = { p1: -1, p2: -1 };
}

function applyData(data) {
  S.exercises = new Map((data.exercises || []).map((e) => [e.id, e]));
  S.workouts = (data.workouts || []).slice().sort((a, b) => b.startedAt - a.startedAt);
  S.templates = data.templates || [];
  S.measurements = (data.measurements || []).slice().sort((a, b) => b.at - a.at);
  S.settings = { ...DEFAULT_SETTINGS, ...(data.kv?.settings || {}) };
  S.profile = { name: '', ...(data.kv?.profile || {}) };
  S.profiles = normalizeProfiles(data.kv?.profiles, S.profile.name);
  S.profile.name = S.profiles[0].name;
  S.activeProfile = validProfileId(data.kv?.activeProfile);
  S.meta = { ...(data.kv?.meta || {}) };
  S.active = normalizeActiveDraft(data.kv?.active || null);
  resetCaches();
  syncCalc();
}

async function ensureSeed() {
  if ((S.meta.seedVersion || 0) >= SEED_VERSION && S.exercises.size) return;
  const existing = refreshSeedNames([...S.exercises.values()], SEED_EXERCISES);
  const changed = existing.filter(e => e !== S.exercises.get(e.id));
  changed.push(...missingSeeds(existing, SEED_EXERCISES));
  for (const ex of changed) S.exercises.set(ex.id, { ...ex });
  if (changed.length) await saveMany('exercises', changed);
  S.meta.seedVersion = SEED_VERSION;
  if (!S.meta.createdAt) S.meta.createdAt = Date.now();
  await saveKV('meta', S.meta);
}

export async function checkPersisted(request = false) {
  try {
    if (!navigator.storage) return;
    if (request && navigator.storage.persist) S.persisted = await navigator.storage.persist();
    else if (navigator.storage.persisted) S.persisted = await navigator.storage.persisted();
    emit('meta');
  } catch (e) { /* not supported */ }
}

// ---------- preview sample data ----------
export const isPreview = () => typeof window !== 'undefined' && !!window.SETLOG_PREVIEW;
async function loadSampleData() {
  const { workouts, measurements } = buildSampleData();
  S.workouts.push(...workouts);
  S.workouts.sort((a, b) => b.startedAt - a.startedAt);
  S.measurements.push(...measurements);
  S.measurements.sort((a, b) => b.at - a.at);
  await saveMany('workouts', workouts);
  await saveMany('measurements', measurements);
  S.meta.sampleLoaded = true;
  await saveKV('meta', { ...S.meta });
}
export const hasSampleData = () => S.workouts.some((w) => w.sample) || S.measurements.some((m) => m.sample);
export function clearSampleData() {
  const ws = S.workouts.filter((w) => w.sample);
  const ms = S.measurements.filter((m) => m.sample);
  S.workouts = S.workouts.filter((w) => !w.sample);
  S.measurements = S.measurements.filter((m) => !m.sample);
  for (const w of ws) remove('workouts', w.id);
  for (const m of ms) remove('measurements', m.id);
  emit('workouts', 'measurements');
}

// ---------- profile-scoped record lists ----------
let workoutsCaches = { p1: null, p2: null };
let workoutsKeys = { p1: -1, p2: -1 };
export function workoutsFor(profileId = S.activeProfile) {
  const pid = validProfileId(profileId);
  const v = S.v.workouts || 0;
  if (workoutsKeys[pid] !== v || !workoutsCaches[pid]) {
    workoutsCaches[pid] = filterByProfile(S.workouts, pid);
    workoutsKeys[pid] = v;
  }
  return workoutsCaches[pid];
}

let measCaches = { p1: null, p2: null };
let measKeys = { p1: -1, p2: -1 };
export function measurementsFor(profileId = S.activeProfile) {
  const pid = validProfileId(profileId);
  const v = S.v.measurements || 0;
  if (measKeys[pid] !== v || !measCaches[pid]) {
    measCaches[pid] = filterByProfile(S.measurements, pid);
    measKeys[pid] = v;
  }
  return measCaches[pid];
}

// ---------- derived stats (strictly isolated per profile) ----------
/** Body weight (kg) on or before `at` for a given profile. */
export const bodyweightAt = (at = Date.now(), profileId = S.activeProfile) => bodyweightFrom(measurementsFor(profileId), at);

function syncCalc(profileId = S.activeProfile) {
  const st = S.settings;
  const pid = validProfileId(profileId);
  configureCalc({
    formula: st.formula,
    dumbbellTwice: !!st.dumbbellTwice,
    bwWeighted: !!st.bwWeighted,
    bwAssisted: !!st.bwAssisted,
    bodyweightAt: (at) => bodyweightAt(at, pid),
  });
}

/** Run `fn` with calcOpts.bodyweightAt scoped to `profileId`, then restore. */
export function withProfileCalc(profileId, fn) {
  syncCalc(profileId);
  try { return fn(); } finally { syncCalc(S.activeProfile); }
}

let statsCaches = { p1: null, p2: null };
let statsKeys = { p1: '', p2: '' };
export function stats(profileId = S.activeProfile) {
  const pid = validProfileId(profileId);
  const st = S.settings;
  const key = [
    S.v.workouts || 0, S.v.exercises || 0, st.formula, st.dumbbellTwice, st.bwWeighted, st.bwAssisted,
    st.historyStart, st.bwWeighted || st.bwAssisted ? S.v.measurements || 0 : 0,
  ].join(':');
  if (key !== statsKeys[pid] || !statsCaches[pid]) {
    const from = st.historyStart || 0;
    const list = workoutsFor(pid);
    const filtered = from ? list.filter((w) => w.startedAt >= from) : list;
    statsCaches[pid] = withProfileCalc(pid, () => buildStats(filtered, S.exercises, st.formula));
    statsKeys[pid] = key;
  }
  return statsCaches[pid];
}

/**
 * Every session of every exercise for one profile, ignoring "Start history from"
 * (newest first). Used for Exercise History/counts.
 */
let allCaches = { p1: null, p2: null };
let allKeys = { p1: -1, p2: -1 };
export function allSessions(exerciseId, profileId = S.activeProfile) {
  const pid = validProfileId(profileId);
  const v = S.v.workouts || 0;
  if (allKeys[pid] !== v || !allCaches[pid]) {
    allCaches[pid] = sessionsByExercise(workoutsFor(pid));
    allKeys[pid] = v;
  }
  return exerciseId === undefined ? allCaches[pid] : allCaches[pid].get(exerciseId) || [];
}

/**
 * Every session across BOTH profiles. Used strictly for destructive safety
 * checks (deleting, merging, or changing what fields a shared exercise logs).
 */
let allCombinedCache = null;
let allCombinedKey = -1;
export function allSessionsAllProfiles(exerciseId) {
  const v = S.v.workouts || 0;
  if (allCombinedKey !== v || !allCombinedCache) {
    allCombinedCache = sessionsByExercise(S.workouts);
    allCombinedKey = v;
  }
  return exerciseId === undefined ? allCombinedCache : allCombinedCache.get(exerciseId) || [];
}

/**
 * Sets from the most recent earlier session of an exercise for a profile.
 * With the "same template" setting, sessions from the same template come first.
 */
export function previousSets(exerciseId, { before = Infinity, excludeWorkoutId = null, templateId = null, profileId = S.activeProfile } = {}) {
  return previousSetsFrom(stats(profileId).byExercise.get(exerciseId)?.filter(({entry}) => !entry.category || entry.category === S.exercises.get(exerciseId)?.category), {
    before, excludeWorkoutId, templateId: S.settings.prevSource === 'template' ? templateId : null,
  });
}

// ---------- settings / profile / meta ----------
export function setSetting(key, value) {
  const prev = { ...S.settings };
  S.settings[key] = value;
  if (key === 'unit' && prev.unit !== value) {
    const plates = JSON.stringify(S.settings.plates);
    if (value === 'lb' && plates === JSON.stringify(KG_PLATES)) { S.settings.plates = LB_PLATES; S.settings.bar = 45; }
    if (value === 'kg' && plates === JSON.stringify(LB_PLATES)) { S.settings.plates = KG_PLATES; S.settings.bar = 20; }
  }
  if ((key === 'unit' || key === 'distUnit') && S.active) {
    convertDraftUnits(S.active, prev, S.settings);
    touchActive();
  }
  saveKV('settings', { ...S.settings });
  syncCalc();
  emit('settings');
}
export function setProfile(patch) {
  Object.assign(S.profile, patch);
  saveKV('profile', { ...S.profile });
  if (patch.name !== undefined) {
    updateProfile('p1', { name: patch.name });
    return;
  }
  emit('profile');
}
export function setMeta(patch) {
  Object.assign(S.meta, patch);
  saveKV('meta', { ...S.meta });
  emit('meta');
}

// ---------- shared exercises ----------
let exListCache = null;
let exListKey = -1;
export function exerciseList() {
  if (exListKey !== S.v.exercises || !exListCache) {
    exListCache = [...S.exercises.values()].sort((a, b) => a.name.localeCompare(b.name));
    exListKey = S.v.exercises;
  }
  return exListCache;
}
export const exName = (id) => S.exercises.get(id)?.name || tr('Unknown exercise');

export function findExerciseByName(name) {
  const n = String(name).trim().toLowerCase().replace(/\s+/g, ' ');
  for (const e of S.exercises.values()) if (e.name.toLowerCase() === n) return e;
  return null;
}

export function addExercise({ name, category, bodyPart, muscles, increment, notes = '' }) {
  let id = 'c-' + slug(name);
  if (!id || id === 'c-' || S.exercises.has(id)) id = 'c-' + uid();
  const ex = { id, name: name.trim(), category, bodyPart, notes, muscles, increment, createdAt: Date.now() };
  S.exercises.set(id, ex);
  save('exercises', ex);
  emit('exercises');
  return ex;
}
export function updateExercise(id, patch) {
  const ex = S.exercises.get(id);
  if (!ex) return;
  // Keep the interpretation of old entries when the user changes the logging type.
  if (patch.category && patch.category !== ex.category) {
    for (const workout of S.workouts) {
      let changed = false;
      for (const entry of workout.exercises) {
        if (entry.exerciseId === id && !entry.category) {
          entry.category = ex.category;
          changed = true;
        }
      }
      if (changed) save('workouts', workout);
    }
    emit('workouts');
  }
  Object.assign(ex, patch);
  save('exercises', { ...ex });
  emit('exercises');
}
export function exerciseUsage(id) {
  const sessions = allSessionsAllProfiles(id).length;
  const templates = S.templates.filter((t) => t.exercises.some((e) => e.exerciseId === id)).length;
  const inActive = !!S.active?.exercises.some((e) => e.exerciseId === id);
  return { sessions, templates, inActive };
}
export function deleteExercise(id) {
  S.exercises.delete(id);
  remove('exercises', id);
  for (const t of S.templates) {
    const before = t.exercises.length;
    t.exercises = t.exercises.filter((e) => e.exerciseId !== id);
    if (t.exercises.length !== before) save('templates', t);
  }
  emit('exercises', 'templates');
}
/**
 * Move all history/templates of `fromId` onto `intoId` across BOTH profiles,
 * then delete `fromId`. The target keeps its own rest timer and notes.
 */
export function mergeExercise(fromId, intoId) {
  if (fromId === intoId) return;
  const from = S.exercises.get(fromId);
  const into = S.exercises.get(intoId);
  if (from && into) {
    const patch = {};
    if ((into.restSec === null || into.restSec === undefined) && from.restSec !== null && from.restSec !== undefined) patch.restSec = from.restSec;
    if (!into.notes && from.notes) patch.notes = from.notes;
    if (!into.pinnedNote && from.pinnedNote) patch.pinnedNote = from.pinnedNote;
    if (Object.keys(patch).length) { Object.assign(into, patch); save('exercises', { ...into }); }
  }
  const changed = [];
  for (const w of S.workouts) {
    let hit = false;
    for (const e of w.exercises) if (e.exerciseId === fromId) { e.exerciseId = intoId; hit = true; }
    if (hit) changed.push(w);
  }
  if (changed.length) saveMany('workouts', changed);
  for (const t of S.templates) {
    let hit = false;
    for (const e of t.exercises) if (e.exerciseId === fromId) { e.exerciseId = intoId; hit = true; }
    if (hit) save('templates', t);
  }
  if (S.active) {
    for (const e of S.active.exercises) if (e.exerciseId === fromId) e.exerciseId = intoId;
    touchActive();
  }
  S.exercises.delete(fromId);
  remove('exercises', fromId);
  emit('exercises', 'workouts', 'templates');
}

// ---------- workouts ----------
export const getWorkout = (id) => S.workouts.find((w) => w.id === id) || null;
export const pairedDuoWorkout = (w) => {
  if (!w || !w.duoGroupId) return null;
  const pid = profileOfRecord(w);
  return S.workouts.find((x) => x.duoGroupId === w.duoGroupId && x.id !== w.id && profileOfRecord(x) !== pid) || null;
};

export function saveWorkout(w) {
  const saved = { ...w, profileId: profileOfRecord(w) };
  const i = S.workouts.findIndex((x) => x.id === saved.id);
  if (i >= 0) S.workouts.splice(i, 1);
  S.workouts.push(saved);
  S.workouts.sort((a, b) => b.startedAt - a.startedAt);
  save('workouts', saved);
  emit('workouts');
}
/** Fill in notes on stored workouts: [{ id, notes?, entries: [[index, note]] }]. */
export function addWorkoutNotes(updates) {
  const changed = [];
  for (const u of updates) {
    const w = getWorkout(u.id);
    if (!w) continue;
    if (u.notes && !w.notes) w.notes = u.notes;
    for (const [i, note] of u.entries) if (w.exercises[i] && !w.exercises[i].notes) w.exercises[i].notes = note;
    changed.push(w);
  }
  if (changed.length) { saveMany('workouts', changed); emit('workouts'); }
  return changed.length;
}
export function deleteWorkout(id) {
  S.workouts = S.workouts.filter((w) => w.id !== id);
  remove('workouts', id);
  emit('workouts');
}

// ---------- shared templates ----------
export const getTemplate = (id) => S.templates.find((t) => t.id === id) || null;
export function saveTemplate(t) {
  t.updatedAt = Date.now();
  const i = S.templates.findIndex((x) => x.id === t.id);
  if (i >= 0) S.templates[i] = t; else S.templates.push(t);
  save('templates', t);
  emit('templates');
}
export function deleteTemplate(id) {
  S.templates = S.templates.filter((t) => t.id !== id);
  remove('templates', id);
  emit('templates');
}
export function copyTemplate(src, patch = {}) {
  const t = {
    id: uid(),
    name: src.name,
    folder: src.folder || '',
    notes: src.notes || '',
    exercises: cleanTemplateExercises(src.exercises, (id) => S.exercises.has(id)),
    createdAt: Date.now(),
    ...patch,
  };
  saveTemplate(t);
  return t;
}
/** Folder names: the ones templates use plus empty ones created with "New folder". */
export function templateFolders() {
  const names = [...S.templates.map((t) => t.folder || ''), ...(S.meta.folders || [])];
  return [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
export function addFolder(name) {
  const n = String(name || '').trim();
  if (!n || templateFolders().includes(n)) return false;
  setMeta({ folders: [...(S.meta.folders || []), n] });
  return true;
}
export function renameFolder(from, to) {
  const n = String(to || '').trim();
  if (!n || n === from) return;
  for (const t of S.templates) if ((t.folder || '') === from) { t.folder = n; save('templates', t); }
  setMeta({ folders: [...new Set((S.meta.folders || []).map((f) => (f === from ? n : f)))] });
  emit('templates');
}
/** Remove a folder; its templates move out of it (they aren't deleted). */
export function removeFolder(name) {
  for (const t of S.templates) if ((t.folder || '') === name) { t.folder = ''; save('templates', t); }
  setMeta({ folders: (S.meta.folders || []).filter((f) => f !== name) });
  emit('templates');
}
export function setTemplateArchived(id, archived) {
  const t = getTemplate(id);
  if (!t) return;
  if (archived) t.archived = true; else delete t.archived;
  saveTemplate(t);
}
export function updateTemplateFromWorkout(templateId, workout, opts = {}) {
  const t = getTemplate(templateId);
  if (!t) return null;
  const before = JSON.parse(JSON.stringify(t.exercises));
  t.exercises = applyWorkoutToTemplate(t.exercises, workout, opts);
  saveTemplate(t);
  return before;
}
export function restoreTemplateExercises(templateId, exercises) {
  const t = getTemplate(templateId);
  if (!t) return;
  t.exercises = exercises;
  saveTemplate(t);
}

// ---------- suggested workout ----------
export const suggestTemplate = (now = Date.now(), profileId = S.activeProfile) => suggestFrom(S.templates, workoutsFor(profileId), now);

// ---------- measurements (strictly per profile) ----------
export function addMeasurement({ type, value, at, profileId = S.activeProfile }) {
  const m = { id: uid(), type, value, at: at || Date.now(), profileId: validProfileId(profileId) };
  S.measurements.push(m);
  S.measurements.sort((a, b) => b.at - a.at);
  save('measurements', m);
  emit('measurements');
  return m;
}
export function deleteMeasurement(id) {
  S.measurements = S.measurements.filter((m) => m.id !== id);
  remove('measurements', id);
  emit('measurements');
}
export const measurementsOf = (type, profileId = S.activeProfile) => measurementsFor(profileId).filter((m) => m.type === type);

// ---------- active workout (Solo + Duo) ----------
export function touchActive() {
  if (S.active) S.active.updatedAt = Date.now();
  persistActive();
  emit('active');
}

function makeDuoEntryFromSource(e, st) {
  const d1 = entryToDraft({ ...e, notes: '' }, st, { asTemplateTargets: true });
  const d2 = entryToDraft({ ...e, notes: '' }, st, { asTemplateTargets: true });
  return {
    id: uid(),
    exerciseId: e.exerciseId,
    supersetId: e.supersetId || null,
    restSec: e.restSec ?? null,
    focus: e.focus || null,
    byProfile: {
      p1: { ...emptyDuoLane(d1.sets), focus: e.focus || null },
      p2: { ...emptyDuoLane(d2.sets), focus: e.focus || null },
    },
  };
}

export function startWorkout({ template = null, fromWorkout = null, mode = 'solo', profileId = S.activeProfile } = {}) {
  const now = Date.now();
  const st = S.settings;
  const duo = mode === 'duo';
  let name = workoutNameForTime(now);
  let templateNotes = '';
  let exercises = [];

  if (duo) {
    if (template) {
      name = template.name;
      templateNotes = template.notes || '';
      exercises = remapSupersets(template.exercises.filter((e) => S.exercises.has(e.exerciseId))
        .map((e) => makeDuoEntryFromSource(e, st)));
    } else if (fromWorkout) {
      name = fromWorkout.name;
      exercises = remapSupersets(fromWorkout.exercises.filter((e) => S.exercises.has(e.exerciseId))
        .map((e) => makeDuoEntryFromSource(e, st)));
    }
    S.active = {
      id: uid(),
      kind: 'workout',
      mode: 'duo',
      profileIds: ['p1', 'p2'],
      name,
      notes: '',
      startedAt: now,
      templateId: template && !template.example ? template.id : null,
      templateNotes,
      exercises,
      rests: { p1: null, p2: null },
      updatedAt: now,
    };
  } else {
    const pid = validProfileId(profileId);
    if (template) {
      name = template.name;
      templateNotes = template.notes || '';
      exercises = remapSupersets(template.exercises.filter((e) => S.exercises.has(e.exerciseId))
        .map((e) => entryToDraft(e, st, { asTemplateTargets: true })));
    } else if (fromWorkout) {
      name = fromWorkout.name;
      exercises = remapSupersets(fromWorkout.exercises.filter((e) => S.exercises.has(e.exerciseId))
        .map((e) => entryToDraft({ ...e, notes: '' }, st, { asTemplateTargets: true })));
    }
    S.active = {
      id: uid(),
      kind: 'workout',
      mode: 'solo',
      profileId: pid,
      name,
      notes: '',
      startedAt: now,
      templateId: template && !template.example ? template.id : null,
      templateNotes,
      exercises,
      rest: null,
      updatedAt: now,
    };
  }

  touchActive();
  flushActive();
  checkPersisted(true);
  return S.active;
}

export function discardActive() {
  S.active = null;
  persistActive.cancel();
  mirrorActive();
  saveKV('active', null);
  stopRestWatch();
  emit('active');
}

/**
 * Save the active workout (Solo or Duo).
 * Solo returns { mode: 'solo', profileId, workout, prs, volume, number }.
 * Duo saves an independent workout record for each profile with >=1 valid set
 * in non-skipped exercises and returns { mode: 'duo', duoGroupId, name, templateId, results }.
 */
export function finishActive(mode = 'done') {
  const a = S.active;
  if (!a) return null;
  const now = Date.now();
  const endedAt = Math.max(now, a.startedAt + 60000);
  const name = (a.name || '').trim() || workoutNameForTime(a.startedAt);
  const notes = (a.notes || '').trim();

  if (isDuoActive(a)) {
    const results = [];
    for (const pid of a.profileIds) {
      const subDraft = extractProfileWorkoutDraft(a, pid);
      const exercises = draftEntries(subDraft, S.settings, S.exercises, { onlyDone: mode === 'done' });
      if (!exercises.length) continue;
      const workout = {
        id: `${a.id}-${pid}`,
        profileId: pid,
        duoGroupId: a.id,
        name,
        notes,
        startedAt: a.startedAt,
        endedAt,
        templateId: a.templateId || null,
        exercises,
      };
      const pStats = stats(pid);
      const prs = withProfileCalc(pid, () => prsForNewWorkout(workout, pStats, S.exercises, S.settings.formula));
      const vol = withProfileCalc(pid, () => workoutVolume(workout, S.exercises));
      saveWorkout(workout);
      const number = workoutsFor(pid).filter((w) => w.startedAt <= workout.startedAt).length;
      results.push({ profileId: pid, workout, prs, volume: vol, number });
    }
    if (results.length && a.templateId) {
      const t = getTemplate(a.templateId);
      if (t) { t.lastUsedAt = now; save('templates', t); emit('templates'); }
    }
    discardActive();
    return {
      mode: 'duo',
      duoGroupId: a.id,
      name,
      startedAt: a.startedAt,
      endedAt,
      templateId: a.templateId || null,
      results,
    };
  }

  const pid = validProfileId(a.profileId);
  const exercises = draftEntries(a, S.settings, S.exercises, { onlyDone: mode === 'done' });
  const workout = {
    id: a.id,
    profileId: pid,
    name,
    notes,
    startedAt: a.startedAt,
    endedAt,
    templateId: a.templateId || null,
    exercises,
  };
  const pStats = stats(pid);
  const prs = withProfileCalc(pid, () => prsForNewWorkout(workout, pStats, S.exercises, S.settings.formula));
  const vol = withProfileCalc(pid, () => workoutVolume(workout, S.exercises));
  saveWorkout(workout);
  if (workout.templateId) {
    const t = getTemplate(workout.templateId);
    if (t) { t.lastUsedAt = now; save('templates', t); emit('templates'); }
  }
  discardActive();
  const number = workoutsFor(pid).filter((w) => w.startedAt <= workout.startedAt).length;
  return { mode: 'solo', profileId: pid, workout, prs, volume: vol, number };
}

/**
 * Exercise changes made in the template editor or Edit workout (rest timer,
 * pinned note) wait in draft.exPatches until Save. Running workouts apply immediately.
 */
export function exerciseView(draft, id) {
  const ex = S.exercises.get(id);
  const p = draft && draft.exPatches && draft.exPatches[id];
  return ex && p ? { ...ex, ...p } : ex;
}
export function patchExercise(draft, id, patch) {
  if (!draft || draft.kind === 'workout') { updateExercise(id, patch); return; }
  draft.exPatches = draft.exPatches || {};
  draft.exPatches[id] = { ...(draft.exPatches[id] || {}), ...patch };
}
export function applyExercisePatches(draft) {
  for (const [id, patch] of Object.entries(draft.exPatches || {})) if (S.exercises.has(id)) updateExercise(id, patch);
  draft.exPatches = {};
}

export function addEntries(draft, exerciseIds) {
  const duo = isDuoActive(draft);
  const countFor = (id, pid) => {
    const prev = previousSets(id, { profileId: pid });
    const count = prev ? Math.min(prev.filter((s) => s.type !== 'warmup').length || 1, 6) : 1;
    return draft.kind === 'template' ? Math.max(count, 3) : count;
  };
  for (const id of exerciseIds) {
    if (duo) {
      const e1 = newEntryDraft(id, countFor(id, 'p1'));
      const e2 = newEntryDraft(id, countFor(id, 'p2'));
      draft.exercises.push({
        id: uid(),
        exerciseId: id,
        supersetId: null,
        restSec: null,
        focus: null,
        byProfile: {
          p1: emptyDuoLane(e1.sets),
          p2: emptyDuoLane(e2.sets),
        },
      });
    } else {
      const pid = draft.kind === 'workout' ? validProfileId(draft.profileId) : S.activeProfile;
      draft.exercises.push(newEntryDraft(id, countFor(id, pid)));
    }
  }
}

// ---------- rest timers (independent & simultaneous in Duo Mode) ----------
let restTimer = null;
function watchRest() {
  if (restTimer) return;
  restTimer = setInterval(checkRest, 400);
}
function stopRestWatch() { clearInterval(restTimer); restTimer = null; }
function checkRest() {
  const a = S.active;
  if (!a || !hasAnyRunningRest(a)) { stopRestWatch(); return; }
  const now = Date.now();
  const expired = [];
  if (isDuoActive(a)) {
    for (const pid of PROFILE_IDS) {
      const r = a.rests && a.rests[pid];
      if (r && now >= r.end) {
        expired.push({ pid, late: now - r.end });
        a.rests[pid] = null;
      }
    }
  } else if (a.rest && now >= a.rest.end) {
    expired.push({ pid: validProfileId(a.profileId), late: now - a.rest.end });
    a.rest = null;
  }
  if (!expired.length) return;
  touchActive();
  if (!hasAnyRunningRest(a)) stopRestWatch();
  for (const item of expired) ui.onRestDone(item.late, item.pid);
}
export function startRest(sec, label = '', profileId = null) {
  const a = S.active;
  if (!a || !(sec > 0)) return;
  const now = Date.now();
  const timer = { start: now, end: now + sec * 1000, total: sec, label };
  if (isDuoActive(a)) {
    const pid = validProfileId(profileId);
    if (!a.rests) a.rests = { p1: null, p2: null };
    a.rests[pid] = timer;
  } else {
    a.rest = timer;
  }
  touchActive();
  watchRest();
}
export function adjustRest(deltaSec, profileId = null) {
  const a = S.active;
  if (!a) return;
  const r = activeRestFor(a, isDuoActive(a) ? validProfileId(profileId) : null);
  if (!r) return;
  r.end += deltaSec * 1000;
  r.total = Math.max(1, r.total + deltaSec);
  if (r.end <= Date.now()) { skipRest(profileId); return; }
  touchActive();
}
export function skipRest(profileId = null) {
  const a = S.active;
  if (!a) return;
  if (isDuoActive(a)) {
    if (a.rests) a.rests[validProfileId(profileId)] = null;
  } else {
    a.rest = null;
  }
  if (!hasAnyRunningRest(a)) stopRestWatch();
  touchActive();
}

// ---------- bulk data (import / restore / wipe) ----------
export async function importBatch({ exercises = [], workouts = [] }) {
  for (const e of exercises) S.exercises.set(e.id, e);
  for (const w of workouts) S.workouts.push({ ...w, profileId: profileOfRecord(w) });
  S.workouts.sort((a, b) => b.startedAt - a.startedAt);
  if (S.storage === 'ok') {
    await db.putMany('exercises', exercises);
    await db.putMany('workouts', workouts.map((w) => ({ ...w, profileId: profileOfRecord(w) })));
  }
  emit('exercises', 'workouts');
}

export function snapshot() {
  return {
    exercises: [...S.exercises.values()],
    workouts: S.workouts,
    templates: S.templates,
    measurements: S.measurements,
    kv: {
      settings: S.settings,
      profile: S.profile,
      profiles: S.profiles,
      activeProfile: S.activeProfile,
      meta: S.meta,
    },
  };
}

export async function replaceAllData(data) {
  const normalized = migrateDataForDuo(data).data;
  const kv = { ...(normalized.kv || {}) };
  kv.meta = { ...(kv.meta || {}), seedVersion: 0, duoMigrated: 1 };
  delete kv.active;
  if (S.storage === 'ok') await db.replaceAll({ ...normalized, kv });
  const active = S.active;
  applyData({ ...normalized, kv });
  S.active = active; // keep a running workout
  mirrorActiveProfile();
  await ensureSeed();
  emit('exercises', 'workouts', 'templates', 'measurements', 'settings', 'profile', 'profiles', 'activeProfile', 'meta', 'active');
}
