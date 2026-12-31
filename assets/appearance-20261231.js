export function createAppearance(React,win=window){
 const key='cvb-appearance-v1',system=win.matchMedia('(prefers-color-scheme: dark)');
 const choices=[['auto','Automático'],['light','Claro'],['dark','Oscuro']];
 const normalize=value=>choices.some(([id])=>id===value)?value:'auto';
 let mode='auto';
 try{mode=normalize(win.localStorage.getItem(key))}catch{}
 const listeners=new Set();
 function apply(){
  const dark=mode==='dark'||(mode==='auto'&&system.matches);
  win.document.documentElement.dataset.appearance=dark?'dark':'light';
  listeners.forEach(fn=>fn(mode));
 }
 function choose(value){
  mode=normalize(value);
  try{win.localStorage.setItem(key,mode)}catch{}
  apply();
 }
 if(system.addEventListener)system.addEventListener('change',apply);
 else system.addListener(apply);
 win.addEventListener('storage',e=>{if(e.key===key||e.key===null){mode=normalize(e.newValue);apply()}});
 apply();
 return function Appearance(){
  const [selected,setSelected]=React.useState(mode);
  React.useEffect(()=>{listeners.add(setSelected);setSelected(mode);return ()=>listeners.delete(setSelected)},[]);
  const h=React.createElement;
  return h('label',{className:'cvb-appearance'},h('span',null,'Apariencia'),
   h('select',{value:selected,onChange:event=>choose(event.target.value)},...choices.map(([value,label])=>h('option',{key:value,value},label))));
 };
}
