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
// The thin teres major contour is separate from the rotator cuff.
const back = [
  ['traps','M0 148C23 147 20 178 49 194C68 206 95 214 115 231L94 239C64 231 26 238 0 212Z'],
  ['mid','M0 212C26 238 64 231 94 239Q79 252 62 265Q37 270 0 306Z'],
  ['lowerTraps','M0 306Q37 270 62 265C58 299 61 312 53 335C42 364 16 378 0 408Z'],
  ['rear','M62 265Q79 252 94 239Q113 229 126 234C150 244 174 287 169 334Q147 317 129 309Q110 299 101 279Q94 265 62 265Z'],
  ['cuff','M62 265Q94 265 101 279L108 291C87 294 75 311 58 318Q59 292 62 265Z'],
  ['cuff','M58 318C75 311 87 294 108 291L118 302C95 304 81 322 53 335Z'],
  [null,'M53 335C81 322 95 304 118 302L129 309L126 328Q99 349 53 335Z'],
  ['lats','M53 335Q99 349 126 328C123 422 63 450 46 530Q39 491 24 451C12 417 14 392 27 376Q46 355 53 335Z'],
  ['spine','M0 408Q15 383 26 376C11 399 16 425 24 451L17 551L0 566Z'],
  ['ql','M24 451Q39 491 46 530L17 551Z'],
  ['oblique','M94 430Q59 475 46 530L93 522Q101 508 94 433Z']
]
const front = [
  ['oblique','M104 350Q103 393 94 446C90 476 106 511 98 530L39 574Q54 529 56 490Q56 443 60 406L60 369Z'],
  ['serratus','M105 347Q88 361 59 367Q74 371 78 382L104 369Z M104 369Q84 376 65 389Q76 390 80 401L102 390Z M102 390Q81 397 64 410Q75 412 78 423L99 411Z M99 411Q78 419 62 432Q73 433 76 445L95 433Z']
]

// Coordinates in Study 04 units, relative to each figure's midline.
const head = 'M0 19C38 19 58 49 52 88Q67 82 55 116Q52 126 45 126Q43 149 18 168Q0 178 -18 168Q-43 149 -45 126Q-52 126 -55 116Q-67 82 -52 88C-58 49 -38 19 0 19Z'
const occiput = 'M0 19C38 19 58 49 52 88Q67 82 55 116Q52 126 45 126Q43 153 32 169Q0 121 -32 169Q-43 153 -45 126Q-52 126 -55 116Q-67 82 -52 88C-58 49 -38 19 0 19Z'
const hands = 'M201 604L232 601Q247 610 256 630L264 655Q263 665 254 659L242 643L246 693Q243 706 237 697L231 664L232 709Q226 721 222 709L218 669L216 715Q210 724 206 714L205 665L201 698Q193 707 191 695C191 660 183 631 201 604Z'
const common = [
  [null,'M0 171L39 140L43 199L122 238L168 309L184 417Q219 472 222 603L193 609L142 439L123 322L86 395L87 524L0 610Z'],
  ['grip',hands],
  ['side','M124 231C166 235 195 292 170 347L160 335Q172 268 124 231Z']

]
front.unshift(...common)
back.unshift(...common)
front.push(
  [null,'M0 584L93 523Q120 628 119 694L100 839Q92 870 110 934L88 1138H49L34 939Q48 892 26 804L5 636L0 650Z'],
  ['traps','M39 178Q51 200 112 228L51 236Z'],
  [null,'M39 151Q22 172 9 248L42 232Z'],
  ['upper','M1 279C-3 239 55 220 101 272C69 258 27 264 1 279Z'],
  ['chest','M1 280C15 265 70 256 102 272L130 308Q103 382 14 361Q1 358 1 337Z'],
  ['front','M84 239Q132 210 151 265Q177 306 161 344C120 313 122 280 84 239Z'],
  ['lats','M113 338Q104 369 104 405Q123 384 113 338Z'],
  ['biceps','M129 311C166 330 184 410 166 444C142 458 107 362 129 311Z'],
  ['brach','M172 341Q200 377 185 431L176 422Q178 379 165 350Z M181 430C206 469 195 512 201 604L189 605Q188 538 157 503Z'],
  ['flex','M137 435Q178 469 187 527L151 496Q136 476 137 435Z M143 485Q190 521 191 605L181 605Q173 566 155 541Z M187 426Q227 459 232 602L213 603Q211 555 197 533Q195 460 187 426Z'],
  ['abs','M1 362Q9 355 51 370Q67 379 57 424L1 414Z M1 416L56 425L53 466L1 463Z M1 464L53 467L49 507L1 508Z M1 508L48 508Q39 553 15 584L1 588Z'],
  ['hip','M41 634L28 609L79 549Z'],
  ['outer','M82 540Q117 583 126 660Q89 606 82 540Z'],
  ['inner','M1 645L28 606Q51 634 22 758Q1 682 1 645Z'],
  ['quads','M81 548C59 613 31 668 73 778C115 721 107 634 81 548Z M87 569Q146 666 120 784L90 845C59 802 99 757 100 698Z M42 635C41 713 92 805 43 849Q-1 817 42 635Z M71 777L88 844L49 844Z'],
  [null,'M50 850Q64 839 88 850Q88 887 67 890Q48 889 50 850Z'],
  ['shin','M95 889C130 945 110 1013 83 1128Q75 995 95 889Z'],
  ['calf','M46 898Q7 957 56 1060Q62 955 46 898Z'],
  ['soleus','M28 995Q57 1054 57 1129L51 1126Z M117 968L90 1128H82Z'],
  [null,'M49 1128H91Q90 1156 101 1175Q128 1219 90 1221L52 1225Q35 1225 46 1180Z']
)
back.push(
  [null,'M0 554L92 543L114 649L98 865L109 931L90 1156H52L30 943L36 881L14 772L0 639Z'],
  ['triceps','M130 309Q195 337 187 426L172 390Q183 478 146 430Q113 380 130 309Z'],
  ['ext','M185 427Q204 452 212 498L200 605L186 605Q189 542 157 500Z M145 443Q165 460 157 500Q176 525 186 605H177Q142 546 145 443Z M212 498Q228 536 231 601L200 605Z'],
  ['outer','M38 536Q95 495 111 579Q85 546 38 536Z M102 588Q143 648 116 762L100 667Z'],
  ['glutes','M1 606C1 541 88 497 112 587C142 696 1 688 1 632Z'],
  ['inner','M4 647Q21 665 54 669L27 794Q11 743 4 647Z'],
  ['hams','M54 669C56 734 17 764 26 841L44 882Q76 847 54 669Z M54 669Q99 669 106 652Q109 717 86 782L77 882Q50 866 54 669Z M106 652C128 718 101 810 86 863L86 782Q109 717 106 652Z'],
  ['calf','M51 882Q8 949 56 1031C80 1017 81 897 51 882Z M88 881C130 958 114 993 84 1028C64 1008 68 909 88 881Z'],
  ['soleus','M24 968Q33 1006 56 1031Q49 1104 53 1158C42 1121 25 1014 24 968Z M115 971Q111 1048 89 1155Q94 1094 84 1028Z'],
  [null,'M52 1152H90C110 1212 98 1226 73 1226Q34 1227 52 1152Z']
)

// The host owns selection and values. Repaint without replacing focused nodes.
function mount(host, {select, names=labels} = {}) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 1120 1254')
  svg.setAttribute('aria-label','Front and back muscle map')
  svg.style.cssText = 'display:block;width:100%;height:100%;background:var(--map-surface,var(--surface,#fff))'
  const regions = new Map()
  function path(d, transform, key, view) {
    const node = document.createElementNS(ns,'path')
    node.setAttribute('d',d)
    node.setAttribute('transform',transform)
    node.setAttribute('stroke-linejoin','round')
    if (key) {
      const title = document.createElementNS(ns,'title')
      title.textContent = names[key]
      node.append(title)
      node.setAttribute('data-muscle',key)
      node.setAttribute('data-view',view)
      node.style.cursor = 'pointer'
      // A thicker selection outline must not steal a tap from the next muscle.
      node.setAttribute('pointer-events','visibleFill')
      if (!regions.has(key)) regions.set(key,[])
      regions.get(key).push(node)
    } else {
      node.setAttribute('fill','var(--map-body,#d3d9e1)')
      node.setAttribute('pointer-events','none')
      if (d===head || d.startsWith('M50 850')) {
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
    path(view==='front' ? head : occiput,move)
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
  return {svg,paint}
}
window.SetlogMuscleMap = {mount,labels}
})()
