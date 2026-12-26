import { html, useState } from '../lib.js';
import { groups, roles, totals } from '../core/muscles.js';
import { Body } from '../anatomy.js';
import { S, useStore, workoutsFor, profileLabel } from '../store.js';
import { push, Seg, Screen } from '../ui.js';
import { setText } from '../format.js';
import { fmt, startOfDay, addDays } from '../util.js';

const palette = ['var(--surface-3)', '#badfff', '#86c3fe', '#499eff', '#2477eb', '#094bc0'];
const colors = ['#206fea', '#88c4ff', '#d99932'];
const keys = Object.keys(groups);
export function MusclePicker({ map, change }) {
  const [role, setRole] = useState(0);
  function toggle(k) {
    const next = { ...map };
    if (next[k] === role) delete next[k];
    else next[k] = role;
    change(next);
  }
  return html`<section class="mus">
    <strong>Muscle involvement</strong>
    <${Seg}
      options=${roles.map((label, value) => ({ label, value }))}
      value=${role}
      onChange=${setRole}
    />
    <${Body} color=${(k) => colors[map[k]] || palette[0]} select=${toggle} />
    <small>Choose a role and tap a muscle. Tap again to clear.</small>
    ${roles.map(
      (name, i) =>
        html`<button class="mrow" onClick=${() => setRole(i)}>
          <b style=${{ color: colors[i] }}>${name}</b
          ><span
            >${
              keys
                .filter((k) => map[k] === i)
                .map((k) => groups[k])
                .join(', ') || '+ Add'
            }</span
          >
        </button>`,
    )}
    <details>
      <summary>Select muscles from list</summary>
      ${keys.map((k) => html`<button class="mrow" onClick=${() => toggle(k)}>${groups[k]}<strong>${roles[map[k]] || '+'}</strong></button>`)}
    </details>
    <small>Changes apply to past sessions for both profiles.</small>
  </section>`;
}
const range = (days) => (days ? addDays(startOfDay(Date.now()), 1 - days) : 0);
function useData() {
  useStore('workouts', 'exercises', 'profiles', 'profile', 'settings');
}
export function Muscles() {
  useData();
  const [pid, user] = useState(S.activeProfile),
    [days, period] = useState(7),
    [metric, choose] = useState('weighted'),
    [factor, weight] = useState(0.5);
  const { result, missing } = totals(workoutsFor(pid), S.exercises, range(days), Date.now() + 1, factor);
  const number = (k) => (metric === 'weighted' ? result[k].weighted : result[k].counts[+metric]);
  const sorted = keys.slice().sort((a, b) => number(b) - number(a));
  const max = Math.max(1, number(sorted[0]));
  const color = (k) => palette[Math.ceil((number(k) * 5) / max)];
  const select = (k) => push('muscle', { k, pid, days, factor });
  return html`<div class="mus">
    <${Seg}
      options=${['p1', 'p2'].map((value) => ({ label: profileLabel(value), value }))}
      value=${pid}
      onChange=${user}
    />
    <div class="row">
      <select aria-label="Set type" class="select" onChange=${(e) => choose(e.target.value)}>
        ${['Weighted', 'Direct', 'Indirect', 'Stabilizer'].map((v, i) => html`<option value=${i ? String(i - 1) : 'weighted'} selected=${metric === (i ? String(i - 1) : 'weighted')}>${v} sets</option>`)}
      </select>
      <select class="select" aria-label="Period" onChange=${(e) => period(+e.target.value)}>
        ${[7, 14, 30, 90, 0].map((n) => html`<option value=${n} selected=${days === n}>${n ? 'Last ' + n + ' days' : 'All time'}</option>`)}
      </select>
    </div>
    <section class="plot">
      <${Body} color=${color} select=${select} />
      <div class="mlegend">
        0 ${palette.map((c) => html`<i style=${{ background: c }} />`)} ${number(sorted[0])} sets
      </div>
    </section>
    <details>
      <summary>How sets count · indirect ×${factor}</summary>
      <p>
        Each primary set counts as one. Stabilizers and warm-ups add zero. These are estimates of
        involvement. Timed activities count per set, regardless of minutes.
      </p>
      <${Seg}
        options=${[0, 0.25, 0.5, 0.75, 1].map((value) => ({ value, label: '×' + value }))}
        value=${factor}
        onChange=${weight}
      />
    </details>
    ${
      missing.size > 0 &&
      html`<details>
        <summary>${missing.size} unmapped exercises</summary>
        ${[...missing].map((id) => html`<button class="mrow" onClick=${() => push('exercise', { id })}>${S.exercises.get(id)?.name} ›</button>`)}
      </details>`
    }
    <section class="plot">
      ${sorted.map(
        (k) =>
          html`<button class="mrow" onClick=${() => select(k)}>
            <span><i style=${{ background: color(k) }} />${groups[k]}</span><b>${number(k)} ›</b>
          </button>`,
      )}
    </section>
  </div>`;
}
export function MuscleDetail({ k, pid, days, factor }) {
  useData();
  const [who, user] = useState(pid),
    [limit, more] = useState(15);
  const ws = workoutsFor(who);
  const a = totals(ws, S.exercises, range(days), Date.now() + 1, factor).result[k];
  const weeks = Array.from({ length: 6 }, (_, i) => {
    const start = range(7 * (6 - i));
    return {
      start,
      n: totals(ws, S.exercises, start, Math.min(Date.now() + 1, addDays(start, 7)), factor).result[k]
        .weighted,
    };
  });
  const max = Math.max(1, ...weeks.map((v) => v.n));
  const contributions = new Map();
  for (const { ex, sets, r } of a.rows) {
    const row = contributions.get(ex.id) || { ex, r, n: 0 };
    row.n += sets.length;
    contributions.set(ex.id, row);
  }
  const recent = a.rows.find((row) => row.r !== 2);
  return html`<${Screen} nav=${{ back: 'Progress', title: groups[k] }}>
    <div class="mus">
      <${Seg}
        options=${['p1', 'p2'].map((value) => ({ label: profileLabel(value), value }))}
        value=${who}
        onChange=${user}
      />
      <small
        >${days ? 'Last ' + days + ' days' : 'All time'} ·
        ${recent ? 'Last trained ' + fmt.short(recent.w.startedAt) : 'No direct or indirect sets'}</small
      >
      <div class="plot">
        <div class="progress-stats">
          ${['Direct', 'Indirect', 'Weighted'].map((t, i) => html`<div><small>${t}</small><b>${[a.counts[0], a.counts[1], a.weighted][i]}</b></div>`)}
        </div>
        <small>Indirect ×${factor} · ${a.counts[2]} stabilizing sets excluded</small>
      </div>
      <div class="plot">
        <b>Weekly weighted sets</b>
        <div class="mbars">
          ${weeks.map((v) => html`<div>${v.n}<i style=${{ height: (v.n * 90) / max + 'px' }} /><small>${new Date(v.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></div>`)}
        </div>
        <small>Seven-day blocks ending today</small>
      </div>
      <strong>Contributing exercises</strong>
      ${[...contributions.values()].map(({ ex, n, r }) => html`<button class="mrow" onClick=${() => push('exercise', { id: ex.id, profileId: who })}>${ex.name}<span>${n} ${roles[r]} ›</span></button>`)}
      <strong>History · ${new Set(a.rows.map((x) => x.w.id)).size} sessions</strong>
      ${a.rows.slice(0, limit).map(({ w, ex, e, sets }) => html`<button class="mhistory" onClick=${() => push('workout-detail', { id: w.id })}><small>${fmt.short(w.startedAt)} · ${fmt.time(w.startedAt)}</small><b>${ex.name}</b>${sets.map((s) => setText(s, e.category || ex.category)).join(' · ')}</button>`)}
      ${a.rows.length > limit && html`<button class="btn" onClick=${() => more(limit + 20)}>Show more</button>`}
    </div><//
  >`;
}
