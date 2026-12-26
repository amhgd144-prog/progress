import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../setlog/js/core/index.js';
import {pointsFor} from '../setlog/js/core/progress.js';
const ex={id:'carry',name:'Carry',category:'weight_time',bodyPart:'full'};
const byId=new Map([[ex.id,ex]]);
const at=new Date(2026,2,3,23,59,57).getTime();
const set={id:'s1',w:32.5,t:65,type:'normal'};
const workout={id:'w',name:'Carry day',profileId:'p1',startedAt:at,endedAt:at+123000,
 exercises:[{id:'e',exerciseId:ex.id,sets:[set]}]};
const data={exercises:[ex],workouts:[workout],measurements:[],templates:[],kv:{}};
test('legacy and Duo backups preserve old reps, profiles and exact timestamps',()=>{
 for(const schema of [1,2]){
  const old=structuredClone(data);
  old.exercises[0].category='dumbbell';
  old.workouts[0].exercises[0].sets=[{id:'s0',w:20,r:8,type:'normal'}];
  if(schema===1)delete old.workouts[0].profileId;
  else old.workouts[0].profileId='p2';
  const d=c.parseBackup(JSON.stringify({app:'setlog',schema,data:old})).data;
  assert.equal(d.workouts[0].profileId,'p'+schema);
  assert.equal(d.workouts[0].startedAt,at);
  assert.deepEqual(d.workouts[0].exercises,old.workouts[0].exercises);
  assert.deepEqual(c.parseBackup(c.makeBackup(d,'1.8.0')).data.workouts,d.workouts);
 }
});
test('reject invalid backups before replacing local data',()=>{
 for(const broken of [{workouts:[workout,workout]},{exercises:[]},{workouts:[{...workout,profileId:'p3'}]},{measurements:[null]}]){
  assert.throws(()=>c.parseBackup(c.makeBackup({...data,...broken},'1.7.0')));
 }
 assert.throws(()=>c.parseBackup(JSON.stringify({app:'setlog',schema:99,data})));
});
test('timed load uses weight and seconds without volume or 1RM',()=>{
 assert.deepEqual(c.loggedFields(ex.category),['w','t']);
 assert.equal(c.setIsValid(set,ex.category),true);
 for(const invalid of [{r:3,w:30},{t:5},{w:-5,t:30},{w:0,t:0}])assert.equal(c.setIsValid(invalid,ex.category),false);
 assert.equal(c.workoutVolume(workout,byId),0);
 assert.equal(c.hasLoadRecords(ex.category),false);
 const draft=c.entryToDraft(workout.exercises[0],{unit:'kg'});
 assert.deepEqual(c.draftEntries({exercises:[draft]},{unit:'kg'},byId)[0].sets,[set]);
});
test('old entries remain editable after switching to time',()=>{
 const e={...workout.exercises[0],category:'dumbbell',sets:[{id:'old',type:'normal',w:20,r:12}]};
 const d=c.entryToDraft(e,{unit:'kg'});
 assert.deepEqual(c.draftEntries({exercises:[d]},{unit:'kg'},byId)[0].sets,e.sets);
});
test('CSV timestamp and timed load round-trip across midnight',()=>{
 const csv=c.exportCSV({workouts:[workout],exercises:byId});
 assert.match(csv,/2026-03-03 23:59:57/);
 const w=c.parseStrongCSV(csv).workouts[0];
 assert.equal(w.startedAt,at);assert.equal(w.endedAt,workout.endedAt);
 assert.equal(w.exercises[0].category,'weight_time');
 assert.equal(w.exercises[0].sets[0].t,65);
 assert.equal(w.exercises[0].sets[0].w,32.5);
});
test('combined CSV import isolates two profiles with the same timestamp',()=>{
 const partner=structuredClone(workout);partner.profileId='p2';partner.exercises[0].sets[0].w=15;
 const csv=c.exportCSV({workouts:[workout,partner],exercises:byId,includeProfile:true});
 const r=c.parseStrongCSV(csv,{profileId:'p2',profileName:'Person 2'});
 assert.equal(r.workouts[0].exercises[0].sets.length,1);
 assert.equal(r.workouts[0].exercises[0].sets[0].w,15);
});
test('progress accounts for separate sessions on one day, warm-ups and metric choice',()=>{
 const a=structuredClone(workout);a.id='early';a.startedAt-=3600000;
 a.exercises[0].sets.push({...set,w:40,type:'warmup'},{...set,w:27.5,t:70});
 const ys=(m,opts)=>pointsFor([workout,a],ex,m,opts).map(p=>p.y);
 assert.deepEqual(ys('weight',{warmups:true}),[40,32.5]);
 assert.deepEqual(ys('avg'),[30,32.5]);assert.deepEqual(ys('time'),[70,65]);
 assert.deepEqual(ys('sets'),[32.5,27.5,32.5]);assert.deepEqual(ys('rm'),[]);
 assert.deepEqual(ys('time',{since:at}),[65]);
});
