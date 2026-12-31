import {trainingMonday,trainingDay,shiftTrainingDay} from './training-agenda-20261210.js?v=runtime-20261225-responsive-ux';
import {individualMinutes} from './individual-minutes-20261015.js?v=runtime-20261225-responsive-ux';
import {normalizeReport,deriveStats} from './match-report-model-insights-20261012.js?v=runtime-20261225-responsive-ux';
import {activeEvent,validRpe,eventLink} from './team-workflows-20261222.js?v=runtime-20261225-responsive-ux';
import {madridDateTime,mergeAdditionalLoads,loadAdditionalPlayerLoads} from './manual-player-rpe-20261022.js?v=runtime-20261225-responsive-ux';

const midnight=day=>madridDateTime(day+'T00:00');
const date=(value,options={day:'numeric',month:'short'})=>!Number.isFinite(new Date(value).getTime())?'—':new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',...options}).format(new Date(value));
const fmt=x=>Number.isFinite(x)?x.toLocaleString('es-ES',{maximumFractionDigits:1}):'—';
const pct=x=>Number.isFinite(x)?fmt(x)+' %':'—';
const minutes=e=>Math.round((Date.parse(e.ends_at)-Date.parse(e.starts_at))/60000)>0?Math.round((Date.parse(e.ends_at)-Date.parse(e.starts_at))/60000):Number(e.payload?.duration)||90;
const fields='id,team_id,event_type,status,title,starts_at,ends_at,payload';
async function rows(query){const r=await query;if(r.error)throw r.error;return r.data||[]}
export function activity(event,attendance,scores){
 const present=attendance.filter(a=>a.event_id===event.id&&['present','late'].includes(a.official_status));
 const replies=new Map();
 for(const r of scores){
  if(r.event_id!==event.id||!validRpe(r)||!r.player_id)continue;
  if(!replies.has(r.player_id)||r.source==='player')replies.set(r.player_id,Number(r.score));
 }
 const values=[],loads=[];
 for(const a of present){
  const score=replies.get(a.player_id),duration=individualMinutes(a,minutes(event));
  if(score==null)continue;
  values.push(score);
  if(duration!=null)loads.push(score*duration);
 }
 const avg=list=>list.length?list.reduce((x,y)=>x+y,0)/list.length:null;
 return {actual:avg(loads),score:avg(values),count:loads.length,present:present.length};
}
export function comparableWeek(list,now=Date.now()){
 const eligible=list.filter(r=>r.event.event_type==='training'&&Date.parse(r.event.starts_at)+r.duration*60000<=now);
 const paired=eligible.filter(r=>Number.isFinite(r.target)&&Number.isFinite(r.actual));
 const sum=key=>paired.length?paired.reduce((total,row)=>total+row[key],0):null;
 return {count:paired.length,total:eligible.length,target:sum('target'),actual:sum('actual')};
}
export function targets(event,plan){
 const duration=minutes(event);
 return {duration,target:plan?.target_rpe==null?null:duration*plan.target_rpe};
}
async function attendanceData(db,events,player){
 const ids=events.map(e=>e.id);
 if(!ids.length)return [[],[]];
 const query=(table,cols)=>{
  const q=db.from(table).select(cols).in('event_id',ids);
  return rows(player?q.eq('player_id',player):q);
 };
 return Promise.all([query('attendance','event_id,player_id,official_status,effective_minutes'),query('rpe_entries','event_id,player_id,score,source')]);
}
export async function weekData(db,team,start){
 const events=(await rows(db.from('events').select(fields).eq('team_id',team).in('event_type',['training','match','friendly','tournament'])
  .gte('starts_at',midnight(start)).lt('starts_at',midnight(shiftTrainingDay(start,7))).order('starts_at'))).filter(activeEvent);
 if(!events.length)return [];
 const [[attendance,scores],plans]=await Promise.all([attendanceData(db,events),rows(db.from('staff_tracking').select('event_id,target_rpe,note,created_at').eq('team_id',team).in('event_id',events.map(e=>e.id)).order('created_at',{ascending:false}))]);
 return events.map(event=>({event,plan:plans.find(p=>p.event_id===event.id),...activity(event,attendance,scores)}));
}
export function personalSummary(events,attendance,scores){
 const validated=attendance.filter(a=>events.some(e=>e.id===a.event_id&&!e._additionalPlayer)&&['present','late','justified','unjustified'].includes(a.official_status));
 const attended=validated.filter(a=>['present','late'].includes(a.official_status)).length;
 const sessions=events.map(e=>({event:e,...activity(e,attendance,scores)})).filter(s=>s.present).sort((a,b)=>Date.parse(b.event.starts_at)-Date.parse(a.event.starts_at));
 const recorded=sessions.filter(s=>s.actual!=null);
 return {sessions,attended,total:validated.length,load:recorded.length?recorded.reduce((sum,s)=>sum+s.actual,0):null,missing:sessions.length-recorded.length};
}
async function profileData(db,player,tab){
 const today=trainingDay(Date.now()),from=shiftTrainingDay(today,-27);
 if(tab===3)return rows(db.from('staff_tracking').select('id,created_at,goal_one,goal_two,done_one,done_two,note').eq('team_id',player.team_id).eq('player_id',player.id).order('created_at',{ascending:false}).limit(50));
 if(tab===2)return rows(db.from('wellness_entries').select('entry_date,fatigue,sleep,pain_score').eq('player_id',player.id).gte('entry_date',from).lte('entry_date',today).order('entry_date',{ascending:false}));
 if(tab===1){
  const [reports,tests]=await Promise.all([rows(db.from('match_statistics').select('event_id,updated_at,payload').eq('team_id',player.team_id).eq('status','published').order('updated_at',{ascending:false}).limit(40)),rows(db.from('performance_tests').select('test_type,value,unit,tested_on').eq('player_id',player.id).order('tested_on',{ascending:false}).limit(5))]);
  const ids=reports.map(r=>r.event_id);
  const games=ids.length?await rows(db.from('events').select('id,title,status,starts_at,payload').eq('team_id',player.team_id).in('id',ids).order('starts_at',{ascending:false})):[];
  const stats=[];
  for(const game of games.filter(activeEvent)){
   const report=normalizeReport(reports.find(r=>r.event_id===game.id)?.payload?.report);
   const p=report?.players?.find(row=>row.player_id===player.id);
   if(p?.stats)stats.push({game,raw:p.stats,...deriveStats(p.stats)});
  }
  return {stats:stats.slice(0,5),tests};
 }
 const events=(await rows(db.from('events').select(fields).eq('team_id',player.team_id).eq('event_type','training').gte('starts_at',midnight(from)).lte('starts_at',new Date().toISOString()))).filter(e=>activeEvent(e)&&Date.parse(e.starts_at)+minutes(e)*60000<=Date.now());
 const [[attendance,scores],extra,participation]=await Promise.all([attendanceData(db,events,player.id),loadAdditionalPlayerLoads(db,[player.id],midnight(from)),rows(db.from('match_participation').select('event_id,category').eq('player_id',player.id))]);
 const games=participation.length?await rows(db.from('events').select('id,status,starts_at').eq('team_id',player.team_id).in('id',participation.map(row=>row.event_id)).gte('starts_at',midnight(from)).lte('starts_at',new Date().toISOString())):[];
 const combined=mergeAdditionalLoads(events,attendance,scores,extra);
 return {...personalSummary(combined.events,combined.attendance,combined.rpes),matches:games.length?games.filter(e=>activeEvent(e)&&participation.some(p=>p.event_id===e.id&&['low','medium','high'].includes(p.category))).length:null};
}

export function staffHub(React,db){
 const {createElement:h,useState:state,useEffect:effect}=React;
 const box=(cls,...children)=>h('div',{className:cls},...children);
 const button=(label,onClick,props={})=>h('button',{type:'button',onClick,...props},label);
 const small=label=>h('small',null,label);
 const metric=(label,value)=>box('sh-value',small(label),h('strong',null,value));
 const line=(left,right)=>box('sh-line',h('span',null,left),h('b',null,right));
 function useRows(load,key){
  const [data,set]=state(null),[retry,refresh]=state(0);
  effect(()=>{let active=true;set(null);load().then(value=>{if(active)set({key,value})}).catch(()=>{if(active)set({key,error:true})});return ()=>{active=false}},[key,retry]);
  return [data?.key===key?data.value:null,data?.key===key&&data.error?button('No se pudo cargar · Reintentar',()=>refresh(n=>n+1)):small('Cargando…')];
 }
 function Editor({team,player,event,initial,onSaved}){
  const [draft,set]=state(()=>player?{goal_one:initial?.goal_one||'',goal_two:initial?.goal_two||'',done_one:!!initial?.done_one,done_two:!!initial?.done_two,note:initial?.note||''}:{target_rpe:initial?.target_rpe??'',note:initial?.note||''});
  const [busy,lock]=state(false),[message,notify]=state('');
  const change=patch=>{set(old=>({...old,...patch}));notify('')};
  async function save(){
   if(busy)return;
   if(player&&!draft.goal_one.trim()&&!draft.goal_two.trim()&&!draft.note.trim()&&!initial){notify('Escribe un objetivo o una observación.');return}
   const row={...draft,team_id:team};
   if(player)row.player_id=player.id;
   else {row.event_id=event.id;row.target_rpe=draft.target_rpe===''?null:Number(draft.target_rpe)}
   lock(true);
   try{
    const result=await db.from('staff_tracking').insert(row).select('*').single();
    if(result.error||!result.data)throw Error();
    onSaved(result.data);notify('Guardado');
   }catch{notify('No se pudo guardar. Revisa la conexión y vuelve a intentarlo.')}finally{lock(false)}
  }
  return h('fieldset',{className:'sh-editor',disabled:busy},
   player?['one','two'].map((suffix,i)=>{
    const goal='goal_'+suffix,done='done_'+suffix;
    return h('div',{key:suffix},h('label',null,'Objetivo '+(i+1),h('input',{maxLength:160,value:draft[goal],onChange:e=>change({[goal]:e.target.value,[done]:false})})),
     draft[goal].trim()?h('label',{className:'sh-check'},h('input',{type:'checkbox',checked:draft[done],onChange:e=>change({[done]:e.target.checked})}),'Conseguido'):null);
   }):h('label',null,'RPE previsto',h('select',{value:draft.target_rpe,onChange:e=>change({target_rpe:e.target.value})},h('option',{value:''},'Sin definir'),...Array.from({length:11},(_,n)=>h('option',{key:n,value:n},n)))),
   h('label',null,player?'Observaciones':'Objetivo de la sesión',h('textarea',{rows:3,maxLength:1000,value:draft.note,onChange:e=>change({note:e.target.value})})),
   button(busy?'Guardando…':player?'Guardar seguimiento':'Guardar planificación',save,{className:'sh-save',disabled:busy}),
   message?h('span',{role:'status'},message):null);
 }
 function Tracking({player,records}){
  const [history,set]=state(records);
  return box('sh-view',small('Solo cuerpo técnico'),h(Editor,{team:player.team_id,player,initial:history[0],onSaved:r=>set(old=>[r,...old])}),
   history.length?h('details',null,h('summary',null,'Historial · '+history.length),history.map(r=>h('section',{key:r.id},small(date(r.created_at,{dateStyle:'short',timeStyle:'short'})),...['one','two'].map(s=>r['goal_'+s]?h('p',{key:s},(r['done_'+s]?'✓ ':'○ ')+r['goal_'+s]):null),r.note?h('p',null,r.note):null))):null);
 }
 function Profile({player}){
  const [tab,select]=state(0),[skill,setSkill]=state(0);
  const [data,pending]=useRows(()=>profileData(db,player,tab),player.id+':'+tab);
  const skills=[['Ataque · puntos / intentos',r=>pct(r.attackPoint)],['Recepción positiva',r=>pct(r.receptionPositive)],['Saque · aces / intentos',r=>pct(r.serveAce)],['Bloqueo · puntos',r=>fmt(r.raw.block?.points)],['Defensa · positivas',r=>fmt(r.raw.defense?.positive)],['Colocación · de punto',r=>fmt(r.raw.setting?.points)]];
  function view(){
   if(!data)return pending;
   if(tab===3)return h(Tracking,{player,records:data});
   if(tab===2)return box('sh-view',small('Últimos 28 días'),data.length?box('sh-health',...['Día','Fatiga','Sueño','Dolor'].map(label=>small(label)),...data.flatMap(r=>[date(midnight(r.entry_date)),...[r.fatigue,r.sleep,r.pain_score].map(fmt)].map(v=>h('span',null,v)))):small('Sin registros de bienestar.'));
   if(tab===1)return box('sh-view',h('select',{'aria-label':'Fundamento',value:skill,onChange:e=>setSkill(Number(e.target.value))},skills.map(([label],i)=>h('option',{key:i,value:i},label))),
    data.stats.length?data.stats.map(r=>h('div',{key:r.game.id},line(date(r.game.starts_at)+' · '+(r.game.payload?.opponent||r.game.title),skills[skill][1](r)))):small('Sin informes publicados para esta jugadora.'),
    data.tests.length?h('strong',null,'Pruebas físicas'):null,data.tests.map((r,i)=>h('div',{key:i},line(date(r.tested_on)+' · '+r.test_type,r.value+' '+(r.unit||'')))));
   return box('sh-view',small('Últimos 28 días'),box('sh-metrics',metric('Asistencia',data.total?data.attended+'/'+data.total:'—'),metric('Partidos jugados',data.matches??'—'),metric('Carga registrada',fmt(data.load)+' UA')),
    data.missing?small('Faltan datos de carga en '+data.missing+' sesiones.'):null,
    data.sessions.length?h('strong',null,'Últimas sesiones'):small('Sin asistencias registradas.'),
    data.sessions.slice(0,5).map(r=>h('div',{key:r.event.id},line(date(r.event.starts_at)+' · '+r.event.title,'RPE '+fmt(r.score)))));
  }
  return box('sh-panel',box('sh-tabs',...['Resumen','Rendimiento','Bienestar','Seguimiento'].map((label,i)=>button(label,()=>select(i),{key:i,'aria-pressed':tab===i}))),view());
 }
 function Week({team,start,setStart}){
  const [revision,refresh]=state(0);
  const [items,pending]=useRows(()=>weekData(db,team,start),team+start+':'+revision);
  const [clock,tick]=state(Date.now);
  effect(()=>{
   const now=Date.now();
   const next=(items||[]).flatMap(({event})=>[Date.parse(event.starts_at),Date.parse(event.starts_at)+minutes(event)*60000]).filter(t=>t>now);
   if(!next.length)return;
   const timer=setTimeout(()=>{tick(Date.now());refresh(n=>n+1)},Math.min(86400000,Math.min(...next)-now+200));
   return ()=>clearTimeout(timer);
  },[items,clock]);
  const [changes,change]=state({});
  const current=trainingMonday(trainingDay(Date.now()));
  const list=(items||[]).map(item=>{
   const plan=changes[item.event.id]||item.plan;
   return {...item,plan,...targets(item.event,plan)};
  });
  const comparison=comparableWeek(list);
  const peak=Math.max(1,...list.flatMap(r=>[r.target,r.actual]));
  const bar=(kind,text,value)=>box('sh-bar '+kind,small(text),box('sh-track',h('div',{style:{width:(value||0)*100/peak+'%'}})),h('b',null,fmt(value)));
  const days=Array.from({length:7},(_,i)=>shiftTrainingDay(start,i));
  return h('section',{className:'sh-panel sh-week'},
   box('sh-navigate',button('‹',()=>setStart(shiftTrainingDay(start,-7)),{'aria-label':'Semana anterior'}),
    box('sh-center',h('strong',null,date(midnight(start))+' – '+date(midnight(days[6]),{day:'numeric',month:'short',year:'numeric'})),start!==current?button('Volver a esta semana',()=>setStart(current)):small('Esta semana')),
    button('›',()=>setStart(shiftTrainingDay(start,7)),{'aria-label':'Semana siguiente'})),
   !items?pending:!list.length?small('Sin sesiones ni partidos esta semana.'):box('sh-view',
    box('sh-strip',...days.map(day=>{
     const entries=list.filter(r=>trainingDay(r.event.starts_at)===day);
     return h('div',{key:day,className:entries.length?'scheduled':'','aria-current':day===trainingDay(Date.now())?'date':undefined},
      small(date(midnight(day),{weekday:'short'})),h('b',null,Number(day.slice(-2))),box('sh-dots',...entries.map(r=>h('i',{key:r.event.id,className:r.event.event_type==='training'?'train':'game'}))));
    })),
    comparison.count?box('sh-view',h('strong',null,'Comparativa semanal'),box('sh-metrics',metric('Prevista',fmt(comparison.target)+' UA'),metric('Registrada',fmt(comparison.actual)+' UA'),metric('Sesiones',comparison.count+'/'+comparison.total)),small('Suma de las medias de cada entreno con previsión y datos reales.')):null,
    h('strong',null,'Carga por sesión · UA'),
    small('Prevista por jugadora y media registrada con minutos individuales.'),
    ...days.map(day=>{
     const entries=list.filter(r=>trainingDay(r.event.starts_at)===day);
     const label=date(midnight(day),{weekday:'short',day:'numeric'});
     if(!entries.length)return null;
     return h('div',{key:day,className:'sh-day'},...entries.map(r=>{
      const e=r.event,training=e.event_type==='training',future=Date.parse(e.starts_at)>Date.now();
      return h('article',{key:e.id},
       box('sh-event',h('b',null,label),h('strong',null,e.title||(training?'Entrenamiento':'Partido')),small(date(e.starts_at,{hour:'2-digit',minute:'2-digit'})+' · '+r.duration+' min')),
       e.payload?.plan?h('p',null,String(e.payload.plan)):null,
       r.plan?.note?h('p',null,r.plan.note):null,
       bar('planned','Prevista',r.target),
       !future&&training?bar('actual','Real',r.actual):null,
       small([r.target!=null?'RPE previsto '+r.plan.target_rpe:'',!future&&training?'RPE medio '+fmt(r.score)+' · '+r.count+'/'+r.present+' con carga':'',!future&&!training?'Participación en partido sin carga estimada':''].filter(Boolean).join(' · ')),
       box('sh-links',future?h('details',null,h('summary',null,r.plan?'Editar plan':'Planificar'),h(Editor,{event:e,team,initial:r.plan,onSaved:plan=>change(old=>({...old,[e.id]:plan}))})):null,
        h('a',{href:'#'+eventLink(training?'training':'game-plan',e.id,team,training?'session':'')},training?'Abrir sesión ›':'Plan de juego ›')));
     }));
    })));
 }
 function Planner({team}){
  const [start,setStart]=state(()=>trainingMonday(trainingDay(Date.now())));
  return h(Week,{key:team+start,team,start,setStart});
 }
 return {Profile,Planner};
}
