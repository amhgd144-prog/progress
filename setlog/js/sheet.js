// The running workout (Solo + Duo): full-screen sheet, mini bar,
// independent simultaneous rest timers, finish flow and summaries.
import { tr } from './i18n.js';
import { html, useRef, useState } from './lib.js';
import { Icon } from './icons.js';
import {
  S, useStore, touchActive, startWorkout, discardActive, finishActive, startRest, adjustRest, skipRest,
  getTemplate, templateChanges, updateTemplateFromWorkout, restoreTemplateExercises, stats, exName,
  getProfile, profileLabel, profileInitial, isDuoActive, activeRestFor, countActiveProgress,
  setActiveProfile, validProfileId,
} from './store.js';
import { WorkoutEditor, pendingSets, pendingSetsForProfile } from './editor.js';
import {
  nav, openSheet, closeSheet, actionSheet, confirmDialog, openDialog, openScreenModal, useNow, toast, NavBar,
  promptDialog, setTab, push, ProfileBadge, ProfileSwitcher,
} from './ui.js';
import { PR_LABEL, bestSet } from './calc.js';
import {
  fmtClock, fmtDur, fmt, toLocalInput, fromLocalInput, plural,
} from './util.js';
import { volume, setText, metricValue } from './format.js';

// ---------- start / discard ----------
function duoSummaryLine(byProfile) {
  const parts = [];
  for (const pid of ['p1', 'p2']) {
    const c = byProfile[pid];
    if (c && (c.done || c.typed)) {
      parts.push(tr('{name}: {sets}', { name: profileLabel(pid), sets: plural(c.done || c.typed, 'set') }));
    }
  }
  return parts.length === 2 ? tr('{a} · {b}', { a: parts[0], b: parts[1] }) : (parts[0] || '');
}

function confirmDiscard(a, title) {
  const p = countActiveProgress(a);
  const base = p.done ? tr('Everything you logged in it will be deleted.')
    : p.typed ? tr('The numbers you typed in it will be lost.') : tr('Nothing has been logged yet.');
  const duoLine = isDuoActive(a) ? duoSummaryLine(p.byProfile) : '';
  return confirmDialog({
    title,
    message: duoLine ? `${duoLine} — ${base}` : base,
    ok: tr('Discard'), cancel: tr('Keep going'), destructive: true,
  });
}

export async function beginWorkout(opts = {}) {
  if (S.active) {
    const runningLabel = isDuoActive(S.active) ? `${S.active.name} (${tr('Duo')})` : S.active.name;
    const c = await actionSheet({
      title: tr('A workout is already running'),
      message: tr('“{name}” started {time}.', { name: runningLabel, time: fmt.time(S.active.startedAt) }),
      actions: [
        { label: tr('Resume that workout'), value: 'resume' },
        { label: tr('Discard it and start new'), value: 'new', destructive: true },
      ],
    });
    if (c === 'resume') { openSheet(); return; }
    if (c !== 'new') return;
    const p = countActiveProgress(S.active);
    if ((p.done || p.typed) && !(await confirmDiscard(S.active, tr('Discard “{name}”?', { name: runningLabel })))) return;
    discardActive();
  }
  startWorkout(opts);
  openSheet();
}

// ---------- rest timers (Solo pill + dual Duo pills) ----------
function RestPill() {
  useStore('active');
  const r = S.active?.rest;
  const now = useNow(250, !!r);
  if (!r) {
    return html`<button class="rest-pill idle" onClick=${() => openRestModal(null)} aria-label=${tr('Rest timer')}><${Icon} name="timer" /></button>`;
  }
  const left = Math.max(0, (r.end - now) / 1000);
  const pct = Math.max(0, Math.min(100, (left / r.total) * 100));
  return html`<button class="rest-pill" onClick=${() => openRestModal(null)} aria-label=${tr('Rest timer, {n} seconds left', { n: Math.ceil(left) })}>
    <div class="fill" style=${`width:${pct}%`}></div><${Icon} name="timer" /><span>${fmtClock(Math.ceil(left))}</span></button>`;
}

function DuoRestPill({ profileId }) {
  useStore('active', 'profiles', 'profile');
  const prof = getProfile(profileId);
  const name = profileLabel(profileId);
  const r = activeRestFor(S.active, profileId);
  const now = useNow(250, !!r);
  if (!r) {
    return html`<button class="rest-pill" id=${'rest-pill-' + profileId} style=${`--user-color:${prof.color}`}
      onClick=${() => openRestModal(profileId)} aria-label=${tr('{name} rest timer', { name })}>
      <span class="who"><span class="profile-dot" aria-hidden="true"></span><span>${name}</span></span>
      <span class="clock"><${Icon} name="timer" /></span>
    </button>`;
  }
  const left = Math.max(0, (r.end - now) / 1000);
  const pct = Math.max(0, Math.min(100, (left / r.total) * 100));
  return html`<button class="rest-pill running" id=${'rest-pill-' + profileId} style=${`--user-color:${prof.color}`}
    onClick=${() => openRestModal(profileId)} aria-label=${tr('{name} rest timer, {n} seconds left', { name, n: Math.ceil(left) })}>
    <div class="fill" style=${`width:${pct}%`}></div>
    <span class="who"><span class="profile-dot" aria-hidden="true"></span><span>${name}</span></span>
    <span class="clock tnum">${fmtClock(Math.ceil(left))}</span>
  </button>`;
}

export function openRestModal(profileId = null) {
  openDialog((close) => html`<${RestModal} close=${close} profileId=${profileId} />`);
}
function RestModal({ close, profileId }) {
  useStore('active', 'profiles', 'profile');
  const duo = isDuoActive(S.active);
  const pid = duo ? validProfileId(profileId || 'p1') : null;
  const prof = pid ? getProfile(pid) : null;
  const name = pid ? profileLabel(pid) : '';
  const r = activeRestFor(S.active, pid);
  const now = useNow(200, !!r);
  const wasRunning = useRef(false);
  if (!S.active || (wasRunning.current && !r)) { setTimeout(close, 0); return null; }
  if (r) wasRunning.current = true;
  const R = 96;
  const C = 2 * Math.PI * R;
  const ringColor = prof ? prof.color : 'var(--accent)';

  if (!r) {
    const presets = [30, 60, 90, 120, 150, 180, 240, 300, 0];
    return html`<div class="dialog">
      ${duo && html`<div class="center"><${ProfileBadge} id=${pid} small /></div>`}
      <h3>${duo ? tr('Rest timer ({name})', { name }) : tr('Rest timer')}</h3>
      <p>${tr('Starts on its own when you check off a set. Start one by hand:')}</p>
      <div class="preset-grid">${presets.filter(Boolean).map((s) => html`<button class="btn" key=${s} onClick=${() => startRest(s, tr('Rest'), pid)}>${fmtClock(s)}</button>`)}</div>
      <button class="btn btn-ghost" onClick=${() => close()}>${tr('Close')}</button>
    </div>`;
  }
  const left = Math.max(0, (r.end - now) / 1000);
  const frac = Math.max(0, Math.min(1, left / r.total));
  return html`<div class="dialog">
    ${duo && html`<div class="center"><${ProfileBadge} id=${pid} small /></div>`}
    <div class="timer-face">
      <svg viewBox="0 0 220 220"><circle cx="110" cy="110" r=${R} fill="none" stroke="var(--surface-3)" stroke-width="10" />
        <circle cx="110" cy="110" r=${R} fill="none" stroke=${ringColor} stroke-width="10" stroke-linecap="round"
          stroke-dasharray=${C} stroke-dashoffset=${C * (1 - frac)} style="transition:stroke-dashoffset .2s linear" /></svg>
      <div><div class="t">${fmtClock(Math.ceil(left))}</div><div class="of">${tr('of {time}', { time: fmtClock(r.total) })}${r.label ? html`<br />${r.label}` : ''}</div></div>
    </div>
    <div class="btns two">
      <button class="btn" onClick=${() => adjustRest(-15, pid)}>${tr('−15 s')}</button>
      <button class="btn" onClick=${() => adjustRest(15, pid)}>${tr('+15 s')}</button>
    </div>
    <button class="btn btn-primary btn-block" onClick=${() => { skipRest(pid); close(); }}>${tr('Skip rest')}</button>
    <p class="small muted">${tr('Keep the app open to hear the end signal — a locked phone pauses web apps.')}</p>
  </div>`;
}

// ---------- sheet ----------
export function WorkoutSheet() {
  useStore('active', 'nav', 'settings', 'exercises', 'workouts', 'profiles', 'profile');
  const a = S.active;
  const now = useNow(1000, !!a && nav.sheetOpen);
  const scrollRef = useRef();
  if (!a || !nav.sheetOpen) return null;
  const duo = isDuoActive(a);
  const elapsed = (now - a.startedAt) / 1000;

  const workoutMenu = async () => {
    const c = await actionSheet({
      title: a.name,
      actions: [
        { label: a.showNotes ? tr('Remove workout note') : tr('Add workout note'), value: 'note', icon: 'note' },
        { label: tr('Change start time'), value: 'time', icon: 'clock' },
        { label: tr('Discard workout'), value: 'discard', destructive: true, icon: 'trash' },
      ],
    });
    if (c === 'note') { a.showNotes = !a.showNotes; if (!a.showNotes) a.notes = ''; touchActive(); }
    if (c === 'time') {
      const v = await promptDialog({
        title: tr('Start time'), type: 'datetime-local', value: toLocalInput(a.startedAt), ok: tr('Set'),
      });
      const t = fromLocalInput(v);
      if (t && t <= Date.now()) { a.startedAt = t; touchActive(); } else if (v) toast(tr('The start time has to be in the past'));
    }
    if (c === 'discard') discard();
  };
  const discard = async () => {
    const ok = await confirmDiscard(a, tr('Discard this workout?'));
    if (ok) { discardActive(); closeSheet(); toast(tr('Workout discarded')); }
  };

  const header = html`<div class="wo-head">
    <div class="row">
      <input class="wo-name grow" id="workout-name" value=${a.name} aria-label=${tr('Workout name')} enterkeyhint="done"
        onInput=${(e) => { a.name = e.target.value; touchActive(); }} />
      <button class="icon-btn accent" onClick=${workoutMenu} aria-label=${tr('Workout options')}><${Icon} name="more" /></button>
    </div>
    <div class="wo-meta">
      ${duo
        ? html`<${ProfileBadge} id="p1" small /><${ProfileBadge} id="p2" small />`
        : html`<${ProfileBadge} id=${validProfileId(a.profileId)} small />`}
      <span><${Icon} name="calendar" />${fmt.medium(a.startedAt)}</span>
      <span class="tnum"><${Icon} name="clock" />${tr('Started {time}', { time: fmt.time(a.startedAt) })}</span>
    </div>
    ${a.templateNotes && html`<div class="card small ink2 tpl-notes"><${Icon} name="note" size=${16} /><span>${a.templateNotes}</span></div>`}
    ${(a.showNotes || a.notes) && html`<textarea class="textarea wo-notes" placeholder=${tr('How did it go?')} value=${a.notes}
      onInput=${(e) => { a.notes = e.target.value; touchActive(); }}></textarea>`}
  </div>`;
  const footer = html`<button class="btn btn-danger btn-block" onClick=${discard}>${tr('Discard workout')}</button>`;

  return html`<div class="sheet" role="dialog" aria-label=${tr('Current workout')}>
    <header class="nav solid">
      <div class="nav-inner">
        <div class="nav-side" style="gap:6px">
          <button class="nav-btn" onClick=${closeSheet} aria-label=${tr('Minimize workout')}><${Icon} name="chevronDown" /></button>
          ${!duo && html`<${RestPill} />`}
        </div>
        <div class="nav-title tnum">${fmtClock(elapsed)}</div>
        <div class="nav-side right"><button class="btn btn-done btn-sm" id="finish-workout" onClick=${finishFlow}>${tr('Finish')}</button></div>
      </div>
      ${duo && html`<div class="duo-timer-bar" aria-label=${tr('Rest timer')}>
        <${DuoRestPill} profileId="p1" />
        <${DuoRestPill} profileId="p2" />
      </div>`}
    </header>
    <div class="scroll" ref=${scrollRef}><div class="page">
      <${WorkoutEditor} draft=${a} mode="active" onChange=${touchActive} header=${header} footer=${footer} />
      <div style="height:40px"></div>
    </div></div>
  </div>`;
}

// ---------- mini bar ----------
export function MiniBar() {
  useStore('active', 'nav', 'profiles', 'profile');
  const a = S.active;
  const now = useNow(1000, !!a && !nav.sheetOpen);
  if (!a || nav.sheetOpen) return null;
  const duo = isDuoActive(a);
  if (duo) {
    const r1 = activeRestFor(a, 'p1');
    const r2 = activeRestFor(a, 'p2');
    return html`<button class="mini-bar" onClick=${openSheet} aria-label=${tr('Open current workout')}>
      <span class="dot"></span>
      <div class="grow" style="min-width:0"><div class="title ellipsis">${a.name} · ${tr('Duo')}</div><div class="time tnum">${fmtClock((now - a.startedAt) / 1000)}</div></div>
      ${(r1 || r2) && html`<div class="duo-rests">
        ${r1 && html`<span class="duo-rest-chip" style=${`--user-color:${getProfile('p1').color}`}>${profileInitial('p1')} ${fmtClock(Math.max(0, Math.ceil((r1.end - now) / 1000)))}</span>`}
        ${r2 && html`<span class="duo-rest-chip" style=${`--user-color:${getProfile('p2').color}`}>${profileInitial('p2')} ${fmtClock(Math.max(0, Math.ceil((r2.end - now) / 1000)))}</span>`}
      </div>`}
      <${Icon} name="chevronRight" size=${18} />
    </button>`;
  }
  const r = a.rest;
  return html`<button class="mini-bar" onClick=${openSheet} aria-label=${tr('Open current workout')}>
    <span class="dot"></span>
    <div class="grow"><div class="title ellipsis">${a.name}</div><div class="time tnum">${fmtClock((now - a.startedAt) / 1000)}</div></div>
    ${r && html`<span class="rest tnum"><${Icon} name="timer" size=${14} /> ${fmtClock(Math.max(0, Math.ceil((r.end - now) / 1000)))}</span>`}
    <${Icon} name="chevronRight" size=${18} />
  </button>`;
}

// ---------- finish ----------
export async function finishFlow() {
  const a = S.active;
  if (!a) return;

  if (isDuoActive(a)) {
    const prog = countActiveProgress(a);
    const p1Pending = pendingSetsForProfile(a, 'p1');
    const p2Pending = pendingSetsForProfile(a, 'p2');
    const unfinished = p1Pending.length + p2Pending.length;
    const totalDone = prog.done;
    let mode = 'done';

    if (totalDone === 0 && unfinished === 0) {
      const ok = await confirmDialog({
        title: tr('Nothing logged yet'),
        message: tr('Check off at least one set to save this workout. Discard it instead?'),
        ok: tr('Discard workout'), cancel: tr('Keep going'), destructive: true,
      });
      if (ok) { discardActive(); closeSheet(); }
      return;
    }
    if (unfinished > 0) {
      const msgParts = [];
      if (p1Pending.length) msgParts.push(tr('{name}: {sets}', { name: profileLabel('p1'), sets: plural(p1Pending.length, 'set') }));
      if (p2Pending.length) msgParts.push(tr('{name}: {sets}', { name: profileLabel('p2'), sets: plural(p2Pending.length, 'set') }));
      const c = await actionSheet({
        title: tr('Some sets with numbers aren’t checked off'),
        message: msgParts.length === 2 ? tr('{a} · {b}', { a: msgParts[0], b: msgParts[1] }) : msgParts[0],
        actions: [
          { label: tr('Save them as done'), value: 'all' },
          { label: tr('Leave them out'), value: 'done', destructive: true },
        ],
      });
      if (!c) return;
      mode = c;
      if (mode === 'done' && totalDone === 0) { toast(tr('Nothing checked off to save for either profile')); return; }
      if (mode === 'all') {
        for (const { set, filled } of [...p1Pending, ...p2Pending]) Object.assign(set, filled, { done: true });
        mode = 'done';
      }
    } else {
      const msg = duoSummaryLine(prog.byProfile) || plural(totalDone, 'set');
      const ok = await confirmDialog({
        title: tr('Finish Duo workout?'),
        message: `${msg} · ${fmtDur(Date.now() - a.startedAt)}`,
        ok: tr('Finish'),
      });
      if (!ok) return;
    }

    const result = finishActive(mode);
    closeSheet();
    if (!result || !result.results.length) {
      toast(tr('Nothing checked off to save for either profile'));
      return;
    }
    const summary = showDuoSummary(result);
    await offerTemplateUpdateDuo(result);
    await summary;
    return;
  }

  let done = 0;
  for (const e of a.exercises) for (const s of e.sets) if (s.done) done++;
  const pending = pendingSets(a);
  const unfinished = pending.length;
  let mode = 'done';
  if (done === 0 && unfinished === 0) {
    const ok = await confirmDialog({
      title: tr('Nothing logged yet'),
      message: tr('Check off at least one set to save this workout. Discard it instead?'),
      ok: tr('Discard workout'), cancel: tr('Keep going'), destructive: true,
    });
    if (ok) { discardActive(); closeSheet(); }
    return;
  }
  if (unfinished > 0) {
    const c = await actionSheet({
      title: unfinished === 1 ? tr('1 set with numbers isn’t checked off') : tr('{n} sets with numbers aren’t checked off', { n: unfinished }),
      actions: [
        { label: tr('Save them as done'), value: 'all' },
        { label: tr('Leave them out'), value: 'done', destructive: true },
      ],
    });
    if (!c) return;
    mode = c;
    if (mode === 'done' && done === 0) { toast(tr('Nothing checked off to save')); return; }
    if (mode === 'all') {
      for (const { set, filled } of pending) Object.assign(set, filled, { done: true });
      mode = 'done';
    }
  } else {
    const ok = await confirmDialog({ title: tr('Finish workout?'), message: tr('{sets} logged in {time}.', { sets: plural(done, 'set'), time: fmtDur(Date.now() - a.startedAt) }), ok: tr('Finish') });
    if (!ok) return;
  }
  const result = finishActive(mode);
  closeSheet();
  if (!result) return;
  const summary = showSummary(result);
  await offerTemplateUpdate(result.workout);
  await summary;
}

// ---------- update the template it was started from ----------
async function offerTemplateUpdate(workout) {
  if (S.settings.askTemplateUpdate === false) return;
  const t = workout.templateId && getTemplate(workout.templateId);
  if (!t) return;
  const changes = templateChanges(t, workout);
  if (!changes.structure && !changes.valueSets) return;
  await new Promise((r) => { setTimeout(r, 350); });
  const choice = await openDialog((close) => html`<${TemplateUpdateDialog} template=${t} changes=${changes} close=${close} />`);
  if (choice !== 'values' && choice !== 'all') return;
  const before = updateTemplateFromWorkout(t.id, workout, { valuesOnly: choice === 'values' });
  if (!before) return;
  toast(choice === 'values' ? tr('Template values updated') : tr('Template updated'), {
    action: { label: tr('Undo'), fn: () => { restoreTemplateExercises(t.id, before); toast(tr('Template change undone')); } },
  });
}

async function offerTemplateUpdateDuo(duoResult) {
  if (S.settings.askTemplateUpdate === false) return;
  const t = duoResult.templateId && getTemplate(duoResult.templateId);
  if (!t) return;
  const candidates = duoResult.results
    .map((r) => ({ profileId: r.profileId, workout: r.workout, changes: templateChanges(t, r.workout) }))
    .filter((x) => x.changes.structure || x.changes.valueSets);
  if (!candidates.length) return;
  if (candidates.length === 1) {
    await offerTemplateUpdate(candidates[0].workout);
    return;
  }
  await new Promise((r) => { setTimeout(r, 350); });
  const res = await openDialog((close) => html`<${DuoTemplateUpdateDialog} template=${t} candidates=${candidates} close=${close} />`);
  if (!res || (res.choice !== 'values' && res.choice !== 'all')) return;
  const before = updateTemplateFromWorkout(t.id, res.workout, { valuesOnly: res.choice === 'values' });
  if (!before) return;
  toast(res.choice === 'values' ? tr('Template values updated') : tr('Template updated'), {
    action: { label: tr('Undo'), fn: () => { restoreTemplateExercises(t.id, before); toast(tr('Template change undone')); } },
  });
}

function structureLines(c) {
  const out = [];
  if (c.addedExercises) out.push(tr('Adds {n}.', { n: plural(c.addedExercises, 'exercise') }));
  if (c.removedExercises) out.push(tr('Removes {n}.', { n: plural(c.removedExercises, 'exercise') }));
  if (c.reordered) out.push(tr('Reorders exercises.'));
  if (c.addedSets) out.push(tr('Adds {n}.', { n: plural(c.addedSets, 'set') }));
  if (c.removedSets) out.push(tr('Removes {n}.', { n: plural(c.removedSets, 'set') }));
  if (c.typesChanged) out.push(tr('Changes set types.'));
  if (c.supersetsChanged) out.push(tr('Changes supersets.'));
  return out;
}

function TemplateUpdateDialog({ template, changes: c, close }) {
  const name = tr('“{name}”', { name: template.name });
  return html`<div class="dialog tpl-update" role="alertdialog" aria-modal="true" aria-labelledby="tpl-update-title">
    <h3 id="tpl-update-title">${tr('Update template')}</h3>
    <p>${c.structure
      ? tr('You changed {name} during this workout. Update the template?', { name })
      : tr('You logged different numbers than {name} has saved. Update the template?', { name })}</p>
    <div class="btns">
      ${c.valueSets > 0 && html`<button class="btn btn-primary btn-choice" id="tpl-update-values" onClick=${() => close('values')}>
        <span class="t">${c.structure ? tr('Update values only') : tr('Update values')}</span>
        <span class="s">${tr('Updates values for {n}.', { n: plural(c.valueSets, 'set') })}</span></button>`}
      ${c.structure && html`<button class="btn btn-danger btn-choice" id="tpl-update-all" onClick=${() => close('all')}>
        <span class="t">${tr('Update template and values')}</span>
        <span class="s">${structureLines(c).map((l, i) => html`${i ? ' ' : ''}<span class="nowrap">${l}</span>`)}</span></button>`}
      <button class="btn btn-choice" id="tpl-update-keep" onClick=${() => close('keep')}>
        <span class="t">${tr('Keep original template')}</span></button>
    </div>
  </div>`;
}

function DuoTemplateUpdateDialog({ template, candidates, close }) {
  const [pid, setPid] = useState(candidates[0].profileId);
  const active = candidates.find((x) => x.profileId === pid) || candidates[0];
  const c = active.changes;
  const name = tr('“{name}”', { name: template.name });
  return html`<div class="dialog tpl-update" role="alertdialog" aria-modal="true" aria-labelledby="tpl-update-title">
    <h3 id="tpl-update-title">${tr('Update template')}</h3>
    <div class="small muted center">${tr('Update template from')}</div>
    <${ProfileSwitcher} compact value=${pid} onChange=${setPid} />
    <p>${c.structure
      ? tr('You changed {name} during this workout. Update the template?', { name })
      : tr('You logged different numbers than {name} has saved. Update the template?', { name })}</p>
    <div class="btns">
      ${c.valueSets > 0 && html`<button class="btn btn-primary btn-choice" id="tpl-update-values" onClick=${() => close({ choice: 'values', workout: active.workout })}>
        <span class="t">${c.structure ? tr('Update values only') : tr('Update values')}</span>
        <span class="s">${tr('Updates values for {n}.', { n: plural(c.valueSets, 'set') })}</span></button>`}
      ${c.structure && html`<button class="btn btn-danger btn-choice" id="tpl-update-all" onClick=${() => close({ choice: 'all', workout: active.workout })}>
        <span class="t">${tr('Update template and values')}</span>
        <span class="s">${structureLines(c).map((l, i) => html`${i ? ' ' : ''}<span class="nowrap">${l}</span>`)}</span></button>`}
      <button class="btn btn-choice" id="tpl-update-keep" onClick=${() => close({ choice: 'keep' })}>
        <span class="t">${tr('Keep original template')}</span></button>
    </div>
  </div>`;
}

// ---------- summaries ----------
function showSummary(result) {
  return openScreenModal((close) => html`<${Summary} result=${result} close=${close} />`);
}
function Summary({ result, close }) {
  const { workout, prs, number, profileId } = result;
  const dur = workout.endedAt - workout.startedAt;
  const sets = workout.exercises.reduce((n, e) => n + e.sets.length, 0);
  const view = () => { close(); setActiveProfile(profileId); setTab('history'); push('workout-detail', { id: workout.id }); };
  return html`<${NavBar} title="" solid right=${html`<button class="nav-btn strong" id="summary-done" onClick=${() => close()}>${tr('Done')}</button>`} />
    <div class="scroll"><div class="page stack" style="padding-top:8px">
      <div class="summary-hero">
        <div class="medal"><${Icon} name=${prs.length ? 'trophy' : 'check'} /></div>
        <div class="big">${prs.length ? tr('New records!') : tr('Workout saved')}</div>
        <div class="sub">${workout.name} · ${tr('workout #{n}', { n: number })}</div>
      </div>
      <div class="facts-row">
        <div class="fact"><div class="k">${tr('Duration')}</div><div class="v tnum">${fmtDur(dur)}</div></div>
        <div class="fact"><div class="k">${tr('Volume')}</div><div class="v tnum">${volume(result.volume)}</div></div>
        <div class="fact"><div class="k">${tr('Sets')}</div><div class="v tnum">${sets}</div></div>
      </div>
      ${prs.length > 0 && html`<div><div class="section"><span class="section-title">${tr('Personal records')}</span></div>
        <div class="group pr-list">${prs.map((p) => {
          const ex = S.exercises.get(p.exerciseId);
          const kind = ['e1rm', 'weight', 'volume'].includes(p.metric) ? 'weight' : p.metric === 'reps' ? 'count' : p.metric;
          return html`<div class="cell" key=${p.exerciseId + p.metric}><span class="trophy"><${Icon} name="trophy" size=${20} /></span>
            <div class="cell-main"><div class="cell-title">${ex?.name}</div><div class="cell-sub">${PR_LABEL[p.metric]}</div></div>
            <div class="cell-value">${metricValue(kind, p.value)}</div></div>`;
        })}</div></div>`}
      <div><div class="section"><span class="section-title">${tr('Exercises')}</span></div>
        <div class="group">${workout.exercises.map((e) => {
          const ex = S.exercises.get(e.exerciseId);
          const b = bestSet(e.sets, ex?.category, S.settings.formula);
          return html`<div class="cell" key=${e.id}><div class="cell-main"><div class="cell-title">${exName(e.exerciseId)}</div>
            <div class="cell-sub">${plural(e.sets.length, 'set')}</div></div><div class="cell-value tnum">${b ? setText(b, ex?.category) : ''}</div></div>`;
        })}</div></div>
      <button class="btn btn-tinted btn-block" onClick=${view}>${tr('View in history')}</button>
    </div></div>`;
}

function showDuoSummary(result) {
  return openScreenModal((close) => html`<${DuoSummary} result=${result} close=${close} />`);
}
function DuoSummary({ result, close }) {
  const [pid, setPid] = useState(result.results[0]?.profileId || 'p1');
  const dur = result.endedAt - result.startedAt;
  const totalPrs = result.results.reduce((n, r) => n + r.prs.length, 0);
  const byPid = Object.fromEntries(result.results.map((r) => [r.profileId, r]));
  const selected = byPid[pid] || null;
  const view = (r) => { close(); setActiveProfile(r.profileId); setTab('history'); push('workout-detail', { id: r.workout.id }); };

  return html`<${NavBar} title=${tr('Duo workout')} solid right=${html`<button class="nav-btn strong" id="summary-done" onClick=${() => close()}>${tr('Done')}</button>`} />
    <div class="scroll"><div class="page stack" style="padding-top:8px">
      <div class="summary-hero">
        <div class="medal"><${Icon} name=${totalPrs ? 'trophy' : 'check'} /></div>
        <div class="big">${totalPrs ? tr('New records!') : tr('Workouts saved')}</div>
        <div class="sub">${result.name} · ${fmtDur(dur)}</div>
      </div>
      <div class="duo-summary-pair">
        ${['p1', 'p2'].map((id) => {
          const r = byPid[id];
          const prof = getProfile(id);
          const sets = r ? r.workout.exercises.reduce((n, e) => n + e.sets.length, 0) : 0;
          return html`<div key=${id} class="duo-summary-card" style=${`--user-color:${prof.color}`}>
            <div class="k">${profileLabel(id)}</div>
            <div class="v">${r ? volume(r.volume) : '—'}</div>
            <div class="sub">${r ? `${plural(sets, 'set')}${r.prs.length ? ` · ${r.prs.length} ${r.prs.length > 1 ? tr('PRs') : tr('PR')}` : ''}` : tr('No sets logged')}</div>
          </div>`;
        })}
      </div>
      <${ProfileSwitcher} value=${pid} onChange=${setPid} />
      ${!selected && html`<div class="card center muted">${tr('No sets logged')}</div>`}
      ${selected && html`<div class="stack">
        <div class="muted small center">${tr('{name} · workout #{n}', { name: profileLabel(selected.profileId), n: selected.number })}</div>
        ${selected.prs.length > 0 && html`<div><div class="section"><span class="section-title">${tr('Personal records')}</span></div>
          <div class="group pr-list">${selected.prs.map((p) => {
            const ex = S.exercises.get(p.exerciseId);
            const kind = ['e1rm', 'weight', 'volume'].includes(p.metric) ? 'weight' : p.metric === 'reps' ? 'count' : p.metric;
            return html`<div class="cell" key=${p.exerciseId + p.metric}><span class="trophy"><${Icon} name="trophy" size=${20} /></span>
              <div class="cell-main"><div class="cell-title">${ex?.name}</div><div class="cell-sub">${PR_LABEL[p.metric]}</div></div>
              <div class="cell-value">${metricValue(kind, p.value)}</div></div>`;
          })}</div></div>`}
        <div><div class="section"><span class="section-title">${tr('Exercises')}</span></div>
          <div class="group">${selected.workout.exercises.map((e) => {
            const ex = S.exercises.get(e.exerciseId);
            const b = bestSet(e.sets, ex?.category, S.settings.formula);
            return html`<div class="cell" key=${e.id}><div class="cell-main"><div class="cell-title">${exName(e.exerciseId)}</div>
              <div class="cell-sub">${plural(e.sets.length, 'set')}</div></div><div class="cell-value tnum">${b ? setText(b, ex?.category) : ''}</div></div>`;
          })}</div></div>
        <button class="btn btn-tinted btn-block" onClick=${() => view(selected)}>${tr('View in history')}</button>
      </div>`}
    </div></div>`;
}

export { stats };
