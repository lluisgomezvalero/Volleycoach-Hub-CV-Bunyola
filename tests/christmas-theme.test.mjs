import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync('assets/christmas-theme-20261226.js','utf8');
const {christmasActive,installChristmasTheme,CHRISTMAS_START,CHRISTMAS_END}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('one-off Christmas theme follows Madrid civil dates, including all of 7 January',()=>{
 assert.equal(christmasActive(Date.parse('2026-12-25T22:59:59.999Z')),false);
 assert.equal(christmasActive(Date.parse('2026-12-25T23:00:00Z')),true);
 assert.equal(christmasActive(Date.parse('2027-01-07T22:59:59.999Z')),true);
 assert.equal(christmasActive(Date.parse('2027-01-07T23:00:00Z')),false);
 assert.equal(christmasActive(Date.parse('2027-12-26T12:00:00Z')),false);
});
test('open app removes the class exactly at expiry and when recovering from background',()=>{
 const original=Date.now;
 let now=CHRISTMAS_START,callback,classes=new Set(),handlers={},delay;
 Date.now=()=>now;
 try {
  const win={setTimeout(fn,ms){callback=fn;delay=ms;return 1},clearTimeout(){},addEventListener(key,fn){handlers[key]=fn}};
  const doc={documentElement:{classList:{toggle(name,on){if(on)classes.add(name);else classes.delete(name)}}},addEventListener(key,fn){handlers[key]=fn}};
  installChristmasTheme(win,doc);
  assert.ok(classes.has('christmas-2026'));
  assert.equal(delay,CHRISTMAS_END-CHRISTMAS_START);
  now=CHRISTMAS_END;callback();
  assert.ok(!classes.has('christmas-2026'));
  now=CHRISTMAS_END-1;handlers.focus();
  assert.ok(classes.has('christmas-2026'));
  now=CHRISTMAS_END+1;handlers.visibilitychange();
  assert.ok(!classes.has('christmas-2026'));
 } finally {Date.now=original}
});
test('every seasonal selector is scoped to the date-controlled class and loads independently',()=>{
 const css=readFileSync('assets/christmas-theme-20261226.css','utf8');
 for(const match of css.matchAll(/([^{}]+)\{/g)){
  const selector=match[1].replace(/\/\*[\s\S]*?\*\//g,'').trim();
  if(selector.startsWith('@media'))continue;
  if(selector)assert.ok(selector.replace(/:is\([^)]*\)/g,'').split(',').every(s=>s.trim().startsWith('html.christmas-2026')),selector);
 }
 const html=readFileSync('index.html','utf8');
 assert.ok(html.includes('christmas-theme-20261226.css?v=2'));
 assert.ok(html.includes('christmas-theme-20261226.js?v=1'));
});

test('the festive hat is a separate transparent overlay and never replaces the normal crest files',()=>{
 const css=readFileSync('assets/christmas-theme-20261226.css','utf8');
 assert.match(css,/html\.christmas-2026 img:is\(/);
 assert.match(css,/background-image:var\(--cvb-santa-hat\),var\(--cvb-original-crest\)/);
 for(const name of ['pwa-icon-192.png','club_logo.png','bunyola_logo.png']) assert.ok(css.includes('url("./'+name));
});
