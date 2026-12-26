import { html, useState, useEffect } from './lib.js';
import { S, profileLabel, getProfile, stats } from './store.js';
import { fmt, parseNum, numToInput } from './util.js';
import { setText } from './format.js';
import { setToDraft } from './core/drafts.js';
import { Icon } from './icons.js';
import { openDialog, toast } from './ui.js';

export function lanes(entry, pid) {
  return entry.byProfile
    ? Object.entries(entry.byProfile).filter(([, lane]) => !lane.skipped)
    : [[pid, entry]];
}
export function ProgressBars({ a }) {
  return (a.byProfile || a.mode === 'duo' ? ['p1', 'p2'] : [a.profileId]).map((pid) => {
    const sets = a.exercises.flatMap((e) =>
      lanes(e, pid)
        .filter(([id]) => pid === id)
        .flatMap(([, l]) => l.sets),
    );
    const done = sets.filter((s) => s.done).length;
    return html`<div class="session-count">
      <span>${profileLabel(pid)}</span
      ><progress
        style=${{ accentColor: getProfile(pid).color }}
        max=${sets.length || 1}
        value=${done}
      /><small>${done}/${sets.length}</small>
    </div>`;
  });
}
export function useFold(entry, pid, enabled) {
  const list = lanes(entry, pid);
  const complete =
    enabled && list.length > 0 && list.every(([, l]) => l.sets.length && l.sets.every((s) => s.done));
  const [closed, set] = useState(complete);
  useEffect(() => {
    if (!complete) {
      set(false);
      return;
    }
    const t = setTimeout(() => set(true), 850);
    return () => clearTimeout(t);
  }, [complete]);
  const summary = list
    .map(([id, l]) => profileLabel(id) + ' ' + l.sets.filter((s) => s.done).length + '/' + l.sets.length)
    .join(' · ');
  const button =
    enabled &&
    html`<button
      class="icon-btn accent"
      aria-label=${closed ? 'Expand exercise' : 'Collapse exercise'}
      onClick=${() => set(!closed)}
    >
      ${closed ? '▸' : '▾'}
    </button>`;
  return { button, closed: enabled && closed, summary };
}
export function Previous({ pid, entry, lane, cat, onChange, rows, prevSets, before }) {
  const sessions = (stats(pid).byExercise.get(entry.exerciseId) || []).filter(
    (s) => s.startedAt < before,
  );
  const prev = sessions[0];
  if (!prev) return null;
  const shown = new Set(rows.map((r) => r.prev));
  const extras = (prevSets || []).filter((s) => !shown.has(s));
  const note = prev.entry.notes;
  const history = () =>
    openDialog(
      (close) =>
        html`<div class="dialog recent">
          <b>${profileLabel(pid)} · Recent sessions</b>
          ${sessions.slice(0, 5).map((s) => html`<div class="mhistory"><b>${fmt.short(s.startedAt)}</b>${s.entry.sets.map((x) => setText(x, s.entry.category || cat)).join(' · ')}<small>${s.entry.notes}</small></div>`)}
          <button class="btn btn-block" onClick=${() => close()}>Close</button>
        </div>`,
    );
  return html`<div class="prior">
    <button onClick=${history}>
      ${note && html`<${Icon} name="note" size=${15} />`} Last time · ${prev.entry.sets.length} sets ›
    </button>
    ${
      extras.length > 0 &&
      html`<details>
        <summary>
          +${extras.length} more${prevSets !== prev.entry.sets ? ' in template history' : ''}
        </summary>
        ${extras.map(
          (s) =>
            html`<button
              class="mrow"
              onClick=${() => {
                lane.sets.push({ ...setToDraft(s, S.settings, false), rpe: '' });
                onChange();
              }}
            >
              ${setText(s, cat)} ＋
            </button>`,
        )}
      </details>`
    }
  </div>`;
}
// Restrict drag handling to number fields. Vertical movement stays native.
export function scrub(field, set, ph, step, change) {
  if (set.done || !['w', 'r'].includes(field)) return {};
  return {
    onPointerDown: (e) => {
      const el = e.currentTarget;
      if (!e.isPrimary || e.button !== 0) return;
      const x = e.clientX,
        y = e.clientY,
        old = set[field],
        base = parseNum(old || ph[field]) || 0;
      let drag = false,
        last = 0;
      function move(ev) {
        const dx = ev.clientX - x,
          dy = ev.clientY - y;
        if (!drag && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) return stop();
        if (!drag && Math.abs(dx) < 13) return;
        drag = true;
        const n = Math.trunc(dx / 18);
        if (n === last) return;
        last = n;
        set[field] = n ? numToInput(Math.max(0, base + n * (field === 'w' ? step : 1)), 3) : old;
        el.value = set[field];
        el.classList.add('scrubbing');
        navigator.vibrate?.(8);
      }
      function stop(ev) {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', stop);
        el.removeEventListener('pointercancel', stop);
        el.classList.remove('scrubbing');
        if (!drag) return;
        if (ev?.type === 'pointercancel') {
          set[field] = old;
          el.value = old;
          return;
        }
        el.blur();
        const block = (c) => {
          c.preventDefault();
          c.stopPropagation();
        };
        el.addEventListener('click', block, { once: true, capture: true });
        setTimeout(() => el.removeEventListener('click', block, true), 300);
        change();
      }
      el.setPointerCapture(e.pointerId);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', stop);
      el.addEventListener('pointercancel', stop);
    },
  };
}
