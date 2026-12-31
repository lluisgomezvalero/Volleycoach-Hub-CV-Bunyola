const required=['attack.int','attack.points','attack.errors','serve.int','serve.aces','serve.errors','block.points','reception.positive','reception.exclamative','reception.errors'];
function totals(item){
 const raw=item.record?.payload?.report?.totals;
 if(!raw||item.record.status!=='published'||/cancel|anulad|eliminad|deleted/i.test(item.event.status)||item.event.payload?.statistics_excluded)return null;
 const result={};
 for(const path of required){
  const [group,key]=path.split('.'),value=raw[group]?.[key];
  if(!Number.isInteger(value)||value<0)return null;
  result[path]=value;
 }
 if(raw.attack.points+raw.attack.errors>raw.attack.int||raw.serve.aces+raw.serve.errors>raw.serve.int)return null;
 return result;
}
const rate=(a,b)=>b?100*a/b:null;
export function rollingStats(items){
 const seen=new Set(),games=[];
 for(const item of items){
  const raw=totals(item);
  if(!raw||!item.event.id||seen.has(item.event.id)||!Number.isFinite(Date.parse(item.event.starts_at)))continue;
  seen.add(item.event.id);games.push({...item,raw});
 }
 games.sort((a,b)=>Date.parse(a.event.starts_at)-Date.parse(b.event.starts_at));
 const windows=[];
 for(let end=Math.min(5,games.length);end&&end<=games.length;end++){
  const group=games.slice(Math.max(0,end-5),end);
  const sum=key=>group.reduce((n,g)=>n+g.raw[key],0);
  const attacks=sum('attack.int'),kills=sum('attack.points'),attackErrors=sum('attack.errors');
  const serves=sum('serve.int'),aces=sum('serve.aces'),serveErrors=sum('serve.errors');
  const positive=sum('reception.positive'),recErrors=sum('reception.errors'),receptions=positive+recErrors+sum('reception.exclamative');
  const blocks=sum('block.points'),points=kills+aces+blocks,errors=attackErrors+serveErrors+recErrors;
  windows.push({group,points,errors,net:points-errors,kills,blocks,aces,attackErrors,serveErrors,recErrors,
   attack:rate(kills-attackErrors,attacks),serve:rate(aces-serveErrors,serves),reception:rate(positive,receptions),
   attackPoint:rate(kills,attacks),aceRate:rate(aces,serves),recError:rate(recErrors,receptions),attacks,serves,receptions});
 }
 return windows;
}
const fmt=value=>value==null?'—':value.toLocaleString('es-ES',{maximumFractionDigits:1,minimumFractionDigits:1})+' %';
const date=g=>new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'short'}).format(new Date(g.event.starts_at));
const metrics=[['attack','Eficiencia de ataque','attacks'],['serve','Balance de saque','serves'],['reception','Recepción positiva','receptions'],['attackPoint','Punto de ataque','attacks'],['aceRate','Ace por saque','serves'],['recError','Error de recepción','receptions']];
export function createRolling(React){
 const h=React.createElement;
 const div=(className,...children)=>h('div',{className},...children);
 const button=(label,onClick,props={})=>h('button',{type:'button',onClick,...props},label);
 return function Rolling({items}){
  const [id,select]=React.useState(null),[key,metric]=React.useState('attack');
  const windows=rollingStats(items);
  if(!windows.length)return div('rs-card','Esta vista requiere informes publicados con datos de ataque, saque, bloqueo y recepción.');
  const found=windows.findIndex(w=>w.group.at(-1).event.id===id);
  const index=found<0?windows.length-1:found,w=windows[index];
  const move=i=>select(windows[i].group.at(-1).event.id);
  const values=windows.map(v=>v[key]).filter(Number.isFinite);
  const low=Math.min(0,...values),high=Math.max(0,...values),range=high-low||1;
  const control=(step,label)=>button(step<0?'‹':'›',()=>move(index+step),{'aria-label':label,disabled:!windows[index+step]});
  const summary=(name,value)=>div('rs-metric',h('small',null,name),h('strong',null,value));
  return div('rs-wrap',
   div('rs-card',
    div('rs-nav',control(-1,'Periodo anterior'),div('rs-range',h('strong',null,w.group.length===1?date(w.group[0]):date(w.group[0])+' – '+date(w.group.at(-1))),h('small',null,w.group.length===1?'1 informe publicado':w.group.length+' informes publicados')),control(1,'Periodo siguiente')),
    div('rs-kpis',summary('Puntos propios',w.points),summary('Errores',w.errors),summary('Diferencia',(w.net>0?'+':'')+w.net)),
    h('details',null,h('summary',null,'Desglose y partidos'),
     h('p',null,'Puntos · '+w.kills+' de ataque, '+w.aces+' de saque y '+w.blocks+' de bloqueo.'),
     h('p',null,'Errores · '+w.attackErrors+' de ataque, '+w.serveErrors+' de saque y '+w.recErrors+' de recepción.'),
     ...w.group.map(g=>h('div',{key:g.event.id,className:'rs-game'},date(g),h('b',null,g.event.payload?.opponent||g.event.title),g.payload?.result||'')))),
   div('rs-card',
    h('select',{'aria-label':'Indicador de evolución',value:key,onChange:e=>metric(e.target.value)},...metrics.map(([value,label])=>h('option',{key:value,value},label))),
    div('rs-head',h('strong',{'aria-live':'polite'},fmt(w[key])),h('small',null,w[metrics.find(m=>m[0]===key)[2]]+' acciones')),
    windows.length>1?h('div',{className:'rs-chart',ref:el=>{if(el){const active=el.children[index];if(active)el.scrollLeft=active.offsetLeft-el.clientWidth/2+active.offsetWidth/2}}},
     ...windows.map((point,i)=>{
      const v=point[key],last=point.group.at(-1);
      return button(h(React.Fragment,null,h('span',{className:'rs-track',style:{'--zero':(-low/range*100)+'%'}},v==null?h('small',{className:'rs-empty'},'—'):h('i',{className:v<0?'below':'',style:{bottom:((Math.min(0,v)-low)/range*100)+'%',height:v===0?'2px':Math.abs(v)/range*100+'%'}})),h('small',null,date(last))),()=>move(i),{key:last.event.id,'aria-label':'Hasta '+date(last)+' · '+fmt(v),'aria-pressed':i===index});
     })):null,
    h('p',null,windows.length>1?'Cada barra agrupa cinco partidos hasta la fecha indicada. ':w.group.length<5?'Se usan los informes disponibles hasta reunir cinco. ':'',
     key==='attack'?'(Puntos − errores) / intentos de ataque.':key==='serve'?'(Aces − errores) / saques.':'Porcentaje sobre el total de acciones del periodo.')),
   div('rs-card',...metrics.map(([k,label])=>button(h(React.Fragment,null,label,h('b',null,fmt(w[k]))),()=>metric(k),{key:k,className:'rs-row','aria-pressed':key===k})))
  );
 };
}
