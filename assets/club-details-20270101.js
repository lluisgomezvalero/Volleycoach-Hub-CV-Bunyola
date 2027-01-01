const start=Date.parse('2027-01-01T00:00:00+01:00');
const end=Date.parse('2027-01-08T00:00:00+01:00');
export const newYearActive=now=>now>=start && now<end;

// Flood only the near-white matte reachable from the perimeter.
export function removeMatte(data,w,h){
 const queue=new Int32Array(w*h), seen=new Uint8Array(w*h);
 let count=0;
 function add(i){
  if(seen[i])return;
  seen[i]=1;
  const j=i*4;
  if(data[j+3] && Math.min(data[j],data[j+1],data[j+2])<233)return;
  queue[count++]=i;
 }
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x)}
 for(let y=0;y<h;y++){add(y*w);add(y*w+w-1)}
 for(let k=0;k<count;k++){
  const i=queue[k];
  if(i%w)add(i-1);
  if(i%w<w-1)add(i+1);
  if(i>=w)add(i-w);
  if(i+w<w*h)add(i+w);
 }
 if(count===w*h)return;
 for(let k=0;k<count;k++)data[queue[k]*4+3]=0;
}
const selector='img:is(.coach-home-club-logo,.current-login-logo,.calendar-team-logo,[alt^="Escudo "],[src*="/club_logo.png"],[src*="/pwa-icon-192.png"],[src*="/bunyola_logo.png"]),:is(.calendar-match-logo,.coach-team-mark,.coach-match-logo,.competition-summary-logo,.competition-team-logo,.competition-mobile-team,.gp-match-menu-logo,.gp-match-picker-logo,.stats-match-crests) img';
function cutout(img){
 const scale=Math.min(1,384/Math.max(img.naturalWidth,img.naturalHeight));
 const canvas=document.createElement('canvas');
 const w=canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
 const h=canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const ctx=canvas.getContext('2d');
 ctx.drawImage(img,0,0,w,h);
 const pixels=ctx.getImageData(0,0,w,h);
 removeMatte(pixels.data,w,h);
 ctx.putImageData(pixels,0,0);
 return 'url("'+canvas.toDataURL()+'")';
}
function install(){
 const root=document.documentElement;
 let timer;
 function refresh(){
  clearTimeout(timer);
  const now=Date.now();
  root.classList.toggle('new-year-2027',newYearActive(now));
  if(now<end)timer=setTimeout(refresh,Math.min(2147483647,(now<start?start:end)-now));
 }
 refresh();
 window.addEventListener('pageshow',refresh);
 document.addEventListener('visibilitychange',refresh);
 const cache=new Map();
 function prepare(img){
  if(!img.matches?.(selector)||!img.complete||!img.naturalWidth)return;
  img.removeAttribute('data-cutout');
  if(root.dataset.appearance!=='dark')return;
  const src=img.currentSrc||img.src;
  function show(url){
   if((img.currentSrc||img.src)!==src)return;
   img.style.setProperty('--club-cutout',url);
   img.dataset.cutout='';
   if(cache.size>=32)cache.delete(cache.keys().next().value);
   cache.set(src,url);
  }
  if(cache.has(src))return show(cache.get(src));
  try{show(cutout(img))}catch{
   // Remote crests need a CORS-enabled image. Keep the original on failure.
   if(new URL(src,location.href).origin===location.origin)return;
   const copy=new Image();
   copy.crossOrigin='anonymous';
   copy.onload=()=>{try{show(cutout(copy))}catch{}};
   copy.src=src;
  }
 }
 function scan(){document.querySelectorAll(selector).forEach(prepare)}
 document.addEventListener('load',e=>prepare(e.target),true);
 new MutationObserver(scan).observe(root,{attributes:true,attributeFilter:['data-appearance']});
 scan();
}
if(typeof document!=='undefined')install();
