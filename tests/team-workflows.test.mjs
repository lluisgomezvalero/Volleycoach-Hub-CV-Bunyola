import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventLink,eventRoute,lastTrainingTasks,hasDraftChanges,calendarResources,planTask} from '../assets/team-workflows-20261222.js';
import {previousOpponentPlan,opponentObservations,normalizeTactics} from '../assets/game-plan-tactics-20261101.js';
import {loadTrainingPage,trainingAttendance,createTrainingAgenda} from '../assets/training-agenda-20261210.js';

const now=Date.parse('2026-12-22T12:00:00Z');
const endTime=event=>Date.parse(event.ends_at);
const session=(id,starts_at,extra={})=>({id,team_id:'a',event_type:'training',starts_at,ends_at:new Date(Date.parse(starts_at)+90*60000).toISOString(),...extra});
const past=session('last','2026-12-21T18:00:00.000Z');
const match=session('match','2026-12-28T15:00:00.000Z',{event_type:'match',payload:{opponent:'CV Sóller'}});
const publication={id:'published',team_id:'a',event_id:match.id,status:'published',created_at:'2026-12-22T10:00:00Z',payload:{plan:{opponentDefense:'open'}}};
const draft={...publication,id:'draft',status:'draft',updated_at:'2026-12-22T11:00:00Z',payload:{plan:{opponentDefense:'box'}}};

function fixture(data){
 const calls=[];
 function from(table){
  const log={table,columns:'',filters:[]};calls.push(log);
  let rows=data[table]||[],start=0,stop;
  function where(k,v,condition){log.filters.push([k,v]);rows=rows.filter(row=>condition(row[k]));return query;}
  const query={
   select(cols){log.columns=cols;return this;},
   order(){return this;},limit(n){stop=n;return this;},range(a,b){start=a;stop=b+1;return this;},
   eq(k,v){return where(k,v,x=>x===v);},in(k,v){return where(k,v,x=>v.includes(x));},
   gte(k,v){return where(k,v,x=>x>=v);},lt(k,v){return where(k,v,x=>x<v);},lte(k,v){return where(k,v,x=>x<=v);},
   not(k){return where(k,null,x=>x!=null);},
   then(resolve,reject){return Promise.resolve({data:rows.slice(start,stop),error:null}).then(resolve,reject);}
  };
  return query;
 }
 return {from,rpc:from,calls};
}
test('only latest finished training counts, and only validated participants owe RPE',()=>{
 const events=[session('active','2026-12-22T11:30:00Z'),session('cancelled','2026-12-22T09:00:00Z',{status:'cancelled'}),past,session('older','2026-12-14T19:00:00Z')];
 const players=Array.from({length:7},(_,id)=>({id,active:id!==6}));
 const rows=['present','late','justified','unjustified',null,'present'].map((official_status,player_id)=>({event_id:'last',player_id,official_status,player_response:'yes'}));
 const scores=[{event_id:'last',player_id:0,source:'coach_for_player',score:0},{event_id:'last',player_id:1,source:'coach',score:5},{event_id:'older',player_id:1,source:'player',score:6},{event_id:'last',player_id:5,source:'player',score:4}];
 const count=()=>lastTrainingTasks(events,players,rows,scores,endTime,now);
 assert.deepEqual(count(),{event:past,missing:1,pending:1});
 rows[4].official_status='justified';
 scores.push({event_id:'last',player_id:1,source:'player',score:4});
 assert.deepEqual(count(),{event:past,missing:0,pending:0});
 assert.equal(lastTrainingTasks(events.slice(0,2),players,rows,scores,endTime,now),null);
});
test('draft kept after publication only prompts for newer unpublished edits',()=>{
 assert.equal(hasDraftChanges(undefined,publication),false);
 assert.equal(hasDraftChanges(draft,null),true);
 assert.equal(hasDraftChanges(draft,publication),true);
 assert.equal(hasDraftChanges({...draft,payload:publication.payload},publication),false);
 assert.equal(hasDraftChanges({...draft,updated_at:'2026-12-22T09:00:00Z'},publication),false);
});
test('reading an older version or another player opening this plan does not dismiss my task',async()=>{
 const reads=[{player_id:'p',game_plan_id:'older'},{player_id:'other',game_plan_id:'published'}];
 const db=fixture({game_plan_reads:reads,game_plans:[draft]});
 assert.equal(await planTask(db,'a',match,publication,false,'p'),true);
 reads.push({player_id:'p',game_plan_id:'published'});
 assert.equal(await planTask(db,'a',match,publication,false,'p'),false);
 assert.equal(await planTask(db,'a',match,publication,true),true);
 assert.equal(await planTask(db,'a',match,null,false,'p'),false);
 assert.equal(await planTask(db,'b',match,publication,false,'p'),false);
});
test('calendar uses published reports for players, staff-only access to reads and excludes opted-out matches',async()=>{
 const report={...publication,'payload->report':{}};
 const db=fixture({game_plans:[publication],match_statistics:[report],get_published_match_statistics:[report]});
 assert.deepEqual(await calendarResources(db,match,false),{plan:true,planReads:false,report:true,reportReads:false,canImport:false});
 assert.deepEqual(db.calls.map(c=>c.table),['game_plans','get_published_match_statistics']);
 assert.deepEqual(await calendarResources(db,match,true),{plan:true,planReads:true,report:true,reportReads:true,canImport:false});
 assert.equal((await calendarResources(fixture({}),match,true)).canImport,true);
 const excluded=fixture({});
 assert.equal((await calendarResources(excluded,{...match,payload:{statistics_excluded:true}},true)).report,false);
 assert.equal(excluded.calls.length,1);
 const hidden=await calendarResources(fixture({game_plans:[draft]}),match,false);
 assert.ok(!hidden.report&&!hidden.plan&&!hidden.canImport);
});
test('links preserve team, session and action and reject a foreign team',()=>{
 const link=eventLink('game-plan','e/34','a','reads'),url=new URL(link,'https://test.invalid');
 const teams=[{id:'b'},{id:'a'}];
 assert.deepEqual(eventRoute(url.search,teams),{eventId:'e/34',team:teams[1],allowed:true,reads:true,importReport:false});
 assert.equal(eventRoute(url.search,[teams[0]]).eventId,null);
 assert.equal(eventRoute('?team=a&event=e&import=1',teams).importReport,true);
 assert.match(eventLink('training','id','a','rpe'),/event=id&team=a&mode=rpe/);
});
test('reuse picks the last publication against the same team including away matches, with no partial name match',()=>{
 function opponent(id,date,payload,other={}){
  return {event:{...match,id,starts_at:date,payload,title:'CV Soller vs CV Bunyola',...other},publication:{...publication,event_id:id}};
 }
 const away=opponent('away','2026-10-12',{}),older=opponent('old','2026-09-10',{opponent:'Soller'});
 const rows=[older,away,opponent('similar','2026-11-18',{opponent:'CV Soller B'}),opponent('future','2026-12-26',{opponent:'CV Soller'}),opponent('foreign','2026-12-18',{opponent:'CV Soller'},{team_id:'other'})];
 assert.equal(previousOpponentPlan(match,rows,'CV Bunyola',now),away);
 const keyed={...match,payload:{opponent_key:'a',opponent:'Sóller'}};
 assert.equal(previousOpponentPlan(keyed,[opponent('bad','2026-12-12',{opponent_key:'b',opponent:'Sóller'})],'CV Bunyola',now),null);
});
test('copy keeps current edits, rotations, objectives and comments and makes copied attackers private',()=>{
 const blank={...normalizeTactics(),attackers:{z2:{name:'',directions:[],visibleToPlayers:false,tipZone:8}},servePct:{z1:0},opponentReceivers:[{name:'',level:'red',depth:'long'}]};
 const current={...blank,opponentDefense:'diamond',playerComments:'Nuevo',openingServeRotation:'R2'};
 const prior={...blank,opponentDefense:'open',servePct:{z1:85},playerComments:'Anterior',openingServeRotation:'R4',serveTargets:{z3:'primary'},opponentServers:[{dorsal:'8'}],opponentReceivers:[{name:'L',depth:'long',level:'red'}],attackers:{z2:{name:'A',directions:['line'],visibleToPlayers:true,tipZone:8}}};
 const patch=opponentObservations(current,prior,blank);
 assert.deepEqual(Object.keys(patch).sort(),['attackers','opponentReceivers','opponentServers','servePct']);
 assert.equal(patch.attackers.z2.visibleToPlayers,false);
 assert.equal(opponentObservations({...current,...patch},prior,blank),null);
 patch.opponentServers[0].dorsal='3';
 assert.equal(prior.opponentServers[0].dorsal,'8');
});
const page={teamId:'a',mode:'upcoming',start:'2026-12-21',month:'2026-12',endTime,now};
test('two weeks initially, skip gaps, pin next training, and request attendance only for visible rows',async()=>{
 const events=[past,session('first','2026-12-23T18:00:00.000Z'),session('second','2026-12-28T18:00:00.000Z'),session('far','2027-01-19T18:00:00.000Z'),session('last2','2027-01-22T18:00:00.000Z')];
 const db=fixture({events});
 const data=await loadTrainingPage(db,{...page,months:null});
 assert.deepEqual(data.events.map(e=>e.id),['first','second']);
 assert.equal(data.later.id,'far');
 assert.deepEqual(db.calls.filter(c=>c.table==='attendance').map(c=>c.filters[0][1]),[['first','second']]);
 assert.equal(db.calls.filter(c=>c.table==='events'&&!c.filters.some(([k])=>k==='starts_at')).length,0);
 const moved=await loadTrainingPage(db,{...page,start:'2027-01-18'});
 assert.equal(moved.featured.id,'first');
 assert.deepEqual(moved.events.map(e=>e.id),['first','far','last2']);
 const gap=await loadTrainingPage(fixture({events:events.slice(3)}),page);
 assert.equal(gap.featured.id,'far');assert.equal(gap.later.id,'last2');
 const jsx=(type,props)=>({type,props}),agenda=createTrainingAgenda({useState:value=>[value,()=>{}]}, {jsx,jsxs:jsx});
 assert.doesNotThrow(()=>agenda({upcoming:data.events,history:[],page:{...data,months:null,start:page.start},mode:'upcoming',featuredId:'first',renderEvent:()=>null}));
});
test('requested old session is retrieved by ID within team without moving the next session',async()=>{
 const other={...past,id:'other',team_id:'b'},future=session('first','2026-12-23T18:00:00.000Z'),db=fixture({events:[past,other,future]});
 const result=await loadTrainingPage(db,{...page,targetId:'last'});
 assert.equal(result.direct.id,'last');assert.equal(result.featured.id,'first');
 assert.equal((await loadTrainingPage(db,{...page,targetId:'other'})).direct,undefined);
});
test('history loads only Madrid month across DST and caches only the month index',async()=>{
 const events=[session('sept','2026-09-30T21:59:00.000Z'),session('oct','2026-09-30T22:00:00.000Z'),session('dst','2026-10-31T22:30:00.000Z'),session('nov','2026-10-31T23:00:00.000Z')];
 const db=fixture({events});
 const result=await loadTrainingPage(db,{...page,mode:'history',month:'2026-10'});
 assert.deepEqual(result.events.map(e=>e.id),['oct','dst']);
 assert.deepEqual(result.months.sort(),['2026-09','2026-10','2026-11']);
 await loadTrainingPage(db,{...page,mode:'history',month:'2026-11',months:result.months});
 assert.equal(db.calls.filter(c=>c.columns==='id,starts_at,status').length,1);
 assert.deepEqual(db.calls.filter(c=>c.table==='attendance').map(c=>c.filters[0][1]),[['oct','dst'],['nov']]);
});
test('the team attendance view never truncates the roster after the 1000th record',async()=>{
 const ids=Array.from({length:51},(_,i)=>'id'+i);
 const attendance=ids.flatMap(event_id=>Array.from({length:35},(_,i)=>({event_id,player_id:i,official_status:'late'})));
 assert.equal((await trainingAttendance(fixture({attendance}),ids,true)).data.length,1785);
});
