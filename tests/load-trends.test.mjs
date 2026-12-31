import test from 'node:test';
import assert from 'node:assert/strict';
import {trendModel,sessionsForTrend} from '../assets/load-trends-20261231.js';
const now=Date.parse('2026-12-31T12:00Z'),day=86400000,minutes=()=>90;
const events=[0,1,2,3,4,5].map(i=>({id:'s'+i,starts_at:new Date(now-(1+7*i)*day).toISOString()}));
const attendance=events.map(e=>({player_id:'p',event_id:e.id,official_status:'present'}));
const rpes=events.map((e,i)=>({player_id:'p',event_id:e.id,source:'player',score:i===0?6:4}));
const model=overrides=>trendModel({events,attendance,rpes,playerId:'p',wellness:[],minutes,now,...overrides});
test('four previous weeks form a non-overlapping baseline, including full weeks without sessions',()=>{
 const t=model();assert.equal(t.percent,50);assert.equal(t.baseline,360);
 assert.deepEqual(t.weeks.map(w=>w.load),[540,360,360,360,360]);
 const rest=model({events:events.slice(1)});assert.equal(rest.percent,-100);assert.equal(rest.missing,0);
 assert.equal(model({events:events.slice(0,5)}).percent,null);
 assert.equal(model({events:events.filter(e=>e.id!=='s2')}).baseline,270);
});
test('unknown attendance, missing RPE or late minutes suppress comparisons while absences and zero scores are explicit',()=>{
 assert.equal(model({attendance:attendance.slice(1)}).weeks[0].issues[0].reason,'Asistencia');
 assert.equal(model({rpes:rpes.slice(1)}).percent,null);
 assert.equal(model({rpes:rpes.filter(r=>r.event_id!=='s4')}).percent,null);
 const status=official_status=>model({attendance:[{...attendance[0],official_status},...attendance.slice(1)]});
 assert.equal(status('late').weeks[0].issues[0].reason,'Minutos');
 assert.equal(status('justified').weeks[0].absent,1);
 assert.equal(model({rpes:[{...rpes[0],score:0},...rpes.slice(1)]}).weeks[0].recorded,1);
});
test('extra loads are scoped by player and actual minutes, player answer supersedes manual input',()=>{
 const extra={...events[0],id:'extra',_additionalPlayer:'p'};
 const t=model({events:[...events,extra,extra,{...extra,id:'other',_additionalPlayer:'q'}],attendance:[...attendance,{...attendance[0],event_id:'extra',effective_minutes:30}],rpes:[{...rpes[0],source:'coach_for_player',score:9},...rpes,{...rpes[0],event_id:'extra',source:'coach_for_player',score:3}]});
 assert.equal(t.weeks[0].load,630);assert.equal(t.missing,0);
});
test('fatigue averages only include individual samples, missing weeks have no fatigue value',()=>{
 const t=model({wellness:[{player_id:'p',entry_date:'2026-12-31',fatigue:3},{player_id:'p',entry_date:'2026-12-25',fatigue:1},{player_id:'q',entry_date:'2026-12-31',fatigue:5}]});
 assert.equal(t.weeks[0].fatigue,2);assert.equal(t.weeks[1].fatigue,null);
});
test('session trends exclude cancelled, ongoing and extra entries and include coach-entered player responses once',()=>{
 const list=sessionsForTrend([events[0],{...events[1],status:'cancelled'},{...events[2],_additionalPlayer:'p'},{...events[3],starts_at:new Date(now-60000).toISOString()}],[...rpes,{...rpes[0],source:'coach_for_player',player_id:'b',score:4}],[...attendance,{...attendance[0],player_id:'b'}],minutes,now);
 assert.equal(list.length,1);assert.equal(list[0].average,5);assert.equal(list[0].responses,2);
});
