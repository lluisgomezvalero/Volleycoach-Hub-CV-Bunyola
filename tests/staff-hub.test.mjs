import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activity,personalSummary,targets,comparableWeek} from '../assets/staff-hub-20261231.js';

const event={id:'a',event_type:'training',starts_at:'2026-12-20T16:00:00Z',ends_at:'2026-12-20T17:30:00Z'};
const attendance=['present','late','justified','present'].map((official_status,i)=>({event_id:'a',player_id:String(i),official_status,effective_minutes:i===1?45:null}));
const scores=[{source:'coach_for_player',player_id:'0',score:9},{source:'player',player_id:'0',score:4},{source:'player',player_id:'1',score:6},{source:'player',player_id:'2',score:10},{source:'coach',score:9}].map(r=>({...r,event_id:'a'}));
test('uses individual minutes and one player response, excluding absences, coach and missing ratings',()=>{
 assert.deepEqual(activity(event,attendance,scores),{actual:315,score:5,count:2,present:3});
 assert.equal(activity(event,attendance,[]).actual,null);
 assert.equal(activity(event,attendance,[{...scores[1],score:0}]).actual,0);
});
test('weekly comparison includes only paired completed training sessions',()=>{
 const row={event,...targets(event,{target_rpe:6}),actual:315};
 const list=[row,{...row,actual:null},{...row,target:null},{...row,event:{...event,event_type:'match'}},{...row,event:{...event,starts_at:'2027-01-03T10:00:00Z'}}];
 assert.deepEqual(comparableWeek(list,Date.parse('2026-12-31T12:00Z')),{count:1,total:3,target:540,actual:315});
 assert.equal(targets(event,null).target,null);
 assert.equal(targets(event,{target_rpe:0}).target,0);
});
test('additional sessions count toward personal load only, not team attendance',()=>{
 const extra={...event,id:'extra',_additionalPlayer:'0'};
 const result=personalSummary([event,extra],[attendance[0],{...attendance[0],event_id:'extra'}],[scores[1],{...scores[1],event_id:'extra'}]);
 assert.equal(result.load,720);assert.equal(result.total,1);assert.equal(result.attended,1);
});
