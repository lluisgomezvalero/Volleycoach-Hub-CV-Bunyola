import {madridDateTime} from "./manual-player-rpe-20261022.js?v=runtime-20261223-match-training-objectives";
import {activeEvent} from "./team-workflows-20261222.js?v=runtime-20261223-match-training-objectives";
const DAY=86400000;
export const trainingDay=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
export const shiftTrainingDay=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+n*DAY).toISOString().slice(0,10);
export function trainingMonday(day){return shiftTrainingDay(day,-((new Date(day+'T12:00:00Z').getUTCDay()+6)%7));}
const fmt=(day,options)=>new Intl.DateTimeFormat('es-ES',{timeZone:'UTC',...options}).format(new Date(day+'T12:00:00Z'));
export const trainingMonthLabel=month=>fmt(month+'-01',{month:'long',year:'numeric'});
export function agendaWeeks(events,start,featuredId){return [0,7].map(offset=>{const from=shiftTrainingDay(start,offset),to=shiftTrainingDay(from,6);return {from,to,label:fmt(from,{day:'numeric',month:'short'})+' – '+fmt(to,{day:'numeric',month:'short'})+(from.slice(0,4)!==to.slice(0,4)?' '+to.slice(0,4):''),events:events.filter(e=>e.id!==featuredId&&trainingDay(e.starts_at)>=from&&trainingDay(e.starts_at)<=to)};});}
export function createTrainingAgenda(React,{jsx:h,jsxs:hs}){if(typeof document!=='undefined'&&!document.getElementById('training-agenda-style')){const link=document.createElement('link');link.id='training-agenda-style';link.rel='stylesheet';link.href=new URL('./training-agenda-20261210.css?v=2',import.meta.url).href;document.head.appendChild(link);}return function TrainingAgenda({upcoming,history,mode,featuredId,renderEvent,page}){
 const today=trainingDay(Date.now()),current=trainingMonday(today),[localStart,move]=React.useState(current),[localMonth,choose]=React.useState(today.slice(0,7));
 const {start=localStart,setStart=move,month=localMonth,setMonth=choose,months:available=[]}=page||{};
 const weeks=agendaWeeks(upcoming,start,featuredId),end=shiftTrainingDay(start,14),later=page?page.later:upcoming.find(e=>e.id!==featuredId&&trainingDay(e.starts_at)>=end),months=[...new Set([today.slice(0,7),month,...(available||[]),...history.map(e=>trainingDay(e.starts_at).slice(0,7))])].sort().reverse(),completed=history.filter(e=>trainingDay(e.starts_at).slice(0,7)===month);
 return hs('section',{className:'pro-training-list-section training-agenda',children:[mode==='history'?hs('div',{className:'pro-training-list-head',children:[h('h2',{children:'Completados'}),hs('label',{className:'training-month',children:[h('span',{className:'training-month-icon','aria-hidden':true,children:'▦'}),h('select',{'aria-label':'Mes de los entrenamientos completados',value:month,onChange:e=>setMonth(e.target.value),children:months.map(m=>h('option',{value:m,children:trainingMonthLabel(m)},m))}),h('span',{className:'training-month-chevron','aria-hidden':true,children:'⌄'})]})]}):null,mode==='history'?hs(React.Fragment,{children:[h('div',{className:'pro-training-list',children:completed.map(renderEvent)}),!completed.length?h('p',{className:'training-agenda-empty',children:'No hay entrenamientos completados en este mes.'}):null]}):hs(React.Fragment,{children:[start!==current?hs('div',{className:'training-agenda-navigation',children:[h('button',{type:'button',onClick:()=>setStart(previous=>previous>shiftTrainingDay(current,14)?shiftTrainingDay(previous,-14):current),children:'← Anteriores'}),h('button',{type:'button',onClick:()=>setStart(current),children:'Semana actual'})]}):null,weeks.filter(week=>week.events.length).map(week=>hs('section',{className:'training-agenda-week',children:[hs('h3',{children:[h('span',{children:start===current?(week.from===current?'Esta semana':'Próxima semana'):'Semana'}),h('small',{children:week.label})]}),h('div',{className:'pro-training-list',children:week.events.map(renderEvent)})]},week.from)),later?h('button',{type:'button',className:'training-agenda-more',onClick:()=>setStart(trainingMonday(trainingDay(later.starts_at))),children:'Semanas posteriores →'}):null]})]});};}

const eventFields='id,club_id,team_id,season_id,event_type,title,starts_at,ends_at,location,status,payload,created_by';
const attendanceFields='event_id,player_id,player_response,official_status,effective_minutes,validated_at';
const midnight=day=>madridDateTime(day+'T00:00');
const nextMonth=month=>shiftTrainingDay(month+'-01',32).slice(0,7)+'-01';
async function rows(query){
 const result=await query;
 if(result.error)throw result.error;
 return result.data||[];
}
async function pages(query,size=500){
 const all=[];
 for(let from=0;;from+=size){
  const chunk=await rows(query().range(from,from+size-1));
  all.push(...chunk);
  if(chunk.length<size)return all;
 }
}
export async function trainingAttendance(db,ids,official=false){
 const queries=[];
 for(let i=0;i<ids.length;i+=30){
  const batch=ids.slice(i,i+30);
  queries.push(pages(()=>{
   const query=db.from('attendance').select(official?'event_id,player_id,official_status,validated_at':attendanceFields)
    .in('event_id',batch).order('event_id').order('player_id');
   return official?query.not('official_status','is',null):query;
  },1000));
 }
 return {data:(await Promise.all(queries)).flat()};
}
export async function loadTrainingPage(db,{teamId,mode,start,month,months,targetId,endTime,now=Date.now()}){
 const base=(fields=eventFields)=>db.from('events').select(fields).eq('team_id',teamId).eq('event_type','training');
 const history=()=>pages(()=>base('id,starts_at,status').lte('starts_at',new Date(now).toISOString())
  .order('starts_at',{ascending:false}).order('id')).then(list=>list.filter(activeEvent));
 const target=targetId?base().eq('id',targetId).limit(1):null;
 if(mode==='attendance'){
  const [events,directRows]=await Promise.all([history(),target?rows(target):[]]);
  const direct=directRows[0];
  const attendance=direct?(await trainingAttendance(db,[direct.id])).data:[];
  return {events,attendance,direct};
 }
 let events,available=months||undefined,featured=null,later=null;
 if(mode==='history'){
  const [results,dates]=await Promise.all([
   rows(base().gte('starts_at',midnight(month+'-01')).lt('starts_at',midnight(nextMonth(month))).order('starts_at',{ascending:false})),
   months?null:history()
  ]);
  if(dates)available=[...new Set(dates.map(e=>trainingDay(e.starts_at).slice(0,7)))];
  events=results.filter(e=>activeEvent(e)&&endTime(e)<=now);
 }else{
  const today=trainingDay(now),current=trainingMonday(today),from=midnight(start),end=midnight(shiftTrainingDay(start,14));
  // Look ahead just far enough to skip the pinned session or a gap in the schedule.
  async function next(fromDate,until,limit){
   const found=[];
   for(let offset=0;found.length<limit;offset+=limit){
    let query=base().gte('starts_at',fromDate);
    if(until)query=query.lt('starts_at',until);
    const batch=await rows(query.order('starts_at').order('id').range(offset,offset+limit-1));
    found.push(...batch.filter(e=>activeEvent(e)&&endTime(e)>now));
    if(batch.length<limit)break;
   }
   return found.slice(0,limit);
  }
  const [range,after,earlier]=await Promise.all([
   rows(base().gte('starts_at',from).lt('starts_at',end).order('starts_at').order('id')),
   next(end,null,2),
   start!==current||today===current?next(midnight(shiftTrainingDay(today,-1)),from,2):[]
  ]);
  const visible=range.filter(e=>activeEvent(e)&&endTime(e)>now);
  featured=earlier[0]||visible[0]||after[0]||null;
  later=after.find(e=>e.id!==featured?.id)||null;
  events=featured?[featured,...visible.filter(e=>e.id!==featured.id)]:visible;
 }
 const [direct]=target?await rows(target):[];
 if(direct&&!events.some(e=>e.id===direct.id))events.push(direct);
 const {data:attendance}=await trainingAttendance(db,events.map(e=>e.id));
 return {events,attendance,months:available,featured,later,direct};
}
