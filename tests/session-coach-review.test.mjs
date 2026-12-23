import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {coachRpeOpen,coachRpeRecorded,coachObservationText,coachObservationFields,allowedStatisticsView} from '../assets/session-coach-review-20261223.js';
import {lastTrainingTasks} from '../assets/team-workflows-20261222.js';
const source=readFileSync('assets/index-evolution-20261019.js','utf8');
const session=source.slice(source.indexOf('function tN('),source.indexOf('const TrainingAgenda='));
test('coach can add a missing RPE after any completed active session; player deadline remains independent',()=>{
 assert.equal(coachRpeOpen({},true,true),true);
 assert.equal(coachRpeOpen({},false,true),false);
 assert.equal(coachRpeOpen({},true,false),false);
 assert.equal(coachRpeOpen({status:'cancelled'},true,true),false);
 assert.match(session,/Te=m\?coachRpeOpen\(a,x,m\):p&&\(N\|\|oe\)/);
 assert.ok(session.includes('if(Te&&!(p&&Le)&&!(m&&we)&&rpeSaveLock.current.acquire())'));
 assert.ok(!session.includes('RPE previsto no registrado'));
});
test('Home separates a coach missing score from individual player responses and accepts a real zero',()=>{
 const event={id:'e',event_type:'training',starts_at:'2026-12-21T18:00:00Z',ends_at:'2026-12-21T20:00:00Z'};
 const players=[{id:'p'}],attendance=[{event_id:'e',player_id:'p',official_status:'present'}],rpes=[];
 const tasks=()=>lastTrainingTasks([event],players,attendance,rpes,row=>Date.parse(row.ends_at),Date.parse('2026-12-23'),'coach');
 assert.equal(tasks().coachMissing,true);assert.equal(tasks().pending,1);
 rpes.push({event_id:'e',source:'coach',coach_profile_id:'other',score:4});
 assert.equal(tasks().coachMissing,true);
 rpes.push({event_id:'e',source:'coach',coach_profile_id:'coach',score:0});
 assert.equal(tasks().coachMissing,false);assert.equal(tasks().pending,1);
 rpes.push({event_id:'e',source:'player',player_id:'p',score:5});
 assert.equal(tasks().pending,0);assert.equal(coachRpeRecorded(rpes,'e','coach'),true);
});
test('one observations field preserves both legacy texts and stays fixed-size',()=>{
 assert.equal(coachObservationText({assessment:'Recepción',continuity_notes:'Bloqueo'}),'Recepción\n\nBloqueo');
 assert.equal(coachObservationText({continuity_notes:'Nota antigua'}),'Nota antigua');
 const text=coachObservationText({assessment:'Recepción',continuity_notes:'Bloqueo'});
 assert.equal(coachObservationText(coachObservationFields(text)),text);
 assert.ok(session.includes('className:"cvb-coach-observations"'));
 assert.ok(!session.includes('Notas para la próxima sesión'));
 assert.match(readFileSync('assets/session-coach-review-20261223.css','utf8'),/resize:none/);
});
test('distribution is not available in player views even when a previous tab selection is retained',()=>{
 assert.equal(allowedStatisticsView('distribution',false),'matches');
 assert.equal(allowedStatisticsView('distribution',true),'distribution');
 assert.equal(allowedStatisticsView('evolution',false),'evolution');
 const stats=readFileSync('assets/StatisticsPage-evolution-20261019.js','utf8');
 assert.ok(stats.includes('i&&statsView==="distribution"?e.jsx(AttackDistribution,{items:v,staff:i})'));
 assert.ok(stats.includes('i?e.jsx("button",{type:"button",role:"tab","aria-selected":statsView==="distribution"'));
});
