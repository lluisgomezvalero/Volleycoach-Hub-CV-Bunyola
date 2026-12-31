import {individualMinutes} from './individual-minutes-20261015.js?v=runtime-20261225-responsive-ux';
import {trainingDay,shiftTrainingDay} from './training-agenda-20261210.js?v=runtime-20261225-responsive-ux';
import {activeEvent,validRpe} from './team-workflows-20261222.js?v=runtime-20261225-responsive-ux';

const WEEK=7*86400000;
const average=values=>values.length?values.reduce((sum,x)=>sum+x,0)/values.length:null;
const valid=r=>validRpe(r)&&Number(r.score)>=0&&Number(r.score)<=10;
const fmt=v=>v==null?'—':v.toLocaleString('es-ES',{maximumFractionDigits:1});
const date=value=>new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'short'}).format(new Date(value));
const signed=n=>n>0?'+'+fmt(n):fmt(n);
export function finished(event,minutes,now){
 const start=Date.parse(event.starts_at),end=Date.parse(event.ends_at);
 return activeEvent(event)&&event.status!=='deleted'&&(!event.event_type||event.event_type==='training')&&start<=now&&
  (end>start?end:start+minutes(event)*60000)<=now;
}
function selected(rows){
 const map=new Map();
 for(const row of rows.filter(valid)){
  const key=row.event_id+':'+row.player_id,old=map.get(key);
  if(!old||row.source==='player'&&old.source!=='player'||row.source===old.source&&Date.parse(row.created_at)>Date.parse(old.created_at))map.set(key,row);
 }
 return map;
}
export function trendModel({events,attendance,rpes,wellness,playerId,minutes,now=Date.now()}){
 const att=new Map(attendance.filter(a=>a.player_id===playerId).map(a=>[a.event_id,a]));
 const ratings=selected(rpes.filter(r=>r.player_id===playerId));
 const seen=new Set(),today=trainingDay(now);
 const weeks=Array.from({length:5},(_,i)=>{
  const last=shiftTrainingDay(today,-7*i),first=shiftTrainingDay(last,-6);
  const samples=wellness.filter(w=>w.player_id===playerId&&w.entry_date>=first&&w.entry_date<=last&&w.fatigue!=null&&w.fatigue!==''&&Number.isFinite(+w.fatigue));
  return {last,first,fatigue:average(samples.map(w=>+w.fatigue)),samples:samples.length,load:0,recorded:0,absent:0,issues:[]};
 });
 let history=false;
 for(const e of events){
  if(e._additionalPlayer&&e._additionalPlayer!==playerId||seen.has(e.id)||!finished(e,minutes,now))continue;
  seen.add(e.id);
  const age=now-Date.parse(e.starts_at),week=weeks[Math.floor(age/WEEK)];
  const row=att.get(e.id),score=ratings.get(e.id+':'+playerId);
  const duration=individualMinutes(row,minutes(e));
  if(!week){if(age>=5*WEEK&&duration>0&&score)history=true;continue}
  if(['justified','unjustified'].includes(row?.official_status)){week.absent++;continue}
  const reason=!['present','late'].includes(row?.official_status)?'Asistencia':!(duration>0)?'Minutos':!score?'RPE':null;
  if(reason){week.issues.push({date:e.starts_at,reason});continue}
  week.recorded++;week.load+=Math.round(duration*Number(score.score));
 }
 const current=weeks[0],baseline=average(weeks.slice(1).map(w=>w.load));
 const missing=weeks.reduce((n,w)=>n+w.issues.length,0);
 const reason=missing?'Datos incompletos':!history?'Sin historial suficiente':!baseline?'Sin referencia':null;
 const percent=reason?null:Math.round((current.load/baseline-1)*100);
 return {weeks,baseline,history,missing,reason,percent};
}
export function sessionsForTrend(events,rpes,attendance,minutes,now=Date.now()){
 const ratings=[...selected(rpes).values()];
 const participating=new Set(attendance.filter(a=>['present','late'].includes(a.official_status)).map(a=>a.event_id+':'+a.player_id));
 return events.filter(e=>!e._additionalPlayer&&finished(e,minutes,now)).sort((a,b)=>Date.parse(b.starts_at)-Date.parse(a.starts_at)).slice(0,8).map(event=>{
  const scores=ratings.filter(r=>r.event_id===event.id&&participating.has(r.event_id+':'+r.player_id)).map(r=>Number(r.score));
  const coach=rpes.find(r=>r.event_id===event.id&&r.source==='coach'&&r.score!=null)?.score;
  return {event,average:average(scores),responses:scores.length,coach:coach==null?null:Number(coach)};
 });
}
export function createTrends(React,db){
 const h=React.createElement;
 const div=(className,...children)=>h('div',{className},...children);
 const small=label=>h('small',null,label);
 const label=w=>w.issues.length?'Incompleta':w.recorded?fmt(w.load):w.absent?'Ausencia':'Sin sesión';
 const track=(value,peak,cls='')=>div('lt-track '+cls,h('i',{style:{width:(100*value/peak)+'%'}}));
 function Compare({rows,open,name}){
  return div('lt-compare',small('Últimos 7 días frente a la media de las 4 semanas anteriores'),
   ...rows.map(({player,trend:t})=>{
    const current=t.weeks[0],peak=Math.max(1,current.load,t.baseline);
    return h('button',{key:player.id,type:'button',onClick:()=>open(player.id)},
     div('lt-flex',h('strong',null,name(player)),h('b',null,t.reason||signed(t.percent)+' %')),
     div('lt-flex',small(current.issues.length?'Parcial':current.recorded?'7 días':label(current)),track(current.load,peak),small(!current.recorded&&current.issues.length?'—':fmt(current.load)+' UA')),
     div('lt-flex',small('Media'),track(t.history&&!t.weeks.slice(1).some(w=>w.issues.length)?t.baseline:0,peak,'reference'),small(t.history&&!t.weeks.slice(1).some(w=>w.issues.length)?fmt(Math.round(t.baseline))+' UA':'—')));
   }));
 }
 function Detail({trend:t}){
  const peak=Math.max(1,...t.weeks.map(w=>w.load)),issues=t.weeks.flatMap(w=>w.issues);
  const latest=t.weeks[0],prior=t.weeks[1];
  const delta=latest.samples>=2&&prior.samples>=2?Math.round((latest.fatigue-prior.fatigue)*10)/10:null;
  return div('lt-detail',div('lt-flex',h('strong',null,'Carga y fatiga'),h('b',null,t.percent==null?t.reason:signed(t.percent)+' % vs. habitual')),
   div('lt-series',small('Hasta'),small('Carga · UA'),small('Fatiga · 1–5'),
    ...[...t.weeks].reverse().flatMap(w=>[
      small(date(w.last+'T12:00Z')),
      div('lt-plot',track(w.load,peak),small(w.recorded?fmt(w.load)+(w.issues.length?' *':''):label(w))),
      div('lt-plot',track(w.fatigue||0,5,'fatigue'),small(w.fatigue==null?'—':fmt(w.fatigue)+' · '+w.samples+' reg.'))
    ])),
   delta!=null&&Math.abs(delta)>=0.5?small('Fatiga media frente a los 7 días anteriores: '+signed(delta)+' puntos.'):null,
   issues.length?h('details',null,h('summary',null,'Datos por completar · '+issues.length),t.weeks.some(w=>w.recorded&&w.issues.length)?small('Las cargas con * son parciales.'):null,...issues.map((v,i)=>h('p',{key:i},date(v.date)+' · '+v.reason))):null);
 }
 function Gap({sessions,team}){
  const [shown,toggle]=React.useState(false),[plans,set]=React.useState(null),[retry,reload]=React.useState(0);
  React.useEffect(()=>{
   if(!shown||!team||!sessions.length)return;
   let live=true;set(null);
   (async()=>{
    try{
     const result=await db.from('staff_tracking').select('event_id,target_rpe,created_at').eq('team_id',team).in('event_id',sessions.map(s=>s.event.id)).order('created_at',{ascending:false});
     if(result.error)throw result.error;
     if(live)set(result.data||[]);
    }catch{if(live)set(false)}
   })();
   return ()=>{live=false};
  },[shown,sessions,team,retry]);
  const list=plans?sessions.map(s=>({...s,planned:plans.find(p=>p.event_id===s.event.id)?.target_rpe})).reverse():[];
  return h('details',{className:'lt-gap',onToggle:e=>toggle(e.currentTarget.open)},h('summary',null,'RPE previsto y percibido'),!shown?null:plans===false?h('button',{type:'button',onClick:()=>reload(n=>n+1)},'Reintentar'):!plans?small('Cargando…'):!list.some(s=>s.planned!=null)?small('Añade el RPE previsto antes de entrenar en Entrenos → Semana.'):
   div('lt-grid',...['Fecha','Previsto','Media','Diferencia'].map(small),...list.flatMap(s=>[small(date(s.event.starts_at)),h('span',null,fmt(s.planned)),h('span',null,fmt(s.average)),h('b',null,s.planned!=null&&s.average!=null?signed(Math.round((s.average-s.planned)*10)/10):'—')])));
 }
 return {Compare,Detail,Gap};
}
