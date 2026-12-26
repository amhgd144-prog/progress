import { html } from './lib.js';
import { groups } from './core/muscles.js';
// Mirrored half-figures. Shared regions use one ID across views.
const limbs = {
  side: 'M25 37Q47 36 46 60L35 55Z',
  grip: 'M58 115L66 111L74 127L72 140L68 140L64 128L60 133L57 131Z',
  outer: 'M24 106Q33 111 32 136L24 127Z',
  soleus: 'M30 204Q29 220 23 235L18 238L16 215Z',
};
const front = {
  ...limbs,
  upper: 'M1 42L22 37L33 48Q15 43 1 53Z',
  chest: 'M1 54Q17 44 33 49L29 64Q17 74 1 65Z',
  front: 'M23 37Q36 36 40 56L34 56Z',
  biceps: 'M34 55L44 60Q51 78 45 84Q35 80 34 55Z',
  brach: 'M45 60Q55 75 54 86L63 107L50 86Z',
  flex: 'M41 83Q56 82 64 112L58 115Z',
  abs: Array.from({ length: 4 }, (_, i) => 'M1 ' + (68 + i * 10) + 'h11l-1 9H1Z').join(' '),
  serratus: 'M13 70L28 65L27 72L21 77L26 75L25 80L19 85L14 81L20 76L14 78Z',
  oblique: 'M13 79L19 86L25 81L24 91L27 105L12 111Z',
  hip: 'M12 110L26 103L20 132L9 123Z',
  inner: 'M1 118L16 128L6 163Z',
  quads: 'M16 127L23 118Q25 153 13 174L7 169ZM24 125L32 136Q35 148 23 176L16 172Z',
  shin: 'M12 184L24 181L21 239L16 238Z',
  calf: 'M24 183Q36 196 25 220Z',
};
const back = {
  ...limbs,
  traps: 'M1 16L10 22L13 31L30 37L2 52Z',
  mid: 'M1 52L21 43L18 57L1 62Z',
  lowerTraps: 'M1 62L18 57L18 61Q7 70 2 81Z',
  rear: 'M22 41Q37 35 42 56L28 52Z',
  cuff: 'M20 46L32 55L22 65L17 59Z',
  lats: 'M9 74L21 62L32 56L25 85L17 94L9 90Z',
  ql: 'M9 90L17 94L12 103L10 105Z',
  spine: 'M1 80L8 68L10 107L1 115Z',
  triceps: 'M33 55L46 60L52 82L45 86L37 74Z',
  ext: 'M43 87Q54 76 61 97L66 111L58 115Z',
  oblique: 'M12 103L25 85L24 108Z',
  outer: 'M10 107L24 101Q31 105 32 123L21 114Z',
  glutes: 'M1 115Q15 101 30 122L29 135Q16 143 2 133Z',
  inner: 'M3 135L13 139L7 162Z',
  hams: 'M13 139L20 139L13 176L7 166ZM21 138L30 135Q33 155 24 178L16 175Z',
  calf: 'M13 182L21 184L18 217Q4 213 13 182ZM22 182L27 180Q37 206 21 216Z',
};
// Surface contours stay transparent to taps so tiny regions remain selectable.
const contours = {
  Front:
    'M4 55Q17 53 30 51M3 63Q18 62 29 54M37 59Q44 68 44 80M45 86L59 111M49 86L61 107M14 75L25 71M14 82L24 77M14 89L23 83M15 97L23 90M21 130Q16 153 11 164M27 136Q27 153 20 167M13 174Q19 183 23 176M17 188L18 226M6 16Q12 12 10 19M14 33L4 40',
  Back: 'M5 31L16 41M4 56L15 48M12 75L28 64M12 82L27 70M12 88L25 77M6 82L5 104M38 56Q44 64 46 80M47 88L61 111M52 88L63 108M5 121Q17 112 26 120M18 141L12 167M25 142L20 169M15 190L16 209M25 188L23 207M19 218L21 233',
};
function figure(parts, label, color, select, selected) {
  return html`<div>
    <svg viewBox="-78 0 156 260" aria-label=${label}>
      <g fill="var(--surface-3)" stroke="var(--surface)" stroke-width=".9" stroke-linejoin="round">
        <path d="M-4 30L-10 23L-12 13Q-13 2 0 2Q13 2 12 13L10 23L4 30Z" />
        ${[1, -1].map(
          (d) =>
            html`<g transform=${'scale(' + d + ' 1)'}>
              <path
                d="M0 21L11 21L13 30L34 39L43 57L53 80L66 113L58 116L41 86L31 65L23 96L31 122L30 152L25 178L31 204L23 237L34 250L32 254L14 253L11 196L9 180L1 133L0 124Z"
              />
              ${Object.entries(parts).map(([k, path]) => html`<path d=${path} fill=${color(k)} stroke=${selected === k ? 'var(--ink)' : 'var(--surface)'} data-muscle=${k} onClick=${() => select(k)}><title>${groups[k]}</title></path>`)}
              <path
                pointer-events="none"
                d=${contours[label]}
                fill="none"
                stroke="var(--ink)"
                stroke-width=".75"
                opacity=".16"
                stroke-linecap="round"
              />
            </g>`,
        )}
      </g></svg
    ><small>${label}</small>
  </div>`;
}
export function Body({ color, select, selected }) {
  return html`<div class="anatomy">
    ${figure(front, 'Front', color, select, selected)}${figure(back, 'Back', color, select, selected)}
  </div>`;
}
