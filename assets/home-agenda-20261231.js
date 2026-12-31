const madridDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'});
const madridTime = new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit'});
const madridWeekday = new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',weekday:'long',day:'numeric',month:'short'});
const day = time => Date.parse(madridDate.format(time));
export function eventTiming(event,now=Date.now()){
 const start=Date.parse(event?.starts_at);
 if(!Number.isFinite(start)) return null;
 const days=Math.round((day(start)-day(now))/86400000);
 return {weekday:madridWeekday.format(start),time:madridTime.format(start),
  label:start<=now?'En curso':days===0?'Hoy':days===1?'Mañana':`En ${days} días`};
}
export function eventCards(training,match,sessionCard,matchCard){
 if(!training&&!match)return [sessionCard||matchCard];
 if(!training)return [matchCard];
 if(!match)return [sessionCard];
 return Date.parse(match.starts_at)<Date.parse(training.starts_at)?[matchCard,sessionCard]:[sessionCard,matchCard];
}
export function recentMatch(events,teamId,endTime,now=Date.now()){
 return events.find(event=>event.team_id===teamId&&!/cancel|anulad|eliminad/i.test(event.status)
  &&!event.payload?.statistics_excluded&&endTime(event)<=now&&day(now)-day(endTime(event))<=86400000);
}
export function createAfterMatch(React,jsx,db,Link,resources,eventLink,Icon){
 return function AfterMatch({event,staff}){
  const [access,set]=React.useState(null);
  React.useEffect(()=>{
   let active=true;
   resources(db,event,staff).then(value=>{if(active)set(value)}).catch(()=>{if(active)set(null)});
   return ()=>{active=false};
  },[event,staff]);
  if(!access?.report)return null;
  return jsx(Link,{className:'home-after-match',to:eventLink('statistics',event.id,event.team_id,access.canImport?'import':''),
   children:[jsx(Icon,{size:17},'icon'),jsx('span',{children:event.payload?.opponent||event.title||'Último partido'},'name'),
   jsx('strong',{children:access.canImport?'Importar informe':'Ver informe'},'action')]});
 };
}
export function weekSummary(events,now=Date.now()){
 const today=day(now);
 const monday=today-((new Date(today).getUTCDay()+6)%7)*86400000;
 const sessions=events.filter(e=>Number.isFinite(Date.parse(e.starts_at))&&day(Date.parse(e.starts_at))>=monday);
 return {count:sessions.length,minutes:sessions.reduce((sum,e)=>sum+e.minutes,0)};
}
