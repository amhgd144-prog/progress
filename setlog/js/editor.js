// The workout/template editor: exercise blocks, stacked Duo lanes, set rows,
// set types, supersets and drag-and-drop reordering.
import {Previous, useFold, scrub} from './workout-controls.js';
import { tr } from './i18n.js';
import { html, useState, useRef, useEffect } from './lib.js';
import { Icon } from './icons.js';
import {
  S, previousSets, stats, startRest, addEntries, touchActive, exerciseView, patchExercise,
  getProfile, profileLabel, profileInitial, withProfileCalc, isDuoActive, validProfileId,
} from './store.js';
import {
  usesWeight, setIsValid, warmupSets, countsVolume, setVolume, isWorking, loggedFields, newRecords,
} from './calc.js';
import { newSetDraft, setToDraft, draftToSet } from './core/drafts.js';
import { duoEntryHasCompletedSets } from './core/duo.js';
import {
  setText, setLabels, SET_TYPE_NAME, wUnit, dUnit, volume as fmtVolume, w as fmtW,
} from './format.js';
import {
  uid, fmtDigits, fmtClock, parseNum, fmtNum, plural, numToInput,
} from './util.js';
import {
  actionSheet, promptDialog, toast, openScreenModal, openDialog, confirmDialog, NavBar, useForce, push, closeSheet,
} from './ui.js';
import { pickExercises } from './pickers.js';
import { openTools } from './tools.js';

const SS_COLORS = ['var(--accent)', '#eb6834', '#1baf7a', '#d55181', '#8a6fe0'];
const REST_CHOICES = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

const fieldsFor = loggedFields;

/** Copy a placeholder value into a set, with the stored number behind it (no rounding drift). */
function fillFrom(set, f, ph) {
  set[f] = ph[f];
  if (ph.orig && ph.orig[f]) set.orig = { ...(set.orig || {}), [f]: ph.orig[f] };
}

/** The template a draft belongs to (for "previous values from the same template"). */
const draftTemplateId = (draft) => (draft.kind === 'template' ? draft.id : draft.templateId || null);

export function restFor(entry, ex, lane = null) {
  if (lane && lane.restSec !== null && lane.restSec !== undefined) return lane.restSec;
  if (entry.restSec !== null && entry.restSec !== undefined) return entry.restSec;
  if (ex && ex.restSec !== null && ex.restSec !== undefined) return ex.restSec;
  return S.settings.defaultRest;
}

/** Placeholder strings + "previous" sets for each row of an entry or Duo lane. */
function computePrev(sets, prevSets) {
  const st = S.settings;
  const prevWarm = (prevSets || []).filter((s) => s.type === 'warmup');
  const prevWork = (prevSets || []).filter((s) => s.type !== 'warmup');
  let wi = 0;
  let ki = 0;
  let lastPh = null;
  return sets.map((s) => {
    const p = s.type === 'warmup' ? prevWarm[wi++] : prevWork[ki++];
    let ph;
    if (p) ph = setToDraft(p, st);
    else if (s.tpl) ph = setToDraft(s.tpl, st);
    else if (lastPh) ph = lastPh;
    else ph = { w: '', r: '', d: '', t: '' };
    lastPh = {
      w: s.w || ph.w, r: s.r || ph.r, d: s.d || ph.d, t: s.t || ph.t,
    };
    return { prev: p || null, ph };
  });
}

function collectPendingFromList(entries, getSets, profileId, templateId, skipFn = () => false) {
  const out = [];
  for (const entry of entries) {
    if (skipFn(entry)) continue;
    const ex = S.exercises.get(entry.exerciseId);
    if (!ex) continue;
    const sets = getSets(entry);
    const fields = fieldsFor(ex.category);
    const rows = computePrev(sets, previousSets(entry.exerciseId, { templateId, profileId }));
    sets.forEach((set, i) => {
      if (set.done || !fields.some((f) => String(set[f] || '').trim())) return;
      const filled = { ...set };
      for (const f of fields) if (!String(filled[f] || '').trim() && rows[i].ph[f]) fillFrom(filled, f, rows[i].ph);
      if (usesWeight(ex.category) && !String(filled.w || '').trim() && (ex.category === 'weighted_bw' || ex.category === 'assisted_bw')) filled.w = '0';
      if (setIsValid(draftToSet(filled, S.settings), ex.category)) out.push({ set, filled });
    });
  }
  return out;
}

/**
 * Unchecked sets with typed numbers for one profile (Duo) or a Solo draft.
 * Returns [{ set, filled }].
 */
export function pendingSetsForProfile(draft, profileId) {
  if (!draft) return [];
  const pid = validProfileId(profileId);
  if (isDuoActive(draft)) {
    return collectPendingFromList(
      draft.exercises,
      (e) => e.byProfile?.[pid]?.sets || [],
      pid,
      draftTemplateId(draft),
      (e) => !!e.byProfile?.[pid]?.skipped,
    );
  }
  return collectPendingFromList(draft.exercises, (e) => e.sets, pid, draftTemplateId(draft));
}

export function pendingSets(draft) {
  if (!draft) return [];
  const pid = isDuoActive(draft) ? 'p1' : validProfileId(draft.profileId || S.activeProfile);
  return pendingSetsForProfile(draft, pid);
}

export function WorkoutEditor({
  draft, mode, onChange, before = Infinity, excludeWorkoutId = null, profileId = null, header = null, footer = null,
}) {
  const duo = mode === 'active' && isDuoActive(draft);
  const soloPid = profileId ? validProfileId(profileId) : (draft.kind === 'workout' ? validProfileId(draft.profileId) : S.activeProfile);

  const [target,assign]=useState('both');
  const addExercises = async () => {
    const ids = await pickExercises({ multi: true });
    if (!ids || !ids.length) return;
    const n=draft.exercises.length;
    addEntries(draft, ids);
    if(duo && target!=='both') for(const e of draft.exercises.slice(n))e.byProfile[target==='p1'?'p2':'p1'].skipped=true;
    assign('both');
    onChange();
  };
  const ssIndex = new Map();
  for (const e of draft.exercises) if (e.supersetId && !ssIndex.has(e.supersetId)) ssIndex.set(e.supersetId, ssIndex.size);

  return html`<div class="editor">
    ${header}
    ${draft.exercises.map((entry, i) => {
      const ssColor = entry.supersetId ? SS_COLORS[ssIndex.get(entry.supersetId) % SS_COLORS.length] : null;
      const ssLetter = entry.supersetId ? String.fromCharCode(65 + ssIndex.get(entry.supersetId)) : null;
      if (duo) {
        return html`<${DuoExerciseBlock} key=${entry.id} entry=${entry} index=${i} draft=${draft}
          onChange=${onChange} before=${before} excludeWorkoutId=${excludeWorkoutId}
          ssColor=${ssColor} ssLetter=${ssLetter} />`;
      }
      return html`<${ExerciseBlock} key=${entry.id} entry=${entry} index=${i} draft=${draft} mode=${mode}
        profileId=${soloPid} onChange=${onChange} before=${before} excludeWorkoutId=${excludeWorkoutId}
        ssColor=${ssColor} ssLetter=${ssLetter} />`;
    })}
    ${!draft.exercises.length && html`<div class="empty" style="padding:28px 12px 8px">
      <h3>${mode === 'template' ? tr('Build your template') : tr('No exercises yet')}</h3>
      <p>${mode === 'template' ? tr('Add the exercises and sets you want to repeat.') : tr('Add the exercises you’re about to do. Your numbers from last time show up next to every set.')}</p></div>`}
    <div class="stack" style="margin-top:16px">
      ${duo&&html`<div class="seg">${['both','p1','p2'].map(id=>html`<button class=${target===id?'on':''} aria-pressed=${target===id} onClick=${()=>assign(id)}>${id==='both'?'Both':profileLabel(id)}</button>`)}</div>`}
      <button class="btn btn-tinted btn-block btn-lg" id="add-exercises"  onClick=${addExercises}><${Icon} name="plus" />${tr('Add exercises')}</button>
      ${footer}
    </div>
  </div>`;
}

// ---------- shared exercise-level actions (used by Solo and Duo cards) ----------
async function openSupersetMenu(entry, draft, onChange) {
  const others = draft.exercises.filter((e) => e !== entry);
  const target = await actionSheet({
    title: tr('Superset with'),
    actions: others.map((o) => ({ label: S.exercises.get(o.exerciseId)?.name || tr('Exercise'), value: o.id })),
  });
  if (!target) return;
  const other = draft.exercises.find((e) => e.id === target);
  const old = entry.supersetId;
  const id = other.supersetId || uid();
  other.supersetId = id;
  entry.supersetId = id;
  if (old && old !== id) {
    const left = draft.exercises.filter((e) => e.supersetId === old);
    if (left.length < 2) for (const e of left) e.supersetId = null;
  }
  const list = draft.exercises;
  list.splice(list.indexOf(entry), 1);
  const lastOfGroup = list.map((e, i2) => (e.supersetId === id ? i2 : -1)).filter((i2) => i2 >= 0).pop();
  list.splice(lastOfGroup + 1, 0, entry);
  onChange();
}

function removeSuperset(entry, draft, onChange) {
  const id = entry.supersetId;
  entry.supersetId = null;
  const rest2 = draft.exercises.filter((e) => e.supersetId === id);
  if (rest2.length < 2) for (const e of rest2) e.supersetId = null;
  onChange();
}

function replaceSharedExercise(entry, ex, id, onChange) {
  const nex = S.exercises.get(id);
  const sameKind = nex && fieldsFor(nex.category).join() === fieldsFor(ex.category).join();
  delete entry.category;
  entry.exerciseId = id;
  const resetSets = (sets) => {
    if (!sameKind) for (const s of sets) { s.w = ''; s.r = ''; s.d = ''; s.t = ''; s.done = false; delete s.orig; }
    for (const s of sets) delete s.tpl;
  };
  if (entry.byProfile) {
    for (const lane of Object.values(entry.byProfile)) {
      if (!lane) continue;
      resetSets(lane.sets);
      lane.restSec = null;
      if (nex && !focusOptions(nex.category).includes(lane.focus)) lane.focus = null;
    }
  } else {
    resetSets(entry.sets);
  }
  entry.restSec = null;
  if (nex && !focusOptions(nex.category).includes(entry.focus)) entry.focus = null;
  onChange();
}

// ---------- Duo Mode exercise card (both users stacked inside one card) ----------
function DuoExerciseBlock({
  entry, draft, onChange, before, excludeWorkoutId, ssColor, ssLetter,
}) {
  const ex = exerciseView(draft, entry.exerciseId);
  if (!ex) return null;
  const cat = entry.category || ex.category;
  const rest = restFor(entry, ex);
  const fold=useFold(entry,null,true);
  const pIds = draft.profileIds || ['p1', 'p2'];

  const sharedMenu = async () => {
    const isBarbell = cat === 'barbell';
    const inSuperset = !!entry.supersetId;
    const others = draft.exercises.filter((e) => e !== entry);
    const choice = await actionSheet({
      title: ex.name,
      actions: [
        { label: ex.pinnedNote ? tr('Edit pinned note') : tr('Pin a note to this exercise'), value: 'pin', icon: 'pin' },
        { label: tr('Replace exercise'), value: 'replace', icon: 'swap' },
        others.length ? { label: inSuperset ? tr('Change superset') : tr('Superset with…'), value: 'superset', icon: 'link' } : null,
        inSuperset ? { label: tr('Remove from superset'), value: 'unsuperset', icon: 'unlink' } : null,
        { label: tr('Shared rest timer: {time}', { time: rest ? fmtClock(rest) : tr('off') }), value: 'rest', icon: 'timer' },
        isBarbell ? { label: tr('Plate calculator'), value: 'plates', icon: 'plate' } : null,
        draft.exercises.length > 1 ? { label: tr('Reorder exercises'), value: 'reorder', icon: 'reorder' } : null,
        { label: tr('History & records'), value: 'info', icon: 'history' },
        ...pIds.filter(id=>entry.byProfile[id].skipped).map(id=>({label:'Add back · '+profileLabel(id),value:id})),
        { label: 'Remove entire exercise', value: 'remove', destructive: true, icon: 'trash' },
      ],
    });
    if (!choice) return;
    if(pIds.includes(choice)){entry.byProfile[choice].skipped=false;onChange();return;}
    if (choice === 'pin') {
      const v = await promptDialog({
        title: tr('Pinned note'),
        message: tr('Shown every time you do this exercise.'),
        value: ex.pinnedNote || '',
        placeholder: tr('Seat height 4, grip on the rings…'),
        multiline: true,
      });
      if (v !== null) { patchExercise(draft, ex.id, { pinnedNote: v.trim() }); onChange(); }
    }
    if (choice === 'replace') {
      const id = await pickExercises({ multi: false, title: tr('Replace exercise') });
      if (id) replaceSharedExercise(entry, ex, id, onChange);
    }
    if (choice === 'superset') await openSupersetMenu(entry, draft, onChange);
    if (choice === 'unsuperset') removeSuperset(entry, draft, onChange);
    if (choice === 'rest') {
      const v = await actionSheet({
        title: `${tr('Rest timer')} · ${ex.name}`,
        message: tr('Starts when you check off a set. Saved for this exercise.'),
        actions: REST_CHOICES.map((sec) => ({ label: sec ? fmtClock(sec) : tr('Off'), value: String(sec), checked: rest === sec })),
      });
      if (v === undefined) return;
      entry.restSec = +v;
      patchExercise(draft, ex.id, { restSec: +v });
      onChange();
    }
    if (choice === 'plates') openTools({ tab: 'plates' });
    if (choice === 'reorder') reorder(draft, onChange);
    if (choice === 'info') { closeSheet(); push('exercise', { id: ex.id }); }
    if (choice === 'remove') {
      if(!await confirmDialog({title:'Remove '+ex.name+'?',message:'All sets in this card will be removed.',ok:'Remove',destructive:true}))return;
      const i = draft.exercises.indexOf(entry);
      draft.exercises.splice(i, 1);
      onChange();
      toast(tr('{name} removed', { name: ex.name }), { action: { label: tr('Undo'), fn: () => { draft.exercises.splice(i, 0, entry); onChange(); } } });
    }
  };

  return html`<section class=${'ex-block duo' + (ssColor ? ' superset' : '')} style=${ssColor ? `--ss-color:${ssColor}` : ''} aria-label=${ex.name}>
    <div class="ex-head">
      ${fold.button}<button class="ex-title" onClick=${sharedMenu}>${ex.name}</button>
      <button class="icon-btn accent" onClick=${sharedMenu} aria-label=${tr('Options for {name}', { name: ex.name })}><${Icon} name="more" /></button>
    </div>
    ${fold.closed ? html`<div class="fold-text">${fold.summary}</div>` : html`<div>
    ${(ssLetter || rest > 0) && html`<div class="ex-tags">
      ${ssLetter && html`<span class="tag ss" style=${`color:${ssColor};background:color-mix(in srgb, ${ssColor} 14%, transparent)`}><${Icon} name="link" />${tr('Superset {letter}', { letter: ssLetter })}</span>`}
      ${rest > 0 && html`<span class="tag"><${Icon} name="timer" />${fmtClock(rest)}</span>`}
    </div>`}
    ${ex.pinnedNote && html`<div class="pinned"><${Icon} name="pin" /><span>${ex.pinnedNote}</span></div>`}
    <div class="duo-lanes">
      ${pIds.every(id=>entry.byProfile[id].skipped)&&html`<button class="btn btn-block" onClick=${sharedMenu}>Skipped by both · Add back…</button>`}
      ${pIds.filter(pid=>!entry.byProfile[pid].skipped).map((pid) => html`<${DuoLane} key=${pid} pid=${pid} entry=${entry} ex=${ex} draft=${draft}
        onChange=${onChange} before=${before} excludeWorkoutId=${excludeWorkoutId} />`)}
    </div>
    </div>`}
  </section>`;
}

function DuoLane({ pid, entry, ex, draft, onChange, before, excludeWorkoutId }) {
  const lane = entry.byProfile[pid];
  const prof = getProfile(pid);
  const name = profileLabel(pid);
  const cat = entry.category || ex.category;
  const [shakeId, setShakeId] = useState(null);
  if (!lane) return null;

  const prevSets = previousSets(entry.exerciseId, {
    before, excludeWorkoutId, templateId: draftTemplateId(draft), profileId: pid,
  });
  const rows = computePrev(lane.sets, prevSets);
  const labels = setLabels(lane.sets);
  const fields = fieldsFor(cat);
  const one = fields.length === 1;
  const bests = stats(pid).bests.get(entry.exerciseId);
  const rest = restFor(entry, ex, lane);
  const doneCount = lane.sets.filter((s) => s.done).length;

  const addSet = () => {
    const last = lane.sets[lane.sets.length - 1];
    lane.sets.push(newSetDraft(last && last.type === 'drop' ? 'drop' : 'normal'));
    onChange();
  };
  const removeSet = (set) => {
    const i = lane.sets.indexOf(set);
    if (i < 0) return;
    lane.sets.splice(i, 1);
    onChange();
    toast(tr('Set deleted ({name})', { name }), { action: { label: tr('Undo'), fn: () => { lane.sets.splice(i, 0, set); onChange(); } } });
  };
  const toggleDone = (set, i) => {
    if (set.done) { set.done = false; onChange(); return; }
    const ph = rows[i].ph;
    for (const f of fields) if (!String(set[f] || '').trim() && ph[f]) fillFrom(set, f, ph);
    if (usesWeight(cat) && !String(set.w || '').trim() && (cat === 'weighted_bw' || cat === 'assisted_bw')) set.w = '0';
    const c = draftToSet(set, S.settings);
    if (!setIsValid(c, cat)) {
      setShakeId(set.id);
      setTimeout(() => setShakeId(null), 400);
      const msg = cat === 'weight_time' ? (c.t > 0 ? 'Enter the weight first' : 'Enter time first') : usesWeight(cat) ? (c.r > 0 ? 'Enter the weight first' : 'Enter reps first')
        : cat === 'reps' ? 'Enter reps first' : cat === 'cardio' ? 'Enter distance or time first' : 'Enter a time first';
      toast(tr(msg));
      onChange();
      return;
    }
    set.done = true;
    onChange();
    // inside a superset, start this person's timer after their last non-skipped exercise of the round
    if (entry.supersetId) {
      const group = draft.exercises.filter((e) => e.supersetId === entry.supersetId && !e.byProfile?.[pid]?.skipped);
      if (group.length && group[group.length - 1] !== entry) return;
    }
    if (rest > 0) startRest(set.type === 'warmup' ? Math.min(rest, 60) : rest, ex.name, pid);
  };
  const copyPrev = (set, i) => {
    const p = rows[i].prev;
    if (!p || set.done) return;
    const d = setToDraft(p, S.settings);
    for (const f of fields) fillFrom(set, f, d);
    onChange();
  };
  const setMenu = async (set, i) => {
    const choice = await actionSheet({
      title: tr('Set {label} ({name})', { label: labels[i], name }),
      actions: [
        ...['normal', 'warmup', 'drop', 'failure'].map((t) => ({ label: SET_TYPE_NAME[t], value: t, checked: set.type === t })),
        usesWeight(cat) || cat === 'reps' ? { label: set.rpe ? `RPE (${set.rpe})` : tr('Add RPE'), value: 'rpe' } : null,
        { label: tr('Delete set'), value: 'delete', destructive: true },
      ],
    });
    if (!choice) return;
    if (choice === 'delete') { removeSet(set); return; }
    if (choice === 'rpe') {
      const v = await actionSheet({
        title: tr('Rate of perceived exertion'),
        message: tr('10 = nothing left, 8 = two reps left'),
        actions: [...[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((n) => ({ label: fmtNum(n, 1), value: String(n), checked: parseNum(set.rpe) === n })),
          set.rpe ? { label: tr('Clear RPE'), value: 'clear', destructive: true } : null],
      });
      if (!v) return;
      set.rpe = v === 'clear' ? '' : v;
      onChange();
      return;
    }
    set.type = choice;
    onChange();
  };
  const addWarmups = () => {
    const firstWorkIdx = lane.sets.findIndex((s) => s.type !== 'warmup');
    const src = firstWorkIdx >= 0 ? (parseNum(lane.sets[firstWorkIdx].w) ?? parseNum(rows[firstWorkIdx].ph.w)) : null;
    if (!src) { toast(tr('Enter the weight of {name}’s first working set first', { name })); return; }
    const st = S.settings;
    const ws = warmupSets(src, st.bar, st.plates, cat === 'barbell', st.warmup, st.unit === 'lb' ? 5 : 2);
    if (!ws.length) { toast(tr('That weight is too light for warm-up sets')); return; }
    const existing = lane.sets.filter((s) => s.type === 'warmup' && !s.done);
    lane.sets = lane.sets.filter((s) => !existing.includes(s));
    const newSets = ws.map((x) => newSetDraft('warmup', { w: numToInput(x.w), r: String(x.r) }));
    lane.sets.unshift(...newSets);
    onChange();
    toast(tr('{n} warm-up sets added ({name})', { n: ws.length, name }));
  };
  const skipLane = async () => {
    if (duoEntryHasCompletedSets(entry, pid)) {
      const ok = await confirmDialog({
        title: tr('Skip this exercise?'),
        message: tr('Completed sets for {name} won’t be saved when you finish. You can resume it anytime.', { name }),
        ok: tr('Skip'), cancel: tr('Cancel'), destructive: true,
      });
      if (!ok) return;
    }
    lane.skipped = true;
    onChange();
    toast(tr('Exercise skipped for {name}', { name }), { action: { label: tr('Undo'), fn: () => { lane.skipped = false; onChange(); } } });
  };
  const laneMenu = async () => {
    const isBarbell = cat === 'barbell';
    const defRest = restFor(entry, ex, null);
    const choice = await actionSheet({
      title: `${name} · ${ex.name}`,
      actions: [
        { label: lane.showNotes ? tr('Remove note') : tr('Add note'), value: 'note', icon: 'note' },
        { label: tr('Rest timer for {name}: {time}', { name, time: rest ? fmtClock(rest) : tr('off') }), value: 'rest', icon: 'timer' },
        usesWeight(cat) && cat !== 'weight_time' && cat !== 'assisted_bw' ? { label: tr('Add warm-up sets'), value: 'warmup', icon: 'flame' } : null,
        isBarbell ? { label: tr('Plate calculator'), value: 'plates', icon: 'plate' } : null,
        { label:'Replace for '+name,value:'individual' },
        { label:'Remove for '+name,value:'individualRemove',destructive:true },
        { label: tr('Skip exercise'), value: 'skip', destructive: true, icon: 'minus' },
      ],
    });
    if (!choice) return;
    if (choice === 'note') { lane.showNotes = !lane.showNotes; if (!lane.showNotes) lane.notes = ''; onChange(); }
    if (choice === 'rest') {
      const v = await actionSheet({
        title: tr('Rest timer ({name})', { name }),
        message: tr('Starts when {name} checks off a set. Saved for this workout only.', { name }),
        actions: [
          { label: tr('Use default ({time})', { time: defRest ? fmtClock(defRest) : tr('off') }), value: 'default', checked: lane.restSec === null || lane.restSec === undefined },
          ...REST_CHOICES.map((sec) => ({ label: sec ? fmtClock(sec) : tr('Off'), value: String(sec), checked: lane.restSec === sec })),
        ],
      });
      if (v === undefined) return;
      lane.restSec = v === 'default' ? null : +v;
      onChange();
    }
    if (choice === 'warmup') addWarmups();
    if (choice === 'plates') {
      const firstWork = lane.sets.find((s) => s.type !== 'warmup');
      const i = lane.sets.indexOf(firstWork);
      const v = firstWork ? parseNum(firstWork.w) ?? parseNum(rows[i]?.ph.w) : null;
      openTools({ tab: 'plates', weight: v !== null && v !== undefined ? (wUnit() === 'lb' ? v * 0.45359237 : v) : undefined });
    }
    if(choice==='individual'||choice==='individualRemove'){
      const ids=choice==='individual'?await pickExercises({multi:true}):[];
      if(choice==='individual'&&!ids?.length)return;
      if(!await confirmDialog({title:'Remove '+ex.name+' for '+name+'?',message:'Their sets on this card will be excluded.',ok:'Remove',destructive:true}))return;
      const i=draft.exercises.indexOf(entry);
      lane.skipped=true;
      if(ids.length){
        const n=draft.exercises.length;
        addEntries(draft,ids);
        const added=draft.exercises.splice(n);
        for(const item of added)item.byProfile[pid==='p1'?'p2':'p1'].skipped=true;
        draft.exercises.splice(i+1,0,...added);
      }
      onChange();return;
    }
    if (choice === 'skip') await skipLane();
  };

  const focusOpts = focusOptions(cat);
  const focus = focusOpts.includes(lane.focus) ? lane.focus : null;
  const focusVals = focusOpts.length ? focusValues(lane.sets, rows, cat, prevSets, pid) : null;
  const pickFocus = async () => {
    const v = await openDialog((close) => html`<${FocusDialog} close=${close} options=${focusOpts} values=${focusVals} current=${focus} />`);
    if (v === undefined) return;
    lane.focus = v || null;
    onChange();
  };

  const wLabel = (cat === 'assisted_bw' ? '−' : cat === 'weighted_bw' ? '+' : '') + wUnit().toUpperCase();
  const headers = cat === 'weight_time' ? [wLabel, tr('Time')] : usesWeight(cat) ? [wLabel, tr('Reps')] : cat === 'reps' ? [tr('Reps')] : cat === 'cardio' ? [dUnit().toUpperCase(), tr('Time')] : [tr('Time')];
  const gridCls = 'set-grid';

  return html`<div class="duo-lane" style=${`--user-color:${prof.color}`} data-profile=${pid}>
    <div class="duo-lane-head">
      <button class="duo-lane-name grow" onClick=${laneMenu}>
        <span class="ini" aria-hidden="true">${profileInitial(pid)}</span>
        <span class="ellipsis">${name}</span>
      </button>
      ${lane.sets.length > 0 && html`<span class="muted small tnum">${doneCount}/${lane.sets.length}</span>`}
      ${lane.restSec !== null && lane.restSec !== undefined && lane.restSec !== restFor(entry, ex, null) && html`<span class="tag">${lane.restSec ? fmtClock(lane.restSec) : tr('off')}</span>`}
      ${focusOpts.length > 0 && html`<button class=${'focus-btn' + (focus ? ' on' : '')} onClick=${pickFocus}
        aria-label=${focus ? `${FOCUS_LABEL[focus]}: ${fmtFocus(focus, focusVals)}` : tr('Focus metric for {ex} ({name})', { ex: ex.name, name })}>
        <${Icon} name="trend" />${focus && html`<span class="tnum">${fmtFocus(focus, focusVals)}</span>`}</button>`}
      <button class="icon-btn" onClick=${laneMenu} aria-label=${tr('Options for {ex} ({name})', { ex: ex.name, name })}><${Icon} name="more" /></button>
    </div>
    <${Previous} pid=${pid} entry=${entry} lane=${lane} cat=${cat} rows=${rows} prevSets=${prevSets} before=${before} onChange=${onChange}/>
    ${lane.showNotes && html`<div class="ex-note"><textarea class="textarea" rows="1" placeholder=${tr('Note for {name}', { name })}
      value=${lane.notes} onInput=${(e) => { lane.notes = e.target.value; onChange(); }}></textarea></div>`}
    <div class="set-table" role="table">
      <div class=${gridCls + (one ? ' one' : '') + ' set-hdr'} role="row">
        <div>${tr('Set')}</div><div>${tr('Previous')}</div>${headers.map((h) => html`<div key=${h}>${h}</div>`)}<div></div>
      </div>
      ${lane.sets.map((set, i) => html`<${SetRow} step=${ex.increment||2.5} key=${set.id} set=${set} i=${i} label=${labels[i]} cat=${cat} fields=${fields}
        gridCls=${gridCls + (one ? ' one' : '')} showCheck=${true} row=${rows[i]} shake=${shakeId === set.id} bests=${bests}
        profileId=${pid} userName=${name}
        onInput=${onChange} onToggle=${() => toggleDone(set, i)} onMenu=${() => setMenu(set, i)}
        onPrev=${() => copyPrev(set, i)} onDelete=${() => removeSet(set)} />`)}
    </div>
    <button class="btn btn-sm btn-block add-set" onClick=${addSet}><${Icon} name="plus" />${tr('Add set')}</button>
  </div>`;
}

// ---------- Solo / Template / Edit Workout exercise block ----------
function ExerciseBlock({
  entry, draft, mode, profileId, onChange, before, excludeWorkoutId, ssColor, ssLetter,
}) {
  const ex = exerciseView(draft, entry.exerciseId);
  const [shakeId, setShakeId] = useState(null);
  if (!ex) return null;
  const pid = validProfileId(profileId);
  const cat = entry.category || ex.category;
  const prevSets = previousSets(entry.exerciseId, { before, excludeWorkoutId, templateId: draftTemplateId(draft), profileId: pid });
  const rows = computePrev(entry.sets, prevSets);
  const labels = setLabels(entry.sets);
  const showCheck = mode === 'active';
  const fold=useFold(entry,pid,showCheck);
  const fields = fieldsFor(cat);
  const one = fields.length === 1;
  const bests = stats(pid).bests.get(entry.exerciseId);
  const rest = restFor(entry, ex);

  const addSet = () => {
    const last = entry.sets[entry.sets.length - 1];
    entry.sets.push(newSetDraft(last && last.type === 'drop' ? 'drop' : 'normal'));
    onChange();
  };
  const removeSet = (set) => {
    const i = entry.sets.indexOf(set);
    if (i < 0) return;
    entry.sets.splice(i, 1);
    onChange();
    toast(tr('Set deleted'), { action: { label: tr('Undo'), fn: () => { entry.sets.splice(i, 0, set); onChange(); } } });
  };

  const toggleDone = (set, i) => {
    if (set.done) { set.done = false; onChange(); return; }
    const ph = rows[i].ph;
    for (const f of fields) if (!String(set[f] || '').trim() && ph[f]) fillFrom(set, f, ph);
    if (usesWeight(cat) && !String(set.w || '').trim() && (cat === 'weighted_bw' || cat === 'assisted_bw')) set.w = '0';
    const c = draftToSet(set, S.settings);
    if (!setIsValid(c, cat)) {
      setShakeId(set.id);
      setTimeout(() => setShakeId(null), 400);
      const msg = cat === 'weight_time' ? (c.t > 0 ? 'Enter the weight first' : 'Enter time first') : usesWeight(cat) ? (c.r > 0 ? 'Enter the weight first' : 'Enter reps first')
        : cat === 'reps' ? 'Enter reps first' : cat === 'cardio' ? 'Enter distance or time first' : 'Enter a time first';
      toast(tr(msg));
      onChange();
      return;
    }
    set.done = true;
    onChange();
    if (entry.supersetId) {
      const group = draft.exercises.filter((e) => e.supersetId === entry.supersetId);
      if (group[group.length - 1] !== entry) return;
    }
    if (rest > 0) startRest(set.type === 'warmup' ? Math.min(rest, 60) : rest, ex.name, pid);
  };

  const setMenu = async (set, i) => {
    const choice = await actionSheet({
      title: tr('Set {label}', { label: labels[i] }),
      actions: [
        ...['normal', 'warmup', 'drop', 'failure'].map((t) => ({ label: SET_TYPE_NAME[t], value: t, checked: set.type === t })),
        usesWeight(cat) || cat === 'reps' ? { label: set.rpe ? `RPE (${set.rpe})` : tr('Add RPE'), value: 'rpe' } : null,
        { label: tr('Delete set'), value: 'delete', destructive: true },
      ],
    });
    if (!choice) return;
    if (choice === 'delete') { removeSet(set); return; }
    if (choice === 'rpe') {
      const v = await actionSheet({
        title: tr('Rate of perceived exertion'),
        message: tr('10 = nothing left, 8 = two reps left'),
        actions: [...[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((n) => ({ label: fmtNum(n, 1), value: String(n), checked: parseNum(set.rpe) === n })),
          set.rpe ? { label: tr('Clear RPE'), value: 'clear', destructive: true } : null],
      });
      if (!v) return;
      set.rpe = v === 'clear' ? '' : v;
      onChange();
      return;
    }
    set.type = choice;
    onChange();
  };

  const copyPrev = (set, i) => {
    const p = rows[i].prev;
    if (!p || set.done) return;
    const d = setToDraft(p, S.settings);
    for (const f of fields) fillFrom(set, f, d);
    onChange();
  };

  const menu = async () => {
    const isBarbell = cat === 'barbell';
    const inSuperset = !!entry.supersetId;
    const others = draft.exercises.filter((e) => e !== entry);
    const choice = await actionSheet({
      title: ex.name,
      actions: [
        { label: entry.showNotes ? tr('Remove note') : tr('Add note'), value: 'note', icon: 'note' },
        { label: ex.pinnedNote ? tr('Edit pinned note') : tr('Pin a note to this exercise'), value: 'pin', icon: 'pin' },
        { label: tr('Replace exercise'), value: 'replace', icon: 'swap' },
        others.length ? { label: inSuperset ? tr('Change superset') : tr('Superset with…'), value: 'superset', icon: 'link' } : null,
        inSuperset ? { label: tr('Remove from superset'), value: 'unsuperset', icon: 'unlink' } : null,
        { label: tr('Rest timer: {time}', { time: rest ? fmtClock(rest) : tr('off') }), value: 'rest', icon: 'timer' },
        usesWeight(cat) && cat !== 'weight_time' && cat !== 'assisted_bw' ? { label: tr('Add warm-up sets'), value: 'warmup', icon: 'flame' } : null,
        isBarbell ? { label: tr('Plate calculator'), value: 'plates', icon: 'plate' } : null,
        draft.exercises.length > 1 ? { label: tr('Reorder exercises'), value: 'reorder', icon: 'reorder' } : null,
        { label: tr('History & records'), value: 'info', icon: 'history' },
        { label: tr('Remove exercise'), value: 'remove', destructive: true, icon: 'trash' },
      ],
    });
    if (!choice) return;
    if (choice === 'note') { entry.showNotes = !entry.showNotes; if (!entry.showNotes) entry.notes = ''; onChange(); }
    if (choice === 'pin') {
      const v = await promptDialog({ title: tr('Pinned note'), message: tr('Shown every time you do this exercise.'), value: ex.pinnedNote || '', placeholder: tr('Seat height 4, grip on the rings…'), multiline: true });
      if (v !== null) { patchExercise(draft, ex.id, { pinnedNote: v.trim() }); onChange(); }
    }
    if (choice === 'replace') {
      const id = await pickExercises({ multi: false, title: tr('Replace exercise') });
      if (id) replaceSharedExercise(entry, ex, id, onChange);
    }
    if (choice === 'superset') await openSupersetMenu(entry, draft, onChange);
    if (choice === 'unsuperset') removeSuperset(entry, draft, onChange);
    if (choice === 'rest') {
      const v = await actionSheet({
        title: `${tr('Rest timer')} · ${ex.name}`,
        message: tr('Starts when you check off a set. Saved for this exercise.'),
        actions: REST_CHOICES.map((sec) => ({ label: sec ? fmtClock(sec) : tr('Off'), value: String(sec), checked: rest === sec })),
      });
      if (v === undefined) return;
      entry.restSec = +v;
      patchExercise(draft, ex.id, { restSec: +v });
      onChange();
    }
    if (choice === 'warmup') addWarmups();
    if (choice === 'plates') {
      const firstWork = entry.sets.find((s) => s.type !== 'warmup');
      const i = entry.sets.indexOf(firstWork);
      const v = firstWork ? parseNum(firstWork.w) ?? parseNum(rows[i]?.ph.w) : null;
      openTools({ tab: 'plates', weight: v !== null && v !== undefined ? (wUnit() === 'lb' ? v * 0.45359237 : v) : undefined });
    }
    if (choice === 'reorder') reorder(draft, onChange);
    if (choice === 'info') {
      if (mode === 'active') closeSheet();
      push('exercise', { id: ex.id });
    }
    if (choice === 'remove') {
      if(!await confirmDialog({title:'Remove '+ex.name+'?',message:'All sets in this card will be removed.',ok:'Remove',destructive:true}))return;
      const i = draft.exercises.indexOf(entry);
      draft.exercises.splice(i, 1);
      onChange();
      toast(tr('{name} removed', { name: ex.name }), { action: { label: tr('Undo'), fn: () => { draft.exercises.splice(i, 0, entry); onChange(); } } });
    }
  };

  const addWarmups = () => {
    const firstWorkIdx = entry.sets.findIndex((s) => s.type !== 'warmup');
    const src = firstWorkIdx >= 0 ? (parseNum(entry.sets[firstWorkIdx].w) ?? parseNum(rows[firstWorkIdx].ph.w)) : null;
    if (!src) { toast(tr('Enter the weight of your first working set first')); return; }
    const st = S.settings;
    const ws = warmupSets(src, st.bar, st.plates, cat === 'barbell', st.warmup, st.unit === 'lb' ? 5 : 2);
    if (!ws.length) { toast(tr('That weight is too light for warm-up sets')); return; }
    const existing = entry.sets.filter((s) => s.type === 'warmup' && !s.done);
    entry.sets = entry.sets.filter((s) => !existing.includes(s));
    const newSets = ws.map((x) => newSetDraft('warmup', { w: numToInput(x.w), r: String(x.r) }));
    entry.sets.unshift(...newSets);
    onChange();
    toast(tr('{n} warm-up sets added', { n: ws.length }));
  };

  const focusOpts = focusOptions(cat);
  const focus = focusOpts.includes(entry.focus) ? entry.focus : null;
  const focusVals = focusOpts.length ? focusValues(entry.sets, rows, cat, prevSets, pid) : null;
  const pickFocus = async () => {
    const v = await openDialog((close) => html`<${FocusDialog} close=${close} options=${focusOpts} values=${focusVals} current=${focus} />`);
    if (v === undefined) return;
    entry.focus = v || null;
    onChange();
  };

  const wLabel = (cat === 'assisted_bw' ? '−' : cat === 'weighted_bw' ? '+' : '') + wUnit().toUpperCase();
  const headers = cat === 'weight_time' ? [wLabel, tr('Time')] : usesWeight(cat) ? [wLabel, tr('Reps')] : cat === 'reps' ? [tr('Reps')] : cat === 'cardio' ? [dUnit().toUpperCase(), tr('Time')] : [tr('Time')];
  const gridCls = 'set-grid' + (one ? ' one' : '') + (showCheck ? '' : ' no-check');
  const doneCount = entry.sets.filter((s) => s.done).length;

  return html`<section class=${'ex-block' + (ssColor ? ' superset' : '')} style=${ssColor ? `--ss-color:${ssColor}` : ''} aria-label=${ex.name}>
    <div class="ex-head">
      ${fold.button}<button class="ex-title" onClick=${menu}>${ex.name}</button>
      ${showCheck && entry.sets.length > 0 && html`<span class="muted small tnum" style="margin-right:2px">${doneCount}/${entry.sets.length}</span>`}
      ${focusOpts.length > 0 && html`<button class=${'focus-btn' + (focus ? ' on' : '')} onClick=${pickFocus}
        aria-label=${focus ? `${FOCUS_LABEL[focus]}: ${fmtFocus(focus, focusVals)}` : tr('Focus metric for {name}', { name: ex.name })}>
        <${Icon} name="trend" />${focus && html`<span class="tnum">${fmtFocus(focus, focusVals)}</span>`}</button>`}
      <button class="icon-btn accent" onClick=${menu} aria-label=${tr('Options for {name}', { name: ex.name })}><${Icon} name="more" /></button>
    </div>
    ${fold.closed ? html`<div class="fold-text">${fold.summary}</div>` : html`<div>
    ${(ssLetter || (rest > 0 && showCheck)) && html`<div class="ex-tags">
      ${ssLetter && html`<span class="tag ss" style=${`color:${ssColor};background:color-mix(in srgb, ${ssColor} 14%, transparent)`}><${Icon} name="link" />${tr('Superset {letter}', { letter: ssLetter })}</span>`}
      ${showCheck && rest > 0 && html`<span class="tag"><${Icon} name="timer" />${fmtClock(rest)}</span>`}
    </div>`}
    ${ex.pinnedNote && html`<div class="pinned"><${Icon} name="pin" /><span>${ex.pinnedNote}</span></div>`}
    ${showCheck&&html`<${Previous} pid=${pid} entry=${entry} lane=${entry} cat=${cat} rows=${rows} prevSets=${prevSets} before=${before} onChange=${onChange}/>`}
    ${entry.showNotes && html`<div class="ex-note"><textarea class="textarea" rows="2" placeholder=${tr('Note for this exercise')}
      value=${entry.notes} onInput=${(e) => { entry.notes = e.target.value; onChange(); }}></textarea></div>`}
    <div class="set-table" role="table">
      <div class=${gridCls + ' set-hdr'} role="row">
        <div>${tr('Set')}</div><div>${tr('Previous')}</div>${headers.map((h) => html`<div key=${h}>${h}</div>`)}${showCheck && html`<div></div>`}
      </div>
      ${entry.sets.map((set, i) => html`<${SetRow} step=${ex.increment||2.5} key=${set.id} set=${set} i=${i} label=${labels[i]} cat=${cat} fields=${fields}
        gridCls=${gridCls} showCheck=${showCheck} row=${rows[i]} shake=${shakeId === set.id} bests=${bests}
        profileId=${pid} userName=${null}
        onInput=${onChange} onToggle=${() => toggleDone(set, i)} onMenu=${() => setMenu(set, i)}
        onPrev=${() => copyPrev(set, i)} onDelete=${() => removeSet(set)} />`)}
    </div>
    <button class="btn btn-sm btn-block add-set" onClick=${addSet}><${Icon} name="plus" />${tr('Add set')}</button>
    </div>`}
  </section>`;
}

// ---------- focus metric ----------
const FOCUS_LABEL = {
  volume: tr('Total volume'), volumeChange: tr('Volume increase'), reps: tr('Total reps'), weightPerRep: tr('Weight/rep'), repsChange: tr('Reps increase'),
};
function focusOptions(cat) {
  if (usesWeight(cat) && countsVolume(cat)) return ['volume', 'volumeChange', 'reps', 'weightPerRep'];
  if (cat === 'reps' || cat === 'assisted_bw') return ['reps', 'repsChange'];
  return [];
}
function focusValues(sets, rows, cat, prevSets, profileId) {
  const st = S.settings;
  const now = Date.now();
  return withProfileCalc(profileId, () => {
    const cur = sets.map((s, i) => draftToSet({ ...s, w: s.w || rows[i].ph.w, r: s.r || rows[i].ph.r }, st))
      .filter((s) => isWorking(s) && s.r > 0);
    const prev = (prevSets || []).filter((s) => isWorking(s) && s.r > 0);
    const sum = (list, f) => list.reduce((a, s) => a + f(s), 0);
    const vol = sum(cur, (s) => setVolume(s, cat, now));
    const pvol = sum(prev, (s) => setVolume(s, cat, now));
    const reps = sum(cur, (s) => s.r);
    const preps = sum(prev, (s) => s.r);
    return {
      volume: vol,
      volumeChange: pvol > 0 && vol > 0 ? (vol - pvol) / pvol : null,
      reps,
      weightPerRep: reps > 0 && vol > 0 ? vol / reps : null,
      repsChange: preps > 0 && reps > 0 ? (reps - preps) / preps : null,
    };
  });
}
function fmtFocus(key, v) {
  const x = v[key];
  if (x === null || x === undefined) return '—';
  if (key === 'volume') return fmtVolume(x);
  if (key === 'reps') return plural(x, 'rep');
  if (key === 'weightPerRep') return `${fmtW(x, 1)} ${wUnit()}`;
  const pct = Math.round(x * 100);
  return `${pct > 0 ? '+' : pct < 0 ? '−' : '±'}${Math.abs(pct)}%`;
}
function FocusDialog({ close, options, values, current }) {
  const [help, setHelp] = useState(false);
  return html`<div class="dialog focus-dialog" role="dialog" aria-label=${tr('Set a focus metric')}>
    <div class="focus-head"><h3>${tr('Set a focus metric')}</h3>
      <button class="icon-btn" aria-label=${tr('What is this?')} onClick=${() => setHelp(!help)}><span class="q">?</span></button></div>
    ${help && html`<p class="small">${tr('The number you want to push for this exercise. It shows next to the name and updates as you log; increases compare with last time. Tap it again to turn it off.')}</p>`}
    <div class="focus-list">${options.map((k) => html`<button class=${'focus-row' + (current === k ? ' on' : '')} key=${k}
      onClick=${() => close(current === k ? '' : k)}><span class="grow">${FOCUS_LABEL[k]}</span>
      <span class="tnum">${fmtFocus(k, values)}</span>${current === k && html`<${Icon} name="check" />`}</button>`)}</div>
  </div>`;
}

/** Would this checked set beat this profile's stored records? */
function isPR(set, cat, bests, profileId) {
  if (!bests || !set.done || set.type === 'warmup') return false;
  return withProfileCalc(profileId, () => newRecords(draftToSet(set, S.settings), cat, bests, S.settings.formula, Date.now()).length > 0);
}

function SetRow({
  step, set, i, label, cat, fields, gridCls, showCheck, row, shake, bests, profileId, userName, onInput, onToggle, onMenu, onPrev, onDelete,
}) {
  const [dx, setDx] = useState(0);
  const [bump, setBump] = useState(false);
  const t = useRef(null);
  const onTouchStart = (e) => { if(e.target.closest('input')){t.current=null;return;} const p = e.touches[0]; t.current = { x: p.clientX, y: p.clientY, lock: null }; };
  const onTouchMove = (e) => {
    const s = t.current; if (!s) return;
    const p = e.touches[0];
    const ddx = p.clientX - s.x;
    const ddy = p.clientY - s.y;
    if (s.lock === null && (Math.abs(ddx) > 10 || Math.abs(ddy) > 10)) s.lock = Math.abs(ddx) > Math.abs(ddy) * 1.2 ? 'h' : 'v';
    if (s.lock === 'h') setDx(Math.min(0, ddx));
  };
  const onTouchEnd = () => {
    const s = t.current; t.current = null;
    if (s && s.lock === 'h' && dx < -90) { setDx(-window.innerWidth); setTimeout(onDelete, 160); return; }
    setDx(0);
  };
  const pr = isPR(set, cat, bests, profileId);
  const prevTxt = row.prev ? setText(row.prev, cat, { short: true }) : '—';
  const ph = row.ph;
  const inputFor = (f) => {
    if (f === 't') {
      const aria = userName ? tr('Time ({name})', { name: userName }) : tr('Time');
      return html`<input class="set-input" inputmode="numeric" aria-label=${aria} placeholder=${fmtDigits(ph.t) || '0:00'}
        value=${fmtDigits(set.t)} onFocus=${selectAll}
        onInput=${(e) => { set.t = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 6); e.target.value = fmtDigits(set.t); onInput(); }} />`;
    }
    const mode = f === 'r' ? 'numeric' : 'decimal';
    const aria = userName
      ? (f === 'w' ? tr('Weight ({name})', { name: userName }) : f === 'r' ? tr('Reps ({name})', { name: userName }) : tr('Distance ({name})', { name: userName }))
      : tr(f === 'w' ? 'Weight' : f === 'r' ? 'Reps' : 'Distance');
    return html`<input class="set-input" ...${scrub(f,set,ph,step,onInput)} inputmode=${mode} aria-label=${aria} placeholder=${ph[f] || ''} value=${set[f]}
      onFocus=${selectAll} autocomplete="off"
      onInput=${(e) => { set[f] = e.target.value.replace(/[^\d.,]/g, '').slice(0, 7); if (e.target.value !== set[f]) e.target.value = set[f]; onInput(); }} />`;
  };
  const sub = pr ? html`<small style="color:var(--gold)">PR</small>` : set.rpe ? html`<small>@${set.rpe}</small>` : null;
  const labelAria = userName ? tr('Set {label} ({name}), change type', { label, name: userName }) : tr('Set {label}, change type', { label });
  const prevAria = userName ? tr('Previous ({name}): {value}', { name: userName, value: prevTxt }) : tr('Previous: {value}', { value: prevTxt });
  const doneAria = userName
    ? (set.done ? tr('Mark set as not done ({name})', { name: userName }) : tr('Mark set as done ({name})', { name: userName }))
    : (set.done ? tr('Mark set as not done') : tr('Mark set as done'));

  return html`<div class="set-row-wrap">
    ${dx < 0 && html`<div class="set-row-del">${tr('Delete')}</div>`}
    <div class=${gridCls + ' set-row' + (set.done ? ' done' : '') + (shake ? ' shake' : '')} role="row"
      style=${dx ? `transform:translateX(${dx}px)` : (t.current ? '' : 'transition:transform .2s, background .18s')}
      onTouchStart=${onTouchStart} onTouchMove=${onTouchMove} onTouchEnd=${onTouchEnd} onTouchCancel=${onTouchEnd}>
      <button class=${'set-label ' + set.type} onClick=${onMenu} aria-label=${labelAria}>${label}${sub}</button>
      <button class="prev tnum" onClick=${onPrev} aria-label=${prevAria}>${prevTxt}</button>
      ${fields.map((f) => html`<div key=${f}>${inputFor(f)}</div>`)}
      ${showCheck && html`<button class=${'check' + (set.done ? ' on' : '') + (bump ? ' bump' : '')} aria-pressed=${set.done}
        aria-label=${doneAria}
        onClick=${() => { if (!set.done) { setBump(true); setTimeout(() => setBump(false), 260); } onToggle(); }}><${Icon} name="check" /></button>`}
    </div>
  </div>`;
}

function selectAll(e) {
  const el = e.target;
  setTimeout(() => { try { el.setSelectionRange(0, el.value.length); } catch (err) { /* ignore */ } }, 0);
}

// ---------- reorder (drag and drop, works for both Solo and Duo) ----------
function reorder(draft, onChange) {
  openScreenModal((close) => html`<${Reorder} draft=${draft} onChange=${onChange} close=${close} />`);
}

const HOLD_MS = 320;
const EDGE = 64;

function entrySubText(e) {
  if (e.byProfile) {
    const a = e.byProfile.p1?.skipped ? tr('Skipped') : plural(e.byProfile.p1?.sets.length || 0, 'set');
    const b = e.byProfile.p2?.skipped ? tr('Skipped') : plural(e.byProfile.p2?.sets.length || 0, 'set');
    return `${tr('{a} · {b}', { a: tr('{name}: {sets}', { name: profileLabel('p1'), sets: a }), b: tr('{name}: {sets}', { name: profileLabel('p2'), sets: b }) })}${e.supersetId ? ` · ${tr('superset')}` : ''}`;
  }
  return `${plural(e.sets.length, 'set')}${e.supersetId ? ` · ${tr('superset')}` : ''}`;
}

function Reorder({ draft, onChange, close }) {
  const force = useForce();
  const listRef = useRef();
  const scrollRef = useRef();
  const drag = useRef(null);
  const hold = useRef(null);
  const [settling, setSettling] = useState(false);
  const list = draft.exercises;

  const measure = () => [...listRef.current.children].map((el) => ({ top: el.offsetTop, h: el.offsetHeight }));
  const offset = (d) => d.y - d.startY + (scrollRef.current.scrollTop - d.startScroll);
  const target = (d) => {
    const r = d.rows[d.from];
    const center = r.top + r.h / 2 + offset(d);
    return d.rows.filter((x, j) => j !== d.from && x.top + x.h / 2 < center).length;
  };

  const begin = (id, y) => {
    const from = list.findIndex((e) => e.id === id);
    if (from < 0 || drag.current) return;
    drag.current = { id, from, over: from, startY: y, y, rows: measure(), startScroll: scrollRef.current.scrollTop };
    try { navigator.vibrate?.(8); } catch (e) { /* not supported */ }
    force();
    const tick = () => {
      const d = drag.current;
      if (!d) return;
      const box = scrollRef.current.getBoundingClientRect();
      const speed = d.y < box.top + EDGE ? -Math.ceil((box.top + EDGE - d.y) / 6)
        : d.y > box.bottom - EDGE ? Math.ceil((d.y - box.bottom + EDGE) / 6) : 0;
      if (speed) { scrollRef.current.scrollTop += speed; d.over = target(d); force(); }
      d.raf = requestAnimationFrame(tick);
    };
    drag.current.raf = requestAnimationFrame(tick);
  };
  const moveTo = (y) => {
    const d = drag.current;
    if (!d) return;
    d.y = y;
    d.over = target(d);
    force();
  };
  const end = () => {
    const d = drag.current;
    if (!d) return;
    cancelAnimationFrame(d.raf);
    drag.current = null;
    if (d.over !== d.from) {
      const [e] = list.splice(d.from, 1);
      list.splice(d.over, 0, e);
      onChange();
    }
    setSettling(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setSettling(false)));
    force();
  };
  const step = (i, by) => {
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    const [e] = list.splice(i, 1);
    list.splice(j, 0, e);
    onChange(); force();
    setTimeout(() => listRef.current?.children[j]?.querySelector('.drag-handle')?.focus(), 0);
  };

  useEffect(() => {
    const el = listRef.current;
    const onStart = (e) => {
      if (e.touches.length !== 1 || e.target.closest('.drag-handle')) return;
      const row = e.target.closest('.reorder-row');
      if (!row) return;
      const t = e.touches[0];
      const h = { x0: t.clientX, y0: t.clientY, y: t.clientY };
      h.timer = setTimeout(() => { if (hold.current === h) { hold.current = null; begin(row.dataset.id, h.y); } }, HOLD_MS);
      hold.current = h;
    };
    const onMove = (e) => {
      const t = e.touches[0];
      if (drag.current) { e.preventDefault(); moveTo(t.clientY); return; }
      const h = hold.current;
      if (h) {
        h.y = t.clientY;
        if (Math.abs(t.clientX - h.x0) > 8 || Math.abs(t.clientY - h.y0) > 8) { clearTimeout(h.timer); hold.current = null; }
      }
    };
    const onEnd = () => {
      if (hold.current) { clearTimeout(hold.current.timer); hold.current = null; }
      end();
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  const onHandleDown = (e, id) => {
    if (e.button > 0) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    begin(id, e.clientY);
  };
  const onHandleMove = (e) => { if (drag.current) moveTo(e.clientY); };

  const d = drag.current;
  const pos = (i) => {
    if (!d) return i;
    if (i === d.from) return d.over;
    if (d.from < d.over && i > d.from && i <= d.over) return i - 1;
    if (d.over < d.from && i >= d.over && i < d.from) return i + 1;
    return i;
  };
  const style = (i) => {
    if (!d) return settling ? 'transition:none' : '';
    if (i === d.from) return `transform:translateY(${offset(d)}px) scale(1.02);transition:none`;
    const shift = (pos(i) - i) * d.rows[d.from].h;
    return shift ? `transform:translateY(${shift}px)` : '';
  };
  const rowClass = (i) => {
    let c = 'reorder-row';
    if (d && d.from === i) c += ' lifted';
    if (d && pos(i) === 0) c += ' v-first';
    if (d && pos(i) === list.length - 1) c += ' v-last';
    return c;
  };
  return html`<${NavBar} title=${tr('Reorder')} solid right=${html`<button class="nav-btn strong" id="reorder-done" onClick=${() => close()}>${tr('Done')}</button>`} />
    <div class="scroll" ref=${scrollRef}><div class="page" style="padding-top:12px">
      <div class=${'group reorder-list' + (d ? ' dragging' : '')} ref=${listRef}>${list.map((e, i) => html`<div
        class=${rowClass(i)} key=${e.id} data-id=${e.id} style=${style(i)}>
        <div class="grow"><div class="cell-title ellipsis">${S.exercises.get(e.exerciseId)?.name}</div>
          <div class="cell-sub">${entrySubText(e)}</div></div>
        <button class="icon-btn drag-handle" aria-label=${tr('Move {name}', { name: S.exercises.get(e.exerciseId)?.name || '' })}
          aria-describedby="reorder-hint"
          onPointerDown=${(ev) => onHandleDown(ev, e.id)} onPointerMove=${onHandleMove} onPointerUp=${end} onPointerCancel=${end}
          onKeyDown=${(ev) => { if (ev.key === 'ArrowUp') { ev.preventDefault(); step(i, -1); } if (ev.key === 'ArrowDown') { ev.preventDefault(); step(i, 1); } }}>
          <${Icon} name="grip" /></button>
      </div>`)}</div>
      <p class="footnote" id="reorder-hint">${tr('Drag ≡ to move an exercise, or press and hold it.')}</p>
    </div></div>`;
}

export { touchActive };
