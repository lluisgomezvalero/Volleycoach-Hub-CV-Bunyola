import {activeEvent,eventLink,matchTypes} from './team-workflows-20261222.js?v=runtime-20261223-match-training-objectives';

const field='match_training_objectives',limit=3,maxLength=300;
const dateFormat=new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const dateLabel=event=>dateFormat.format(new Date(event.starts_at));
const clean=value=>String(value??'').trim().replace(/\s+/g,' ');
const comparable=value=>clean(value).toLocaleLowerCase('es-ES');
const scope=event=>event?.event_type==='training'&&event.team_id&&activeEvent(event);
export const objectiveSuggestions=narratives=>[['A mejorar',narratives?.key_issue],['Próximo partido',narratives?.next_objective]]
 .filter(([,value])=>typeof value==='string'&&clean(value)).map(([label,value])=>({label,text:clean(value).slice(0,maxLength)}));
export function trainingObjectives(event){
 const list=event?.payload?.[field];
 return Array.isArray(list)?list.filter(row=>row&&row.id&&row.source_event_id&&row.source_team_id===event.team_id&&typeof row.text==='string'&&clean(row.text)):[];
}
export function objectiveProgress(sessions,matchId){
 const links=sessions.filter(scope).flatMap(event=>trainingObjectives(event)
  .filter(goal=>goal.source_event_id===matchId).map(goal=>({event,goal})));
 links.sort((a,b)=>Date.parse(a.event.starts_at)-Date.parse(b.event.starts_at));
 return {links,total:links.length,worked:links.filter(({goal})=>goal.worked===true).length};
}
export function sessionEnd(event){
 const ends=event?.ends_at?Date.parse(event.ends_at):NaN;
 return Number.isFinite(ends)?ends:Date.parse(event?.starts_at)+Math.max(1,Number(event?.payload?.duration)||90)*60000;
}
export function canAssign(event,source,now=Date.now()){
 return !!(scope(event)&&source?.id&&source.team_id===event.team_id&&matchTypes.includes(source.event_type)
  &&activeEvent(source)&&Date.parse(event.starts_at)>=Math.max(now,sessionEnd(source)));
}
export function addObjectives(event,source,texts,now=Date.now(),makeId=()=>crypto.randomUUID()){
 if(!canAssign(event,source,now))throw Error('Selecciona un entrenamiento futuro del mismo equipo, posterior al partido.');
 const requested=[...new Map(texts.map(clean).filter(Boolean).map(text=>[comparable(text),text])).values()];
 if(!requested.length||requested.length>limit||requested.some(text=>text.length>maxLength))throw Error('Introduce entre 1 y 3 objetivos de hasta 300 caracteres.');
 const list=trainingObjectives(event),existing=list.filter(goal=>goal.source_event_id===source.id);
 const additions=requested.filter(text=>!existing.some(goal=>comparable(goal.text)===comparable(text)));
 if(existing.length+additions.length>limit)throw Error('Máximo tres objetivos de este partido por sesión. Puedes repartirlos en otro entrenamiento.');
 const label=clean(source.label||source.payload?.opponent||source.title||'Partido').slice(0,120);
 return [...list,...additions.map(text=>({id:makeId(),source_event_id:source.id,source_team_id:source.team_id,source_label:label,text,worked:false}))];
}
export function changeObjective(event,id,action,now=Date.now()){
 if(!scope(event))throw Error('La sesión ya no está disponible.');
 const list=trainingObjectives(event);
 if(!list.some(goal=>goal.id===id))throw Error('El objetivo ya no está en esta sesión.');
 if(action==='remove')return list.filter(goal=>goal.id!==id);
 if(!['worked','pending'].includes(action))throw Error('Acción no válida.');
 if(!(sessionEnd(event)<=now))throw Error('Podrás valorar los objetivos al finalizar el entrenamiento.');
 return list.map(goal=>goal.id===id?{...goal,worked:action==='worked',worked_at:action==='worked'?new Date(now).toISOString():null}:goal);
}
// Compare-and-swap prevents a concurrent coach edit from overwriting the plan, location or other goals.
// RLS continues to govern all reads and writes to the existing events table.
export async function saveObjectives(db,teamId,eventId,transform){
 for(let attempt=0;attempt<3;attempt++){
  const read=await db.from('events').select('*').eq('id',eventId).eq('team_id',teamId).eq('event_type','training').maybeSingle();
  if(read.error)throw read.error;
  const event=read.data;
  if(!event||!event.updated_at||!scope(event))throw Error('No se pudo encontrar el entrenamiento seleccionado.');
  const next=transform(event);
  if(JSON.stringify(next)===JSON.stringify(trainingObjectives(event)))return event;
  const result=await db.from('events').update({payload:{...event.payload,[field]:next}})
   .eq('id',eventId).eq('team_id',teamId).eq('event_type','training').eq('updated_at',event.updated_at).select('*').maybeSingle();
  if(result.error)throw result.error;
  if(result.data)return result.data;
 }
 throw Error('Otro cambio se está guardando en esta sesión. Inténtalo de nuevo.');
}
async function queryRows(query){
 const result=await query;if(result.error)throw result.error;return result.data||[];
}
export async function linkedSessions(db,source){
 return queryRows(db.from('events').select('id,team_id,event_type,title,starts_at,ends_at,status,payload')
  .eq('team_id',source.team_id).eq('event_type','training')
  .contains('payload',{[field]:[{source_event_id:source.id,source_team_id:source.team_id}]})
  .order('starts_at'));
}
export async function candidateSessions(db,source,now=Date.now()){
 const from=new Date(Math.max(now,sessionEnd(source))).toISOString();
 const list=await queryRows(db.from('events').select('id,team_id,event_type,title,starts_at,ends_at,status,payload')
  .eq('team_id',source.team_id).eq('event_type','training').gte('starts_at',from)
  .order('starts_at').limit(30));
 return list.filter(event=>canAssign(event,source,now)).slice(0,10);
}

export function createTrainingObjectivesUI(React,jsx,db,icons={}){
 const h=(type,props,...children)=>jsx.jsxs(type,children.length?{...props,children:children.length===1?children[0]:children}:{...props});
 const {useState,useEffect,useRef}=React;
 const Icon=icons.arrow;
 function ReportObjectives({event,record,narratives,staff}){
  const source=event&&record?.event_id===event.id&&record.team_id===event.team_id&&staff&&matchTypes.includes(event.event_type)&&activeEvent(event)?event:null;
  const [linked,setLinked]=useState([]),[loading,setLoading]=useState(true),[editing,setEditing]=useState(false),[candidates,setCandidates]=useState([]),[target,setTarget]=useState(''),[draft,setDraft]=useState(['']),[busy,setBusy]=useState(false),[finding,setFinding]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[retry,setRetry]=useState(0);
  const lock=useRef(false);
  useEffect(()=>{
   if(!source)return;
   let active=true;setLoading(true);setError('');setLinked([]);
   linkedSessions(db,source).then(rows=>{if(active)setLinked(rows);}).catch(error=>{if(active)setError(error.message||'No se pudieron consultar los objetivos.');}).finally(()=>{if(active)setLoading(false);});
   return()=>{active=false;};
  },[source?.id,source?.team_id,retry]);
  useEffect(()=>{
   if(!source||!editing)return;
   let active=true;setFinding(true);setCandidates([]);setTarget('');
   candidateSessions(db,source).then(rows=>{if(active){setCandidates(rows);setTarget(rows[0]?.id||'');}}).catch(error=>{if(active)setError(error.message||'No se pudieron cargar los próximos entrenamientos.');}).finally(()=>{if(active)setFinding(false);});
   return()=>{active=false;};
  },[source?.id,source?.team_id,editing,retry]);
  if(!source)return null;
  const progress=objectiveProgress(linked,source.id),suggestions=objectiveSuggestions(narratives);
  const available=draft.length<limit||draft.some(text=>!clean(text));
  function useSuggestion(text){
   setDraft(rows=>{
    if(rows.some(row=>comparable(row)===comparable(text)))return rows;
    const empty=rows.findIndex(row=>!clean(row));
    return empty>=0?rows.map((row,i)=>i===empty?text:row):rows.length<limit?[...rows,text]:rows;
   });
  }
  async function assign(){
   if(lock.current||!target||!draft.some(clean))return;
   lock.current=true;setBusy(true);setError('');setNotice('');
   try{
    const saved=await saveObjectives(db,source.team_id,target,current=>addObjectives(current,{...source,label:record.payload?.report?.match?.opponent||source.payload?.opponent||source.title},draft));
    setLinked(old=>[...old.filter(row=>row.id!==saved.id),saved]);setDraft(['']);setEditing(false);
    setNotice('Objetivos guardados en '+dateLabel(saved)+'.');
   }catch(error){setError(error.message||'No se pudieron guardar los objetivos.');}
   finally{lock.current=false;setBusy(false);}
  }
  function toggle(){setError('');setNotice('');setEditing(value=>!value);}
  return h('section',{className:'cvb-objectives cvb-report-objectives','aria-label':'Objetivos de entrenamiento'},
   h('div',{className:'cvb-objective-head'},h('div',null,h('h3',null,'Del partido al entreno'),progress.total?h('small',null,`${progress.worked}/${progress.total} trabajados`):null),
    h('button',{type:'button',className:'cvb-objective-action',onClick:toggle,disabled:busy||loading,'aria-expanded':editing},editing?'Cerrar':'+ Objetivos')),
   loading?h('p',{className:'cvb-objective-muted',role:'status'},'Consultando objetivos…'):null,
   progress.total?h('div',{className:'cvb-objective-links'},...progress.links.map(({goal,event})=>h('a',{key:goal.id,className:'cvb-objective-link',href:'#'+eventLink('training',event.id,event.team_id,'objectives')},
    h('span',{className:goal.worked?'cvb-objective-mark worked':'cvb-objective-mark','aria-hidden':true},goal.worked?'✓':'○'),
    h('span',{className:'cvb-objective-copy'},h('strong',null,goal.text),h('small',null,`${dateLabel(event)} · ${goal.worked?'Trabajado':'Pendiente'}`)),Icon?h(Icon,{size:16}):null))):null,
   editing?h('div',{className:'cvb-objective-form'},
    h('label',null,'Entrenamiento',h('select',{value:target,disabled:busy||finding,onChange:e=>setTarget(e.target.value)},
     h('option',{value:''},finding?'Cargando entrenos…':'Selecciona una sesión'),
     ...candidates.map(event=>h('option',{key:event.id,value:event.id},dateLabel(event)+(event.title&&event.title!=='Entrenamiento'?' · '+event.title:''))))),
    !finding&&!candidates.length?h('p',{className:'cvb-objective-muted'},'No hay entrenamientos futuros para este partido. Puedes agendar uno en Entrenos.'):null,
    suggestions.length?h('div',{className:'cvb-objective-suggestions'},...suggestions.map(({label,text})=>h('button',{key:label,type:'button',disabled:busy||!available,onClick:()=>useSuggestion(text)},'Usar «'+label+'»'))):null,
    ...draft.map((text,index)=>h('div',{className:'cvb-objective-input',key:index},
     h('label',null,`Objetivo ${index+1}`,h('textarea',{rows:2,maxLength,value:text,disabled:busy,placeholder:'Qué quieres trabajar',onChange:e=>setDraft(rows=>rows.map((row,i)=>i===index?e.target.value:row))})),
     draft.length>1?h('button',{type:'button',className:'cvb-objective-remove',disabled:busy,'aria-label':'Quitar objetivo '+(index+1),onClick:()=>setDraft(rows=>rows.filter((_,i)=>i!==index))},'×'):null)),
    h('div',{className:'cvb-objective-form-actions'},
     draft.length<limit?h('button',{type:'button',className:'cvb-objective-secondary',disabled:busy,onClick:()=>setDraft(rows=>[...rows,''])},'+ Otro'):null,
     h('button',{type:'button',className:'report-import-button',disabled:busy||!target||!draft.some(clean),onClick:assign},busy?'Guardando…':'Añadir al entreno'))):null,
   error?h('p',{className:'stats-error',role:'alert'},error,' ',!busy?h('button',{type:'button',onClick:()=>setRetry(n=>n+1),className:'cvb-objective-secondary'},'Reintentar'):null):null,
   notice?h('p',{className:'cvb-objective-notice',role:'status'},notice):null);
 }
 function SessionObjectives({event,staff,finished,onSaved}){
  const [busy,setBusy]=useState(''),[error,setError]=useState(''),[confirm,setConfirm]=useState('');
  const [snapshot,setSnapshot]=useState(null),lock=useRef(false);
  useEffect(()=>{setSnapshot(null);setConfirm('');setError('');},[event.id]);
  const goals=trainingObjectives(snapshot?.id===event.id&&Date.parse(snapshot.updated_at)>Date.parse(event.updated_at||0)?snapshot:event);
  if(!goals.length&&!error)return null;
  const completed=finished&&staff&&activeEvent(event),worked=goals.filter(goal=>goal.worked).length;
  async function mutate(id,action){
   if(!staff||lock.current)return;
   lock.current=true;setBusy(id);setError('');setConfirm('');
   try{
    const saved=await saveObjectives(db,event.team_id,event.id,current=>changeObjective(current,id,action));
    setSnapshot(saved);onSaved?.(saved);
   }catch(error){setError(error.message||'No se pudo actualizar el objetivo.');}
   finally{lock.current=false;setBusy('');}
  }
  return h('section',{className:'cvb-session-objectives','aria-label':'Objetivos de partido'},
   h('div',{className:'cvb-objective-head'},h('h3',null,'Objetivos de partido'),staff&&finished?h('small',null,`${worked}/${goals.length} trabajados`):null),
   ...goals.map(goal=>h('div',{className:'cvb-session-objective',key:goal.id},
    completed?h('label',{className:'cvb-objective-check'},h('input',{type:'checkbox',checked:goal.worked===true,disabled:!!busy,onChange:e=>mutate(goal.id,e.target.checked?'worked':'pending')}),h('span',{className:'cvb-objective-copy'},h('strong',null,goal.text),h('small',null,goal.source_label+' · '+(goal.worked?'Trabajado':'Pendiente')))):
     h('div',{className:'cvb-objective-copy'},h('strong',null,goal.text),h('small',null,goal.source_label)),
    staff&&activeEvent(event)?confirm===goal.id?h('div',{className:'cvb-objective-confirm'},h('button',{type:'button',disabled:!!busy,onClick:()=>mutate(goal.id,'remove')},'Quitar objetivo'),h('button',{type:'button',onClick:()=>setConfirm('')},'Cancelar')):
     h('button',{type:'button',className:'cvb-objective-remove',disabled:!!busy,'aria-label':'Quitar '+goal.text,onClick:()=>setConfirm(goal.id)},'×'):null)),
   error?h('p',{className:'pro-session-error',role:'alert'},error):null,
   busy?h('small',{className:'cvb-objective-muted',role:'status'},'Guardando…'):null);
 }
 return {ReportObjectives,SessionObjectives};
}
