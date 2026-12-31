import test from 'node:test';
import assert from 'node:assert/strict';
import {rollingStats} from '../assets/rolling-stats-20261231.js';
const item=(id,int=10,points=4,errors=2)=>({
 event:{id,starts_at:new Date(Date.UTC(2026,10,id)).toISOString()},
 record:{status:'published',payload:{report:{totals:{
  attack:{int,points,errors},serve:{int:10,aces:1,errors:3},block:{points:2},
  reception:{positive:6,exclamative:3,errors:1},opponent_errors:50
 }}}}
});
test('weights by actions and excludes opponent errors, never adds points to INT',()=>{
 const [w]=rollingStats([item(1),item(2,90,9,18)]);
 assert.equal(w.attack,-7);assert.equal(w.attackPoint,13);assert.equal(w.attacks,100);
 assert.equal(w.serve,-20);assert.equal(w.aceRate,10);assert.equal(w.reception,60);
 assert.deepEqual([w.points,w.errors,w.net],[19,28,-9]);
});
test('five-report window shifts one game at a time in chronological order',()=>{
 const list=rollingStats([6,3,2,1,7,5,4].map(n=>item(n)));
 assert.deepEqual(list.map(r=>r.group.map(g=>g.event.id)),[[1,2,3,4,5],[2,3,4,5,6],[3,4,5,6,7]]);
});
test('short history, missing or impossible data, cancellations, exclusions and duplicate reports',()=>{
 const draft=item(1),deleted=item(2),excluded=item(3),missing=item(4),zero=item(5,0,0,0);
 draft.record.status='draft';deleted.event.status='cancelled';excluded.event.payload={statistics_excluded:true};
 delete missing.record.payload.report.totals.serve.errors;
 assert.deepEqual(rollingStats([draft,deleted,excluded,missing,item(8,3,3,1)]),[]);
 const [w]=rollingStats([zero,zero]);assert.equal(w.group.length,1);assert.equal(w.attack,null);assert.equal(w.attackPoint,null);
});
