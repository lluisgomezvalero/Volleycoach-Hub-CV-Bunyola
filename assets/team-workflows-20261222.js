import {coachRpeRecorded} from "./session-coach-review-20261223.js?v=runtime-20261225-responsive-ux";
const shortDate=new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'short'});
const when=event=>shortDate.format(new Date(event.starts_at));
export const activeEvent=event=>!/cancel|anulad|eliminad/i.test(event?.status||'');
export const matchTypes=['match','friendly','tournament'];
export function eventLink(path,eventId,teamId,action=''){
 const query=new URLSearchParams({event:eventId,team:teamId});
 if(action)query.set(path==='training'?'mode':action,path==='training'?action:'1');
 return '/'+path+'?'+query.toString();
}
export function eventRoute(search,teams=[],playerTeam){
 const query=new URLSearchParams(search),team=query.get('team'),eventId=query.get('event');
 const selected=teams?.find(t=>t.id===team);
 const allowed=!team||!!selected||team===playerTeam;
 return {team:selected||teams?.[0]||null,allowed,eventId:allowed?eventId:null,
  reads:allowed&&query.get('reads')==='1',importReport:allowed&&query.get('import')==='1'};
}
export function rollCallTasks(players,attendance,rpes){
 const official=new Map(attendance.map(row=>[row.player_id,row.official_status]));
 const replied=new Set(rpes.filter(validRpe).map(row=>row.player_id));
 const missing=[],pending=[];
 for(const player of players){
  if(player.active===false)continue;
  const status=official.get(player.id);
  if(['present','late'].includes(status)){
   if(!replied.has(player.id))pending.push(player);
  }else if(!['justified','unjustified'].includes(status))missing.push(player);
 }
 return {missing,pending};
}
export function validRpe(row){
 return ['player','coach_for_player'].includes(row.source)&&row.score!=null&&row.score!==''&&Number.isFinite(Number(row.score));
}
export function lastTrainingTasks(events,players,attendance,rpes,endTime,now=Date.now(),coachId=null){
 const event=events.filter(e=>(!e.event_type||e.event_type==='training')&&activeEvent(e)&&endTime(e)<=now)
  .sort((a,b)=>Date.parse(b.starts_at)-Date.parse(a.starts_at))[0];
 if(!event)return null;
 const matches=row=>row.event_id===event.id;
 const {missing,pending}=rollCallTasks(players,attendance.filter(matches),rpes.filter(matches));
 return {event,missing:missing.length,pending:pending.length,...(coachId?{coachMissing:!coachRpeRecorded(rpes,event.id,coachId)}:{})};
}
// Only surface missing player responses in the normal response window.
 // Late submissions/individual exceptions stay available within the session itself.
export function openPlayerRpeCount(training,closesAt,now=Date.now()){
 if(!training?.event||!(training.pending>0))return 0;
 const deadline=closesAt(training.event);
 return Number.isFinite(deadline)&&now<=deadline?training.pending:0;
}
export function hasDraftChanges(draft,publication){
 if(!draft||draft.status!=='draft')return false;
 if(!publication)return true;
 return draft.event_id===publication.event_id&&Date.parse(draft.updated_at||draft.created_at)>Date.parse(publication.created_at||publication.published_at)
  &&JSON.stringify(draft.payload?.plan)!==JSON.stringify(publication.payload?.plan);
}
export async function upcomingHomeEvents(db,teamId,now){
 const query=types=>db.from('events').select('id,team_id,event_type,title,starts_at,ends_at,location,status,payload')
  .eq('team_id',teamId).in('event_type',types).gte('starts_at',now).order('starts_at',{ascending:true}).limit(12);
 const recent=db.from('events').select('id,team_id,event_type,title,starts_at,ends_at,location,status,payload')
  .eq('team_id',teamId).in('event_type',['training',...matchTypes]).lt('starts_at',now)
  .gte('starts_at',new Date(Date.parse(now)-86400000).toISOString()).order('starts_at',{ascending:false}).limit(12);
 const [training,match,started]=await Promise.all([query(['training']),query(matchTypes),recent]);
 const live=(started.data||[]).filter(event=>{
  const end=Date.parse(event.ends_at);
  const duration=Number(event.payload?.duration);
  return activeEvent(event)&&(Number.isFinite(end)?end:Date.parse(event.starts_at)+(duration>0?duration:90)*60000)>Date.parse(now);
 });
 return {error:training.error||match.error,data:[training,match].map((r,index)=>live.find(event=>index?matchTypes.includes(event.event_type):event.event_type==='training')||r.data?.find(activeEvent)).filter(Boolean)};
}
export async function planTask(db,teamId,match,published,staff,playerId){
 if(!match?.id||match.team_id!==teamId||!activeEvent(match))return false;
 if(staff){
  const draft=await db.from('game_plans').select('id,event_id,status,created_at,updated_at,payload')
   .eq('team_id',teamId).eq('event_id',match.id).eq('status','draft').order('updated_at',{ascending:false}).limit(1);
  return !draft.error&&hasDraftChanges(draft.data?.[0],published);
 }
 if(!playerId||published?.event_id!==match.id||!published.id)return false;
 const read=await db.from('game_plan_reads').select('player_id').eq('game_plan_id',published.id).eq('player_id',playerId).limit(1);
 return !read.error&&read.data?.length===0;
}
export async function calendarResources(db,event,staff){
 const {id,team_id:teamId}=event;
 if(!id||!teamId||!activeEvent(event))return {};
 const plan=db.from('game_plans').select('id').eq('event_id',id).eq('team_id',teamId).eq('status','published').limit(1);
 const excluded=event.payload?.statistics_excluded===true;
 const report=excluded?null:(staff?db.from('match_statistics').select('id,status'):db.rpc('get_published_match_statistics').select('id,status'))
  .eq('event_id',id).eq('team_id',teamId).not('payload->report','is',null).limit(1);
 const [plans,reports]=await Promise.all([plan,report]);
 const published=!!plans.data?.length,record=reports?.data?.[0];
 return {plan:staff||published,planReads:staff&&published,
  report:!excluded&&(staff||record?.status==='published'),reportReads:staff&&record?.status==='published',
  canImport:staff&&!excluded&&!record&&!reports?.error};
}
export function createTeamWorkflows(React,{jsx:h,jsxs:hs},db,Link,HomeRpe,icons,closesAt){
 function row(label,detail,icon,action){
  const button=typeof action==='function';
  return hs(button?'button':Link,{className:'cvb-task',...(button?{type:'button',onClick:action}:{to:action}),children:[
   h('span',{className:'cvb-task-symbol',children:h(icon,{size:17,'aria-hidden':true})}),
   hs('span',{className:'cvb-task-copy',children:[h('strong',{children:label}),detail?h('small',{children:detail}):null]}),
   h(icons.arrow,{size:16,'aria-hidden':true})
  ]});
 }
 function HomeTasks({teamId,staff,playerId,training,match,published,wellness,onWellness}){
  const [showPlan,setShowPlan]=React.useState(false),[now,setNow]=React.useState(()=>Date.now());
  const deadline=staff&&training?.event&&training.pending>0?closesAt(training.event):NaN;
  React.useEffect(()=>{
   if(!Number.isFinite(deadline))return;
   const update=()=>setNow(Date.now());
   update();
   if(deadline<Date.now())return;
   const timer=window.setTimeout(update,Math.max(1,deadline-Date.now()+1));
   window.addEventListener('focus',update);
   document.addEventListener('visibilitychange',update);
   return()=>{window.clearTimeout(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);};
  },[deadline]);
  React.useEffect(()=>{
   let active=true;
   setShowPlan(false);
   if(teamId&&match?.team_id===teamId){
    planTask(db,teamId,match,published,staff,playerId).then(show=>{if(active)setShowPlan(show);}).catch(()=>{});
   }
   return()=>{active=false;};
  },[teamId,staff,playerId,match,published]);
  if(!teamId||(!staff&&!playerId))return null;
  const session=training?.event;
  const openPending=staff?openPlayerRpeCount(training,closesAt,now):0;
  if(staff&&!training?.missing&&!training?.coachMissing&&!openPending&&!(showPlan&&match?.id))return null;
  const rpeRow=event=>row('Registrar RPE',when(event),icons.rpe,eventLink('training',event.id,teamId,'rpe'));
  return hs('section',{className:'cvb-tasks','aria-label':staff?'Por cerrar':'Hoy',children:[
   h('h2',{children:staff?'Por cerrar':'Hoy'}),
   staff&&training?.missing>0?row('Validar asistencia',when(session)+' · '+training.missing+' sin validar',icons.attendance,eventLink('training',session.id,teamId,'attendance')):null,
   staff&&training?.coachMissing?row('Registrar RPE del entrenador',when(session),icons.rpe,eventLink('training',session.id,teamId,'coach-rpe')):null,
   staff&&openPending>0?row('RPE de jugadoras',when(session)+' · '+openPending+(openPending===1?' pendiente':' pendientes'),icons.rpe,eventLink('training',session.id,teamId,'rpe')):null,
   !staff&&wellness?row('Registrar bienestar','',icons.heart,onWellness):null,
   !staff?h(HomeRpe,{playerId,teamId,renderTask:rpeRow}):null,
   showPlan&&match?.id?row(staff?'Revisar borrador del plan':'Leer el plan del partido',when(match)+(match.payload?.opponent?' · '+match.payload.opponent:''),icons.plan,eventLink('game-plan',match.id,teamId)):null
  ]});
 }
 function CalendarMatchActions({event,staff}){
  const [access,setAccess]=React.useState(null);
  React.useEffect(()=>{
   let active=true;
   setAccess(null);
   calendarResources(db,event,staff).then(value=>{if(active)setAccess(value);}).catch(()=>{if(active)setAccess({});});
   return()=>{active=false;};
  },[staff,event.id,event.team_id,event.payload?.statistics_excluded]);
  if(!access?.plan&&!access?.report)return null;
  function link(path,label,icon,reads,action){
   const url=mode=>eventLink(path,event.id,event.team_id,mode);
   return hs('div',{className:'cvb-match-line',children:[
    row(label,'',icon,url(action)),
    reads?h(Link,{className:'cvb-read-link','aria-label':path==='game-plan'?'Lecturas del plan de juego':'Lecturas del informe',to:url('reads'),children:'Lecturas'}):null
   ]});
  }
  return hs('nav',{className:'cvb-match-actions','aria-label':'Documentos del partido',children:[
   access.plan?link('game-plan','Plan de juego',icons.plan,access.planReads):null,
   access.report?link('statistics',access.canImport?'Importar informe':'Informe del partido',icons.rpe,access.reportReads,access.canImport?'import':''):null
  ]});
 }
 return {HomeTasks,CalendarMatchActions};
}
