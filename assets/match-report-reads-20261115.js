export function createMatchReportReads(React,jsx,db){
 const h=jsx.jsx,hs=jsx.jsxs;
 const formatDate=new Intl.DateTimeFormat('es-ES',{
  timeZone:'Europe/Madrid',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'
 });
 return function MatchReportReads({record,staff,playerId,initiallyOpen=false}){
  const [open,setOpen]=React.useState(!!staff&&initiallyOpen);
  const [state,setState]=React.useState(null);
  const [refresh,setRefresh]=React.useState(0);
  const reportId=record.status==='published'?record.id:null;
  React.useEffect(()=>{
   if(!reportId||staff||!playerId)return;
   async function recordOpening(){
    const {error}=await db.from('match_report_reads').insert({
     match_statistics_id:reportId,player_id:playerId
    });
    if(error&&error.code!=='23505')console.warn('No se pudo registrar la apertura del informe',error.code);
   }
   void recordOpening().catch(()=>console.warn('No se pudo registrar la apertura del informe'));
  },[reportId,staff,playerId]);
  React.useEffect(()=>{
   if(!reportId||!staff||!open)return;
   let active=true;
   setState(null);
   async function load(){
    try{
     const [roster,reads]=await Promise.all([
      db.from('players').select('id,dorsal,active,profiles:profile_id(full_name,username)').eq('team_id',record.team_id).order('dorsal'),
      db.from('match_report_reads').select('player_id,read_at').eq('match_statistics_id',reportId)
     ]);
     if(roster.error||reads.error)throw roster.error||reads.error;
     const byPlayer=new Map(reads.data.map(row=>[row.player_id,row.read_at]));
     const players=roster.data.filter(player=>player.active||byPlayer.has(player.id)).map(player=>({
      id:player.id,name:player.profiles?.full_name||player.profiles?.username||`Jugadora #${player.dorsal??'—'}`,
      readAt:byPlayer.get(player.id)
     }));
     if(active)setState({reportId,players});
    }catch{
     if(active)setState({reportId,error:true});
    }
   }
   void load();
   return()=>{active=false;};
  },[reportId,staff,open,refresh,record.team_id]);
  if(!staff||!reportId)return null;
  const result=state?.reportId===reportId?state:null;
  const players=result?.players;
  const seen=players?.filter(player=>player.readAt).length;
  return hs('details',{className:'stats-match-notes report-read-tracking',open,onToggle:event=>setOpen(event.currentTarget.open),children:[
   h('summary',{children:players?`Quién ha visto el informe · ${seen}/${players.length}`:'Quién ha visto el informe'}),
   open?hs('div',{children:[
    !result?h('p',{role:'status',children:'Cargando lecturas…'}):null,
    result?.error?h('p',{role:'alert',children:'No se pudieron cargar las lecturas.'}):null,
    players?.length?h('ul',{children:players.map(player=>hs('li',{children:[
     h('strong',{children:player.name}),
     h('span',{children:player.readAt?`Visto · ${formatDate.format(new Date(player.readAt))}`:'Pendiente'})
    ]},player.id))}):null,
    players&&!players.length?h('p',{children:'No hay jugadoras en la lista.'}):null,
    h('button',{type:'button',className:'report-import-button',onClick:()=>setRefresh(value=>value+1),children:'Actualizar lecturas'})
   ]}):null
  ]});
 };
}
