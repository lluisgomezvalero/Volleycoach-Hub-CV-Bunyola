import {r as React,j as jsx} from './index-NTH10f-r.js?v=runtime-20261225-expire-player-rpe-tasks';
import {attackDistribution} from './attack-distribution-model-20261223.js?v=runtime-20261225-expire-player-rpe-tasks';

const percentage = (n,d) => d ? `${(n/d*100).toFixed(1).replace('.',',')} %` : '—';

export default function AttackDistribution({items,staff=false}) {
  const [selected,setSelected] = React.useState('all');
  const {games,players} = React.useMemo(()=>attackDistribution(staff?items:[]),[items,staff]);
  if(!staff)return null;
  const game = games.find(entry=>entry.id===selected);
  const rows = [...(game ? game.players : players)].sort((a,b)=>b.attempts-a.attempts || a.name.localeCompare(b.name));
  const total = rows.reduce((sum,row)=>sum+row.attempts,0);
  return jsx.jsxs('section',{className:'attack-distribution',children:[
    jsx.jsxs('div',{className:'attack-distribution-heading',children:[
      jsx.jsxs('div',{children:[jsx.jsx('span',{children:'Ataque'}),jsx.jsx('h2',{children:'Distribución de intentos'}),jsx.jsx('p',{children:'Quién termina atacando cada balón, por partido y en toda la temporada.'})]}),
      jsx.jsxs('label',{children:[jsx.jsx('span',{children:'Periodo'}),jsx.jsxs('select',{value:game?.id||'all',onChange:event=>setSelected(event.target.value),children:[jsx.jsx('option',{value:'all',children:'Toda la temporada'}),...games.map(entry=>jsx.jsx('option',{value:entry.id,children:`${entry.label} · ${entry.opponent}`},entry.id))]})]})
    ]}),
    games.length ? jsx.jsxs(React.Fragment,{children:[
      jsx.jsxs('div',{className:'attack-distribution-summary',children:[jsx.jsxs('strong',{children:[total,' intentos']}),jsx.jsx('span',{children:game?`${game.label} · ${game.opponent}`:`${games.length} partidos con ataques individuales`})]}),
      jsx.jsx('div',{className:'attack-distribution-list',children:rows.map(row=>jsx.jsxs('div',{className:'attack-distribution-row',children:[
        jsx.jsxs('div',{className:'attack-distribution-row-head',children:[jsx.jsx('strong',{children:row.name}),jsx.jsxs('span',{children:[row.attempts,' intentos · ',percentage(row.attempts,total),' del equipo']})]}),
        jsx.jsx('div',{className:'attack-distribution-track',role:'img','aria-label':`${row.name}: ${row.attempts} de ${total} intentos`,children:jsx.jsx('span',{style:{width:`${row.attempts/total*100}%`}})}),
        jsx.jsxs('small',{children:[row.points,' puntos (',percentage(row.points,row.attempts),') · ',row.errors,' errores (',percentage(row.errors,row.attempts),')']})
      ]},row.id))}),
      jsx.jsx('p',{className:'attack-distribution-note',children:'Los porcentajes se calculan sobre los intentos de ataque registrados (INT incluye puntos y errores). Es una aproximación al reparto de ataques: también puede haber colocaciones de otras jugadoras y jugadas sin ataque. No identifica qué colocadora dio cada balón ni ajusta por minutos o rotaciones.'})
    ]}) : jsx.jsx('p',{className:'attack-distribution-empty',children:'Aún no hay informes con intentos de ataque individuales. Importa un informe para ver esta distribución.'})
  ]});
}
