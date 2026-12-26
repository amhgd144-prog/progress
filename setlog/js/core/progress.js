import { isWorking, hasLoadRecords, setVolume, est1RM, usesWeight, usesTime } from './calc.js';

// Group repeated entries by workout ID, never by calendar date.
export function pointsFor(workouts, ex, metric, { warmups=false, since=0, formula }={}) {
  const points = [];
  for (const w of workouts) {
    if (w.startedAt < since) continue;
    const items = [];
    for (const e of w.exercises) {
      if (e.exerciseId !== ex.id) continue;
      const cat = e.category || ex.category;
      for (const [i,s] of e.sets.entries()) {
        if (!warmups && !isWorking(s)) continue;
        let y;
        if (metric === 'time' && usesTime(cat)) y = s.t;
        if (metric === 'reps') y = s.r;
        if (metric === 'volume' && hasLoadRecords(cat)) y = setVolume(s,cat,w.startedAt);
        if (metric === 'rm' && hasLoadRecords(cat)) y = est1RM(s.w,s.r,formula) || null;
        if (['weight','avg','sets'].includes(metric) && usesWeight(cat)) y = s.w;
        if (Number.isFinite(y)) items.push({s,cat,n:i+1,y});
      }
    }
    if (!items.length) continue;
    const base = {x:w.startedAt,id:w.id,name:w.name};
    if (metric === 'sets') {
      for (const item of items) points.push({...base,y:item.y,items:[item]});
    } else {
      const total = items.reduce((sum,a)=>sum+a.y,0);
      const y = metric === 'avg' ? total/items.length : metric === 'volume' ? total : Math.max(...items.map(a=>a.y));
      points.push({...base,y,items});
    }
  }
  return points.sort((a,b)=>a.x-b.x);
}
