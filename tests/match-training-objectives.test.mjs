import {test} from 'node:test';
import assert from 'node:assert/strict';
import {objectiveSuggestions,trainingObjectives,objectiveProgress,canAssign,addObjectives,changeObjective,saveObjectives,linkedSessions,candidateSessions,createTrainingObjectivesUI} from '../assets/match-training-objectives-20261223.js';
const now=Date.parse('2026-12-23T12:00:00Z');
const iso=n=>new Date(now+n*3600000).toISOString();
const source={id:'match',team_id:'a',event_type:'match',title:'CV Bunyola vs Rival',starts_at:iso(-48),ends_at:iso(-46),payload:{opponent:'Rival'}};
const training={id:'session',team_id:'a',event_type:'training',title:'Entrenamiento',starts_at:iso(5),ends_at:iso(7),updated_at:iso(-2),payload:{plan:'Recepción en parejas',recurrence_id:'weekly',duration:120}};
const field='match_training_objectives',withGoals=(event,list)=>({...event,payload:{...event.payload,[field]:list}});
const ids=()=>{let id=0;return()=>String(++id)};
test('only explicit team report suggestions, never private player feedback or automatic inferred priorities',()=>{
 assert.deepEqual(objectiveSuggestions({headline:'Resumen',positive:'Buen saque',key_issue:'  Cobertura  ',next_objective:'Transición'}),[{label:'A mejorar',text:'Cobertura'},{label:'Próximo partido',text:'Transición'}]);
});
test('assignment is limited to future sessions after the source match in same team, excludes cancelled matches and trainings',()=>{
 assert.ok(canAssign(training,source,now));
 for(const event of [{...training,team_id:'b'},{...training,status:'Cancelado'},{...training,starts_at:iso(-1)},{...training,event_type:'match'}])assert.equal(canAssign(event,source,now),false);
 assert.equal(canAssign(training,{...source,ends_at:iso(6)},now),false);
 assert.equal(canAssign(training,{...source,status:'Cancelado'},now),false);
});
test('assigned text preserves earlier work, is deduplicated and bounded to 3 per source/session',()=>{
 const makeId=ids();
 const previous={id:'old',source_event_id:'other',source_team_id:'a',source_label:'Otro rival',text:'Saque',worked:true};
 const start=withGoals(training,[previous]);
 const result=addObjectives(start,source,['  Bloqueo  ','Bloqueo','Recepción'],now,makeId);
 assert.equal(result.length,3);assert.deepEqual(result[0],previous);
 assert.equal(result[1].source_event_id,source.id);assert.equal(result[1].source_label,'Rival');
 assert.deepEqual(addObjectives(withGoals(training,result),source,['bloqueo'],now,makeId),result);
 assert.throws(()=>addObjectives(withGoals(training,result),source,['Otra','Una más'],now,makeId),/tres objetivos/);
 assert.throws(()=>addObjectives(training,source,['x'.repeat(301)],now,makeId),/300 caracteres/);
 assert.equal(training.payload.plan,'Recepción en parejas');
});
test('reviewing the session only changes the selected objective after its actual end',()=>{
 const initial=addObjectives(training,source,['Recepción','Defensa'],now,ids());
 const planned=withGoals(training,initial);
 assert.throws(()=>changeObjective(planned,'1','worked',now),/finalizar/);
 const marked=changeObjective(planned,'1','worked',now+8*3600000);
 assert.equal(marked[0].worked,true);assert.equal(marked[1].worked,false);
 const progress=objectiveProgress([withGoals(training,marked),{...withGoals(training,marked),team_id:'b'}],source.id);
 assert.deepEqual([progress.worked,progress.total],[1,2]);
 assert.equal(changeObjective(withGoals(training,marked),'1','pending',now+8*3600000)[0].worked,false);
 assert.equal(changeObjective(planned,'1','remove',now).length,1);
});
function mockDb(events,{conflict=false,denied=false}={}){
 const data=events.map(row=>structuredClone(row)),calls=[];
 return {data,calls,from(table){
  assert.equal(table,'events');
  const log={filters:[],patch:null};calls.push(log);let list=data.slice(),single=false,max=Infinity;
  function where(k,v,fn){log.filters.push([k,v]);list=list.filter(row=>fn(row[k]));return q}
  const q={select(){return q},eq(k,v){return where(k,v,x=>x===v)},gte(k,v){return where(k,v,x=>x>=v)},order(){return q},limit(n){max=n;return q},
   contains(k,v){return where(k,v,x=>Object.entries(v).every(([key,expected])=>(x[key]||[]).some(row=>expected.every(part=>Object.entries(part).every(([field,value])=>row[field]===value)))))},
   update(patch){log.patch=patch;return q},maybeSingle(){single=true;return q},
   then(resolve,reject){
    if(log.patch&&denied)return Promise.resolve({error:{message:'Permiso denegado'}}).then(resolve,reject);
    if(log.patch&&conflict){conflict=false;Object.assign(data[0],{updated_at:iso(-1),payload:{...data[0].payload,description:'Cambio concurrente'}});list=[];}
    else if(log.patch)list.forEach(row=>Object.assign(row,structuredClone(log.patch),{updated_at:iso(0)}));
    list=list.slice(0,max);
    return Promise.resolve({data:structuredClone(single?list[0]||null:list),error:null}).then(resolve,reject);
   }
  };return q;
 }};
}
test('compare and swap retries and preserves unrelated changes to event payload',async()=>{
 const db=mockDb([training],{conflict:true});
 const result=await saveObjectives(db,'a','session',event=>addObjectives(event,source,['Defensa'],now,ids()));
 assert.equal(result.payload.description,'Cambio concurrente');
 assert.equal(result.payload.plan,training.payload.plan);assert.equal(result.payload.recurrence_id,'weekly');
 assert.equal(trainingObjectives(result).length,1);
 assert.equal(db.calls.filter(c=>c.patch).length,2);
 assert.ok(db.calls.filter(c=>c.patch).every(c=>['id','team_id','event_type','updated_at'].every(key=>c.filters.some(([k])=>k===key))));
 await assert.rejects(saveObjectives(mockDb([training],{denied:true}),'a','session',event=>addObjectives(event,source,['Defensa'],now,ids())),error=>error.message==='Permiso denegado');
 await assert.rejects(saveObjectives(db,'b','session',event=>addObjectives(event,source,['Defensa'],now,ids())),/encontrar/);
});
test('report queries are scoped to assigned sessions from its own team, with next eligible sessions',async()=>{
 const goals=addObjectives(training,source,['Bloqueo'],now,ids());
 const db=mockDb([withGoals(training,goals),{...training,id:'other',team_id:'b'},{...training,id:'cancel',status:'cancelled'},{...training,id:'old',starts_at:iso(-1)}]);
 assert.deepEqual((await linkedSessions(db,source)).map(event=>event.id),['session']);
 assert.deepEqual((await candidateSessions(db,source,now)).map(event=>event.id),['session']);
 assert.ok(db.calls.every(c=>c.filters.some(([k,v])=>k==='team_id'&&v==='a')));
});
test('session shows working objectives to players without any editing controls, coach checkbox is available only after finish',()=>{
 const React={useState(value){return [value,()=>{}]},useRef(value){return {current:value}},useEffect(){}};
 const jsx={jsxs:(type,props)=>({type,props})};
 const {SessionObjectives,ReportObjectives}=createTrainingObjectivesUI(React,jsx,{});
 const event=withGoals(training,addObjectives(training,source,['Cobertura'],now,ids()));
 const nodes=node=>node&&typeof node==='object'?[node,...[node.props?.children].flat(Infinity).flatMap(nodes)]:[];
 assert.ok(JSON.stringify(SessionObjectives({event,staff:false,finished:true})).includes('Cobertura'));
 assert.ok(!nodes(SessionObjectives({event,staff:false,finished:true})).some(n=>['button','input'].includes(n.type)));
 assert.ok(!nodes(SessionObjectives({event,staff:true,finished:false})).some(n=>n.type==='input'));
 const checkbox=nodes(SessionObjectives({event,staff:true,finished:true})).find(n=>n.type==='input'&&n.props.type==='checkbox');
 assert.ok(checkbox);assert.ok(!('children' in checkbox.props),'void inputs cannot have children in React');
 assert.equal(ReportObjectives({event:source,record:{event_id:source.id,team_id:'b'},staff:true}),null);
 assert.equal(ReportObjectives({event:source,record:{event_id:source.id,team_id:'a'},staff:false}),null);
});
