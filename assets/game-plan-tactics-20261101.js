export const DEFENSES={box:'Caja',diamond:'Rombo',open:'Defensa abierta',box_free6:'Caja con 6 libre'};
export const SERVES={float:'Flotante en apoyo',jump_float:'Flotante en salto',topspin:'Potencia en salto',hybrid:'Híbrido',other:'Otro'};
export const ROTATIONS=['R1','R2','R3','R4','R5','R6'];
const zones=[1,2,3,4,5,6,7,8,9];
export function normalizeTactics(plan={}){
 const rotations={};for(const r of ROTATIONS){const zone=Number(plan.serveByRotation?.[r]);rotations[r]=zones.includes(zone)?zone:null;}
 return {
  playerComments:typeof plan.playerComments==='string'?plan.playerComments:'',
  openingServeRotation:ROTATIONS.includes(plan.openingServeRotation)?plan.openingServeRotation:'',
  openingReceiveRotation:ROTATIONS.includes(plan.openingReceiveRotation)?plan.openingReceiveRotation:'',
  opponentDefense:Object.hasOwn(DEFENSES,plan.opponentDefense)?plan.opponentDefense:'',serveByRotation:rotations,
 opponentServers:(Array.isArray(plan.opponentServers)?plan.opponentServers:[]).filter(s=>s&&typeof s==='object').map(s=>({name:String(s.name||''),dorsal:String(s.dorsal||''),type:Object.hasOwn(SERVES,s.type)?s.type:'',zone:zones.includes(Number(s.zone))?Number(s.zone):null,notes:String(s.notes||'')}))};
}
export function createTacticsComponents(React,jsx,Court){
 const h=(tag,props,...children)=>jsx.jsx(tag,children.length?{...props,children:children.length===1?children[0]:children}:(props||{}));
 const field=(label,control)=>h('label',{className:'gp-field'},h('span',null,label),control);
 const option=(value,label)=>h('option',{value,key:value},label);
 // Half-court seen from the receiving side, with the net at the top.
 function miniCourt(zone){
  return h('span',{className:'gp-mini-floor','aria-hidden':'true'},
   ...[4,3,2,7,8,9,5,6,1].map(z=>h('span',{key:z,className:z===zone?'hit':''},z===zone?z:null)));
 }
 function opening(plan,onChange){
  function side(label,key){
   const rotation=plan[key];
   if(!rotation&&!onChange)return null;
   return h('div',{className:'gp-start-side'},
    h('div',{className:'gp-start-caption'},h('strong',null,label),h('b',null,rotation||'—')),
    h('div',{className:'gp-start-floor',role:onChange?'group':'img','aria-label':label+(rotation?' · Colocadora en zona '+rotation.slice(1):' · Sin definir')},
     ...[4,3,2,5,6,1].map(z=>{
      const value='R'+z,selected=value===rotation;
      const props={key:value,className:selected?'is-setter':''};
      if(onChange)Object.assign(props,{type:'button','aria-label':label+' · '+value,'aria-pressed':selected,
       onClick:()=>onChange(p=>{p[key]=p[key]===value?'':value})});
      return h(onChange?'button':'span',props,h('b',null,selected?'C':z));
     })));
  }
  return section('Rotaciones de salida',onChange?'Toca la posición inicial de la colocadora (C).':'C · Colocadora',
   h('div',{className:'gp-start-grid'+(onChange?' editable':'')},side('En saque','openingServeRotation'),side('En recepción','openingReceiveRotation')));
 }
 const section=(title,description,...body)=>h('section',{className:'gp-editor-section gp-tactics-section'},h('div',{className:'gp-section-title'},h('div',null,h('h2',null,title),description?h('p',null,description):null)),...body);
 const foldSection=(title,status,...body)=>h('details',{className:'gp-editor-section gp-tactics-section gp-fold-section',open:true},
  h('summary',{className:'gp-section-title gp-fold-summary'},h('div',null,h('h2',null,title),h('p',null,status))),...body);
 function CommentsEditor({plan,onChange}){
  return section('Comentarios para las jugadoras','Visible para el equipo al publicar el plan.',
   field('Mensaje al equipo',h('textarea',{rows:4,value:plan.playerComments,maxLength:4000,placeholder:'Qué queremos priorizar, recordatorios o indicaciones para este partido…',onChange:event=>onChange(p=>{p.playerComments=event.target.value})})));
 }
 function OpeningRotationEditor({plan,onChange}){return opening(plan,onChange)}
 function DefenseEditor({plan,onChange}){
  return foldSection('Defensa rival',DEFENSES[plan.opponentDefense]||'Sin definir',
   h('div',{className:'gp-defense-options',role:'group','aria-label':'Tipo de defensa'},
    ...Object.entries(DEFENSES).map(([value,label])=>h('button',{
     type:'button',key:value,className:plan.opponentDefense===value?'selected':'',
     'aria-pressed':plan.opponentDefense===value,
     onClick:()=>onChange(p=>{p.opponentDefense=p.opponentDefense===value?'':value})
    },label))));
 }
 function RotationEditor({plan,onChange}){
  const [active,setActive]=React.useState('R1'),zone=plan.serveByRotation[active];
  const targets=Object.fromEntries(zones.map(z=>[`z${z}`,z===zone?'primary':'none']));
  return foldSection('Nuestro saque',`${Object.values(plan.serveByRotation).filter(Boolean).length}/6 rotaciones del rival configuradas`,
   h('div',{className:'gp-rotation-tabs',role:'group','aria-label':'Rotación rival'},
    ...ROTATIONS.map(r=>h('button',{
     type:'button',key:r,className:[r===active?'active':'',plan.serveByRotation[r]?'is-configured':''].filter(Boolean).join(' '),
     'aria-label':`${r} · ${plan.serveByRotation[r]?`Zona ${plan.serveByRotation[r]}`:'Sin definir'}`,
     'aria-pressed':r===active,onClick:()=>setActive(r)
    },h('span',{className:'gp-rotation-label'},r),h('strong',null,plan.serveByRotation[r]?`Z${plan.serveByRotation[r]}`:'—')))),
   h('div',{className:'gp-rotation-board'},
    h('div',{className:'gp-rotation-context','aria-live':'polite'},
     h('span',null,`Rival en ${active}`),h('strong',null,zone?`Sacar a zona ${zone}`:'Elige una zona en la pista')),
    h(Court,{plan:{serveTargets:targets},mode:'ours',interactive:true,
     onZone:z=>onChange(p=>{p.serveByRotation[active]=p.serveByRotation[active]===z?null:z})}),
    h('p',{className:'gp-rotation-help'},zone?'Toca la zona marcada para quitar el objetivo.':'Toca la zona a la que queremos sacar.')),
   h('label',{className:'gp-switch-row gp-visibility-toggle'},
    h('span',null,'Ocultar objetivos a las jugadoras'),
    h('input',{type:'checkbox',checked:plan.hideServeObjectives,onChange:event=>onChange(p=>{p.hideServeObjectives=event.target.checked})})));
 }
 function ServersEditor({plan,onChange}){
  const [openIndex,setOpenIndex]=React.useState(null);
  const update=(index,key,value)=>onChange(p=>{p.opponentServers[index][key]=value});
  return foldSection('Saque rival por jugadora',plan.opponentServers.length?`${plan.opponentServers.length} sacadora${plan.opponentServers.length===1?'':'s'} · pulsa para editar`:'Añade solo las sacadoras que quieras destacar',
   h('div',{className:'gp-server-list'},...plan.opponentServers.map((s,index)=>{
    const name=[s.dorsal?`#${s.dorsal}`:'',s.name.trim()].filter(Boolean).join(' · ')||`Sacadora ${index+1}`;
    return h('details',{className:'gp-server-card is-editable',key:index,open:openIndex===index},
     h('summary',{className:'gp-server-summary',onClick:event=>{event.preventDefault();setOpenIndex(openIndex===index?null:index)}},
      h('span',{className:'gp-server-monogram','aria-hidden':'true'},s.dorsal||s.name.trim().slice(0,1).toUpperCase()||'·'),
      h('span',{className:'gp-server-overview'},h('strong',null,name),
       h('span',{className:'gp-server-tags'},h('span',null,SERVES[s.type]||'Tipo sin definir'),s.zone?h('b',null,`Z${s.zone}`):null),
       s.notes.trim()?h('span',{className:'gp-server-note-preview'},s.notes):null),
      h('span',{className:'gp-server-expand','aria-hidden':'true'},openIndex===index?'Cerrar':'Editar')),
     h('div',{className:'gp-server-edit-body'},
      h('div',{className:'gp-server-fields'},
       field('Nombre',h('input',{value:s.name,placeholder:'Nombre rival',onChange:event=>update(index,'name',event.target.value)})),
       field('Dorsal',h('input',{value:s.dorsal,inputMode:'numeric',placeholder:'Ej. 8',onChange:event=>update(index,'dorsal',event.target.value)})),
       field('Tipo de saque',h('select',{value:s.type,onChange:event=>update(index,'type',event.target.value)},option('','Sin definir'),...Object.entries(SERVES).map(([v,l])=>option(v,l)))),
       h('div',{className:'gp-server-target'},
        h('strong',null,s.zone?'Destino · Z'+s.zone:'Zona de destino'),
        h('div',{className:'gp-target-keys',role:'group','aria-label':'Zona de saque de '+(s.name||s.dorsal||index+1)},
         ...[4,3,2,7,8,9,5,6,1].map(z=>h('button',{key:z,type:'button','aria-pressed':s.zone===z,'aria-label':'Zona '+z,
          onClick:()=>update(index,'zone',s.zone===z?null:z)},z))))),
      field('Indicaciones',h('textarea',{rows:2,value:s.notes,placeholder:'Ej. Corto a Z2 o profundo entre 5 y 6',onChange:event=>update(index,'notes',event.target.value)})),
      h('button',{type:'button',className:'gp-server-remove',
       onClick:()=>{onChange(p=>{p.opponentServers.splice(index,1)});setOpenIndex(current=>current===index?null:current>index?current-1:current)},
       'aria-label':`Eliminar sacadora ${s.name||s.dorsal||index+1}`},'Eliminar')));
   })),
   h('button',{type:'button',className:'gp-action-secondary gp-add-server',onClick:()=>{
    setOpenIndex(plan.opponentServers.length);
    onChange(p=>{p.opponentServers.push({name:'',dorsal:'',type:'',zone:null,notes:''})});
   }},'+ Añadir sacadora'));
 }
 function TacticsView({plan}){const p=normalizeTactics(plan),servers=p.opponentServers.filter(s=>(s.name.trim()||s.dorsal.trim())&&(s.type||s.zone||s.notes.trim()));return h(React.Fragment,null,
 p.playerComments.trim()?section('Comentarios para las jugadoras','',h('p',{className:'gp-player-comments',style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere',lineHeight:1.6,margin:0}},p.playerComments)):null,
 p.openingServeRotation||p.openingReceiveRotation?opening(p):null,
 p.opponentDefense?section('Defensa rival','',h('strong',{className:'gp-defense-value'},DEFENSES[p.opponentDefense])):null,!plan.hideServeObjectives&&ROTATIONS.some(r=>p.serveByRotation[r])?section('Nuestro saque por rotación rival','Vista desde la recepción rival · red arriba',
  h('div',{className:'gp-target-atlas'},...ROTATIONS.map(r=>{
   const zone=p.serveByRotation[r];
   return h('div',{key:r,className:'gp-atlas-item'+(zone?'':' blank')},h('b',null,r),miniCourt(zone),h('strong',null,zone?'Zona '+zone:'Sin definir'));
  }))):null,servers.length?section('Saque rival por jugadora','',h('div',{className:'gp-server-list'},...servers.map((s,index)=>h('article',{className:'gp-server-card gp-read-server',key:index},s.zone?miniCourt(s.zone):null,h('strong',null,[s.dorsal?`#${s.dorsal}`:'',s.name].filter(Boolean).join(' · ')),s.type||s.zone?h('p',null,[SERVES[s.type],s.zone?`Destino habitual: Z${s.zone}`:''].filter(Boolean).join(' · ')):null,s.notes.trim()?h('p',{className:'gp-server-notes'},s.notes):null)))):null);}
 return {CommentsEditor,OpeningRotationEditor,DefenseEditor,RotationEditor,ServersEditor,TacticsView};
}

// Match only a known opponent in the same team. Never use a partial name.
const rivalKey=event=>String(event?.payload?.opponent_key||event?.payload?.rival_key||'').trim().toLowerCase();
const rivalName=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 .replace(/\b(club\s+voleibol|cv)\b/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function opponent(event,own){
 const sides=String(event.title||'').split(/\s+(?:vs\.?|contra)\s+/i).map(rivalName);
 const name=rivalName(event.payload?.opponent)||(sides.length===2&&sides.includes(own)?sides.find(side=>side!==own):'');
 return !name||name===own||['rival','por confirmar','rival por confirmar','pendiente','por definir'].includes(name)?'':name;
}
export function previousOpponentPlan(current,history,ownName='CV Bunyola',now=Date.now()){
 if(!current)return null;
 const own=rivalName(ownName),key=rivalKey(current),name=opponent(current,own);
 return history.filter(({event,publication})=>{
  if(!event||!publication?.payload?.plan||publication.status!=='published'||publication.event_id!==event.id)return false;
  if(current.team_id&&(event.team_id!==current.team_id||publication.team_id!==current.team_id))return false;
  if(event.id===current.id||!(Date.parse(event.starts_at)<Math.min(Date.parse(current.starts_at),now)))return false;
  if(/cancel|anulad|eliminad/i.test(event.status||''))return false;
  const other=rivalKey(event);
  return key&&other?key===other:!!name&&name===opponent(event,own);
 }).sort((a,b)=>Date.parse(b.event.starts_at)-Date.parse(a.event.starts_at))[0]||null;
}
// Inputs have already passed the plan normalizer. Copy only empty scouting groups.
export function opponentObservations(current,previous,blank){
 const patch={},anyServer=list=>list.some(row=>Object.values(row).some(Boolean));
 const hasServe=plan=>Object.values(plan.servePct).some(value=>Number(value)>0);
 const receptionChanged=plan=>plan.opponentReceivers.some((row,index)=>{
  const fallback=blank.opponentReceivers[index];
  return row.name.trim()||row.level!==fallback?.level||row.depth!==fallback?.depth;
 });
 if(!current.opponentDefense&&previous.opponentDefense)patch.opponentDefense=previous.opponentDefense;
 if(!anyServer(current.opponentServers)&&anyServer(previous.opponentServers))patch.opponentServers=previous.opponentServers;
 if(!hasServe(current)&&hasServe(previous))patch.servePct=previous.servePct;
 if(!receptionChanged(current)&&receptionChanged(previous))patch.opponentReceivers=previous.opponentReceivers.map(({name,level,depth})=>({name,level,depth}));
 const filled=attacker=>attacker?.name?.trim()||attacker?.directions?.length||attacker?.visibleToPlayers||attacker?.tipZone!==8;
 for(const [key,old] of Object.entries(previous.attackers)){
  if(!current.attackers[key]||filled(current.attackers[key])||(!old.name.trim()&&!old.directions.length))continue;
  patch.attackers??={...current.attackers};
  patch.attackers[key]={name:old.name,directions:old.directions,tipZone:old.tipZone,visibleToPlayers:false};
 }
 return Object.keys(patch).length?JSON.parse(JSON.stringify(patch)):null;
}
