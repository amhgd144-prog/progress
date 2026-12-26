import { html, useState } from '../lib.js';
import { S, useStore, workoutsFor, profileLabel, getProfile, withProfileCalc } from '../store.js';
import { Screen, Seg, push, nav } from '../ui.js';
import { fmt, fmtClock, kgTo, fmtNum } from '../util.js';
import { setText, wUnit } from '../format.js';
import { niceTicks } from '../charts.js';
import { usesWeight, usesTime, hasLoadRecords } from '../calc.js';
import { pointsFor } from '../core/progress.js';

const ranges = ['1M','3M','6M','1Y','All'].map((label,i)=>({label,value:[1,3,6,12,0][i]}));
const labels = {weight:'Heaviest weight',avg:'Average weight',sets:'Individual sets',rm:'Estimated 1RM',volume:'Session volume',time:'Longest duration',reps:'Most reps'};
const date = t => new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const stamp = t => fmt.short(t) + ' · ' + new Date(t).toLocaleTimeString();
import {Muscles} from './muscles.js';
export function ProgressTab(){
 const [view,switchTo]=useState('Exercises');
 useStore('nav');
 if(nav.tab!=='progress')return null;
 return html`<${Screen} large="Progress">
 <div style="margin-bottom:12px"><${Seg} options=${['Exercises','Muscles'].map(value=>({value,label:value}))} value=${view} onChange=${switchTo}/></div>
 <div hidden=${view!=='Exercises'}><${ExerciseGraph}/></div>
 ${view==='Muscles'&&html`<${Muscles}/>`}<//>`;
}
function ExerciseGraph() {
  useStore('workouts','exercises','settings','profiles','profile','nav');
  const [id,choose] = useState('');
  const [query,search] = useState('');
  const [editing,open] = useState(false);
  const [mode,select] = useState('both');
  const [measure,setMetric] = useState('weight');
  const [months,setMonths] = useState(0);
  const [warmups,toggle] = useState(false);
  const [selection,pick] = useState('');
  if (nav.tab !== 'progress') return null;
  const all = [...S.exercises.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const ex = S.exercises.get(id) || S.exercises.get(S.workouts[0]?.exercises[0]?.exerciseId) || all.find(e=>e.name==='Bench Press (Barbell)') || all[0];
  if (!ex) return null;
  const cats = new Set([ex.category]);
  for (const w of S.workouts) for (const e of w.exercises) if (e.exerciseId===ex.id && e.category) cats.add(e.category);
  const metrics = [...([...cats].some(usesWeight)?['weight','avg','sets']:[]),...([...cats].some(usesTime)?['time']:[]), ...([...cats].some(hasLoadRecords)?['rm','volume']:[])];
  if (!metrics.length) metrics.push('reps');
  const metric = metrics.includes(measure)?measure:metrics[0];
  const time = metric==='time', unit = time?'':metric==='reps'?'reps':wUnit();
  const format = v => time ? fmtClock(Math.round(v)) : fmtNum(v,2);
  const value = v => format(v)+' '+unit;
  const cutoff = new Date();
  cutoff.setHours(0,0,0,0);
  const day = cutoff.getDate();
  cutoff.setDate(1); cutoff.setMonth(cutoff.getMonth()-months);
  cutoff.setDate(Math.min(day,new Date(cutoff.getFullYear(),cutoff.getMonth()+1,0).getDate()));
  const series = ['p1','p2'].filter(pid=>mode==='both'||mode===pid).map(pid=>{
    const points = withProfileCalc(pid,()=>pointsFor(workoutsFor(pid),ex,metric,{warmups,since:months?+cutoff:0,formula:S.settings.formula}));
    const color=getProfile(pid).color;
    return {pid,color,points:points.map((p,i)=>({...p,pid,color,key:pid+':'+p.id+':'+i,y:unit===wUnit()?kgTo(p.y,unit):p.y}))};
  });
  const pts=series.flatMap(s=>s.points).sort((a,b)=>a.x-b.x);
  const selected=pts.find(p=>p.key===selection)||pts.at(-1);
  const first=pts[0]?.x,last=pts.at(-1)?.x;
  const ticks=pts.length?niceTicks(Math.min(...pts.map(p=>p.y)),Math.max(...pts.map(p=>p.y)),4,{time}).filter(t=>t>=0):[];
  if(ticks.length===1) ticks.push(ticks[0]+1);
  const x=p=>last===first?190:58+(p.x-first)/(last-first)*266;
  const y=p=>158-(p.y-ticks[0])/(ticks.at(-1)-ticks[0])*140;
  const step=dir=>pick(pts[pts.indexOf(selected)+dir]?.key);
  return html`<div class="progress-view">
      <button class="pick-ex" onClick=${()=>{search('');open(!editing);}}>${ex.name} <span>⌄</span></button>
      ${editing && html`<div class="progress-options">
        <input class="input" autoFocus placeholder="Search exercises" value=${query} onInput=${e=>search(e.target.value)} />
        <div>${all.filter(e=>e.name.toLowerCase().includes(query.trim().toLowerCase())).map(e=>html`<button key=${e.id} onClick=${()=>{choose(e.id);open(false);pick('');setMetric('weight');}}>${e.name}</button>`)}</div></div>`}
      <${Seg} options=${['p1','p2','both'].map(value=>({value,label:value==='both'?'Both':profileLabel(value)}))} value=${mode} onChange=${select} />
      <div class="progress-controls">
        <select aria-label="Metric" value=${metric} onChange=${e=>{setMetric(e.target.value);pick('');}}>${metrics.map(m=>html`<option value=${m} selected=${metric===m}>${labels[m]}</option>`)}</select>
        <label><input type="checkbox" checked=${warmups} onChange=${e=>toggle(e.target.checked)} /> Warm-ups</label>
      </div>
      <${Seg} options=${ranges} value=${months} onChange=${setMonths} />
      ${selected ? html`<section class="plot">
        <div class="legend">${series.map(s=>html`<strong style=${{color:s.color}}>${s.pid==='p1'?'●':'◆'} ${profileLabel(s.pid)}</strong>`)}<small>${time?'min:sec':unit}</small></div>
        <svg viewBox="0 0 344 190" role="img" aria-label=${labels[metric]}>
          ${ticks.map(t=>html`<g><line x1="54" x2="326" y1=${y({y:t})} y2=${y({y:t})} stroke="var(--line)" /><text x="48" y=${y({y:t})+4} text-anchor="end">${format(t)}</text></g>`)}
          ${series.map(s=>html`<g>
            ${metric!=='sets' && html`<polyline points=${s.points.map(p=>x(p)+','+y(p)).join(' ')} fill="none" stroke=${s.color} stroke-width="2" stroke-dasharray=${s.pid==='p2'?'5 3':'none'} />`}
            ${s.points.map(p=>html`<g transform=${'translate('+x(p)+' '+y(p)+')'} onClick=${()=>pick(p.key)}>
              ${selected===p && html`<circle r="9" fill="none" stroke=${p.color} />`}
              <path d=${s.pid==='p1'?'M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0':'M0 -5L5 0L0 5L-5 0Z'} fill=${p.color} stroke="var(--surface)" />
              <circle r="11" fill="transparent" /></g>`)}
          </g>`)}
          <text x="55" y="181">${date(first)}</text>${last!==first && html`<text text-anchor="end" x="327" y="181">${date(last)}</text>`}
        </svg>
        <div class="progress-point"><button aria-label="Previous point" disabled=${selected===pts[0]} onClick=${()=>step(-1)}>‹</button>
        <button class="point-detail" onClick=${()=>push('workout-detail',{id:selected.id})}>
          <strong style=${{color:selected.color}}>${profileLabel(selected.pid)} · ${value(selected.y)}</strong>
          <small>${stamp(selected.x)}</small>
          <small>${selected.items.map(i=>'#'+i.n+' '+setText(i.s,i.cat)).join(' · ')}</small>
        </button><button aria-label="Next point" disabled=${selected===pts.at(-1)} onClick=${()=>step(1)}>›</button></div>
      </section>` : html`<p class="footnote">No matching sets. Try All or include warm-ups.</p>`}
      ${series.map(({pid,color,points})=>{
        if(!points.length) return html`<p class="footnote">${profileLabel(pid)} · No data in this range</p>`;
        const start=points[0].y,end=points.at(-1).y,delta=end-start;
        const change=(delta<0?'−':delta>0?'+':'')+value(Math.abs(delta))+(start?' ('+(delta>0?'+':'')+fmtNum(delta/start*100,1)+'%)':'');
        return html`<section class="plot"><div class="legend"><strong style=${{color}}>${profileLabel(pid)}</strong><span>${change}</span></div>
          <div class="progress-stats">${[['Start',start],['Latest',end],['Best',Math.max(...points.map(p=>p.y))]].map(([k,v])=>html`<div><small>${k}</small><strong>${value(v)}</strong></div>`)}</div></section>`;
      })}
    </div>`;
}
