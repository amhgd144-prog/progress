// Standalone prototype. No app state, network or framework required.
;(() => {
const labels = {
  "upper": "Upper chest",
  "chest": "Chest",
  "serratus": "Serratus anterior",
  "front": "Front delts",
  "side": "Side delts",
  "rear": "Rear delts",
  "traps": "Upper traps",
  "lowerTraps": "Lower traps",
  "mid": "Mid back",
  "lats": "Lats",
  "spine": "Spinal erectors",
  "ql": "Quadratus lumborum",
  "cuff": "Rotator cuff",
  "biceps": "Biceps",
  "brach": "Brachialis / brachioradialis",
  "triceps": "Triceps",
  "flex": "Wrist flexors",
  "ext": "Wrist extensors",
  "grip": "Grip / finger flexors",
  "abs": "Abs",
  "oblique": "Obliques",
  "hip": "Hip flexors",
  "glutes": "Gluteus maximus",
  "outer": "Hip abductors",
  "inner": "Adductors",
  "quads": "Quadriceps",
  "hams": "Hamstrings",
  "calf": "Gastrocnemius",
  "soleus": "Soleus",
  "shin": "Tibialis anterior"
}
// Shared curves keep the shoulder blade, deltoid and trapezius edges aligned.
// Simplify the posterior shoulder to two selectable cuff shapes above the lat.
const back = [
  ['traps','M0 148C23 147 20 178 49 194C68 206 95 214 115 231L94 239C64 231 26 238 0 212Z'],
  ['mid','M0 212C26 238 64 231 94 239Q79 252 62 265Q37 270 0 306Z'],
  ['lowerTraps','M0 306Q37 270 62 265C58 299 61 312 53 335C42 364 16 378 0 408Z'],
  ['rear','M62 265Q79 252 94 239Q113 229 126 234C150 244 174 287 169 334Q147 317 129 309Q110 299 101 279Q94 265 62 265Z'],
  ['cuff','M62 265Q94 265 101 279L112 295Q85 299 57 326Q60 306 62 265Z M57 326Q85 299 112 295L129 309Q110 340 53 335Z'],
  ['lats','M53 335Q110 340 129 309C130 416 63 450 46 530Q39 491 24 451C12 417 14 392 27 376Q46 355 53 335Z'],
  ['spine','M0 408Q15 383 26 376C11 399 16 425 24 451L17 551L0 566Z'],
  ['ql','M24 451Q39 491 46 530L17 551Z'],
  ['oblique','M94 425Q59 475 46 530L97 519Q102 498 94 425Z']
]
const front = [
  ['oblique','M104 350Q103 393 94 446C90 476 106 511 98 530L39 574Q54 529 56 490Q56 443 60 406L60 369Z'],
  ['serratus','M105 347Q88 361 59 367Q74 371 78 382L104 369Z M104 369Q84 376 65 389Q76 390 80 401L102 390Z M102 390Q81 397 64 410Q75 412 78 423L99 411Z M99 411Q78 419 62 432Q73 433 76 445L95 433Z']
]

// Coordinates in Study 04 units, relative to each figure's midline.
const head = 'M0 19C38 19 58 49 52 88Q67 82 55 116Q52 126 45 126Q43 149 18 168Q0 178 -18 168Q-43 149 -45 126Q-52 126 -55 116Q-67 82 -52 88C-58 49 -38 19 0 19Z'
const occiput = 'M0 19C38 19 58 49 52 88Q67 82 55 116Q52 126 45 126Q43 153 32 169Q0 121 -32 169Q-43 153 -45 126Q-52 126 -55 116Q-67 82 -52 88C-58 49 -38 19 0 19Z'
// Slightly cupped hand. The thumb follows the radial border of the forearm.
const hands = 'M185 592L222 583Q226 595 238 605L255 632C258 639 252 643 247 639L233 623Q231 630 234 644L238 675Q238 686 230 682L220 646L224 687Q222 697 214 691L208 649L209 682Q205 694 199 685L196 647L195 670Q190 680 186 671L182 637Q180 621 185 605Z'
const knee = 'M47 843Q68 834 91 843C93 867 83 889 68 889Q47 883 47 843Z'
const forearmEdge = 'M139 426C130 491 169 523 185 592'
const radialEdge = 'L222 583C211 519 230 478 187 419'
const common = [
  [null,'M0 171L39 140L43 199L122 238L168 309L187 419L139 447L120 335L87 409L88 524L0 610Z'],
  ['grip',hands],
  ['side','M112 231C165 226 198 289 173 349L150 325Q158 268 112 231Z']
]
front.unshift(...common)
back.unshift(...common)
front.push(
  [null,'M0 584L93 523Q120 628 119 694L100 839Q92 870 110 934L88 1138H49L27 939Q45 883 26 804L5 636L0 650Z'],
  ['traps','M39 178Q51 200 112 228L43 239Z'],
  [null,'M39 151Q22 172 9 248L42 232Z'],
  ['upper','M1 280C-1 235 60 219 85 241L102 272C70 256 15 265 1 280Z'],
  ['chest','M1 280C15 265 70 256 102 272L130 308Q103 382 14 361Q1 358 1 337Z'],
  ['front','M84 239Q132 210 151 265Q177 306 161 344C120 313 122 280 84 239Z'],
  ['lats','M113 338Q104 369 104 405Q123 384 113 338Z'],
  ['biceps','M129 309C166 331 173 384 166 438L139 426Q111 382 129 309Z'],
  ['brach','M154 333Q196 350 187 419L166 438Q173 376 154 333Z'],
  ['flex',forearmEdge+'L203 587C188 527 201 478 166 438Z'],
  ['brach','M166 438C201 478 188 527 203 587'+radialEdge+'Z'],
  ['abs','M1 362Q9 355 51 370Q67 379 57 424L1 414Z M1 416L56 425L53 466L1 463Z M1 464L53 467L49 507L1 508Z M1 508L48 508Q39 553 15 584L1 588Z'],
  ['hip','M19 594L69 548Q65 597 38 649Z'],
  ['outer','M69 548L97 521C123 549 130 599 127 660Q92 602 69 548Z'],
  ['inner','M1 640L19 594L38 649L22 772Q1 712 1 640Z'],
  ['quads','M69 548Q26 691 72 779C105 697 100 610 69 548Z M69 548Q92 602 127 660Q145 770 91 843L72 779C105 697 100 610 69 548Z M38 649Q44 734 72 779L47 843Q5 820 38 649Z M72 779L91 843H47Z'],
  [null,knee],
  ['shin','M95 881Q118 918 117 966Q109 1034 83 1128H69Q62 979 95 881Z'],
  ['calf','M40 883Q19 924 24 968Q33 1022 56 1057Q68 969 40 883Z'],
  ['soleus','M24 968Q33 1022 56 1057L54 1128Q29 1011 24 968Z M117 966Q121 1012 91 1128H83Q109 1034 117 966Z'],
  [null,'M49 1128H91Q90 1156 101 1175Q128 1219 90 1221L52 1225Q35 1225 46 1180Z']
)
back.push(
  [null,'M0 554L92 543L115 649L93 832Q80 861 103 918L90 1156H52L24 943Q40 887 30 854L20 772L0 639Z'],
  ['triceps','M129 309Q188 330 187 419Q166 454 139 426Q113 378 129 309Z'],
  ['ext',forearmEdge+radialEdge+'Q166 454 139 426Z'],
  ['outer','M17 550L46 530L97 519Q132 550 123 628C93 602 72 579 17 550Z'],
  ['glutes','M1 603Q1 572 17 550C72 579 93 602 123 628Q112 682 54 669Q18 664 4 647Z'],
  ['inner','M4 647Q18 664 54 669L26 787Q11 743 4 647Z'],
  ['hams','M54 669L26 787Q19 832 43 863C56 842 65 789 54 669Z M54 669Q112 682 123 628Q81 746 78 862Q59 841 59 788Q61 744 54 669Z M123 628Q137 753 78 862Q81 746 123 628Z'],
  ['calf','M47 876Q21 912 23 964Q29 1007 56 1031C80 1017 78 900 47 876Z M85 874Q115 917 112 973Q105 1007 84 1028C64 1008 68 909 85 874Z'],
  ['soleus','M23 964Q29 1007 56 1031L53 1158Q25 1057 23 964Z M112 973Q115 1048 89 1155L84 1028Q105 1007 112 973Z'],
  [null,'M52 1152H90C110 1212 98 1226 73 1226Q34 1227 52 1152Z']
)

// The host owns selection and values. Repaint without replacing focused nodes.
function mount(host, {select, names=labels} = {}) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 1120 1254')
  svg.setAttribute('aria-label','Front and back muscle map')
  svg.style.cssText = 'display:block;width:100%;height:100%;overflow:hidden;background:var(--map-surface,var(--surface,#fff))'
  const regions = new Map()
  function path(d, transform, key, view) {
    const node = document.createElementNS(ns,'path')
    node.setAttribute('d',d)
    node.setAttribute('data-view',view)
    node.setAttribute('transform',transform)
    node.setAttribute('stroke-linejoin','round')
    if (key) {
      const title = document.createElementNS(ns,'title')
      title.textContent = names[key]
      node.append(title)
      node.setAttribute('data-muscle',key)
      node.style.cursor = 'pointer'
      // A thicker selection outline must not steal a tap from the next muscle.
      node.setAttribute('pointer-events','visibleFill')
      if (!regions.has(key)) regions.set(key,[])
      regions.get(key).push(node)
    } else {
      node.setAttribute('fill','var(--map-body,#d3d9e1)')
      node.setAttribute('pointer-events','none')
      if (d===head || d===knee) {
        node.setAttribute('stroke','var(--map-surface,var(--surface,#fff))')
        node.setAttribute('stroke-width',4)
      }
    }
    svg.append(node)
  }
  for (const [view,x,parts] of [['front',280,front],['back',840,back]]) {
    const move = 'translate('+x+' 0)'

    for (const [key,d] of parts) {
      for (const sign of [-1,1]) path(d,move+' scale('+sign+' 1)',key,view)
    }
    path(view==='front' ? head : occiput,move,null,view)
  }
  function show(view='both') {
    const both = view==='both'
    svg.setAttribute('viewBox',both ? '0 0 1120 1254' : view==='front' ? '0 0 560 1254' : '560 0 560 1254')
    svg.setAttribute('aria-label',both ? 'Front and back muscle map' : view+' muscle map')
    for (const node of svg.children) {
      node.style.display = both || node.dataset.view===view ? '' : 'none'
    }
  }
  function paint({color=()=>null, selected}={}) {
    for (const [key,nodes] of regions) {
      const fill = color(key) || 'var(--map-rest,var(--surface-3,#dce4ed))'
      for (const node of nodes) {
        node.setAttribute('fill',fill)
        node.setAttribute('stroke',selected===key ? 'var(--map-ink,#142c49)' : 'var(--map-surface,var(--surface,#fff))')
        node.setAttribute('stroke-width',selected===key ? 6 : 4)
      }
    }
  }
  svg.addEventListener('click',e=>{
    const key = e.target.closest('[data-muscle]')?.dataset.muscle
    if (key) select?.(key)
  })
  paint()
  host.replaceChildren(svg)
  return {svg,paint,show}
}
window.SetlogMuscleMap = {mount,labels}
})()
