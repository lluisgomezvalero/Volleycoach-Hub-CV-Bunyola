import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openPlayerRpeCount,createTeamWorkflows,lastTrainingTasks} from '../assets/team-workflows-20261222.js';
import {readFileSync} from 'node:fs';
const event={id:'training',event_type:'training',team_id:'a',starts_at:'2026-12-21T17:30:00Z',ends_at:'2026-12-21T19:00:00Z'};
const deadline=Date.parse('2026-12-21T22:59:59.999Z');
const closesAt=()=>deadline;
const training={event,pending:9,missing:0,coachMissing:false};

test('player reminder automatically expires at the existing submission deadline without changing the historical count',()=>{
 assert.equal(openPlayerRpeCount(training,closesAt,deadline-1),9);
 assert.equal(openPlayerRpeCount(training,closesAt,deadline),9);
 assert.equal(openPlayerRpeCount(training,closesAt,deadline+1),0);
 assert.equal(openPlayerRpeCount(training,closesAt,deadline+86400000*4),0);
 assert.equal(training.pending,9);
 assert.equal(openPlayerRpeCount(null,closesAt,deadline),0);
 assert.equal(openPlayerRpeCount(training,()=>NaN,deadline),0);
 const tasks=lastTrainingTasks([event],[{id:'p'}],[{event_id:event.id,player_id:'p',official_status:'present'}],[],e=>Date.parse(e.ends_at),deadline+1,'staff');
 assert.equal(tasks.pending,1);
 assert.equal(openPlayerRpeCount(tasks,closesAt,deadline+1),0);
 assert.equal(tasks.coachMissing,true);
});

const jsx=(type,props)=>({type,props});
const render=({now,staff=true,trainingDetails=training,wellness=false})=>{
 const React={useState(value){return [typeof value==='function'?now:value,()=>{}]},useEffect(){}};
 const {HomeTasks}=createTeamWorkflows(React,{jsx,jsxs:jsx},null,'Link','HomeRpe',{arrow:'Arrow',rpe:'Rpe',attendance:'Attendance',heart:'Heart',plan:'Plan'},closesAt);
 return HomeTasks({teamId:'a',staff,training:trainingDetails,playerId:staff?null:'p',wellness});
};
const text=tree=>JSON.stringify(tree);
test('expired player responses never keep Por cerrar visible on their own',()=>{
 assert.match(text(render({now:deadline-1})),/RPE de jugadoras/);
 assert.equal(render({now:deadline+1}),null);
});
test('other actionable staff tasks remain visible; player personal reminders are unchanged',()=>{
 const tree=render({now:deadline+1,trainingDetails:{...training,missing:1,coachMissing:true}});
 assert.match(text(tree),/Validar asistencia/);
 assert.match(text(tree),/Registrar RPE del entrenador/);
 assert.doesNotMatch(text(tree),/RPE de jugadoras/);
 assert.match(text(render({now:deadline+1,staff:false,wellness:true})),/HomeRpe/);
 assert.match(text(render({now:deadline+1,staff:false,wellness:true})),/Registrar bienestar/);
});
test('home uses the same deadline function as the session and expires without a manual refresh',()=>{
 const code=readFileSync('assets/index-evolution-20261019.js','utf8');
 assert.match(code,/createTeamWorkflows\(_,i,Q,ca,HomeRpe,\{[^}]+\},WE\)/);
 assert.match(code,/createHomeRpe\(_,i,Q,ca,fa,pn,Xh,WE\)/);
 const workflow=readFileSync('assets/team-workflows-20261222.js','utf8');
 assert.match(workflow,/window\.setTimeout\(update,Math\.max\(1,deadline-Date\.now\(\)\+1\)\)/);
});
