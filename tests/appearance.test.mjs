import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppearance} from '../assets/appearance-20261231.js';

function setup(value, blocked=false){
 const dataset={}, media={matches:true,addEventListener(_,fn){this.change=fn}};
 const win={
  document:{documentElement:{dataset}},matchMedia:()=>media,
  addEventListener(type,fn){this[type]=fn},
  localStorage:{
   getItem(){if(blocked)throw Error();return value},
   setItem(_,next){if(blocked)throw Error();value=next}
  }
 };
 const component=createAppearance({
  createElement:(type,props,...children)=>({type,props,children}),
  useState:v=>[v,()=>{}],useEffect:()=>{}
 },win);
 const select=value=>component().children[1].props.onChange({target:{value}});
 return {dataset,media,win,select,saved:()=>value};
}
test('Automatic follows the device, explicit choice survives restart',()=>{
 const a=setup();
 assert.equal(a.dataset.appearance,'dark');
 a.media.matches=false;a.media.change();
 assert.equal(a.dataset.appearance,'light');
 a.select('dark');
 assert.equal(a.saved(),'dark');
 a.media.change();
 assert.equal(a.dataset.appearance,'dark');
 a.select('light');
 assert.equal(setup(a.saved()).dataset.appearance,'light');
 a.media.matches=true;a.select('auto');
 assert.equal(a.dataset.appearance,'dark');
});
test('Appearance follows other tabs and resets on storage clear',()=>{
 const a=setup('invalid');
 assert.equal(a.dataset.appearance,'dark');
 a.win.storage({key:'cvb-appearance-v1',newValue:'light'});
 assert.equal(a.dataset.appearance,'light');
 a.win.storage({key:null,newValue:null});
 assert.equal(a.dataset.appearance,'dark');
});
test('Appearance works without local storage',()=>{
 const a=setup(null,true);
 a.select('light');
 assert.equal(a.dataset.appearance,'light');
});
