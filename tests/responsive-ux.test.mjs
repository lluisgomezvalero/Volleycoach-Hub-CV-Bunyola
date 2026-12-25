import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const css=readFileSync('assets/responsive-ux-20261225.css','utf8');
const js=readFileSync('assets/index-evolution-20261019.js','utf8');
test('responsive layer loads after the existing styles and confines wide layouts to usable widths',()=>{
 assert.ok(html.lastIndexOf('responsive-ux-20261225.css')>html.lastIndexOf('attack-distribution-20261223.css'));
 assert.match(css,/@media \(min-width:700px\) and \(max-width:820px\), \(min-width:1000px\)/);
 assert.match(css,/\.coach-home:not\(\.player-home-compact\) \.coach-home-grid/);
 assert.match(css,/\.stats-match-row:has\(>\.stats-match-expanded\)/);
});
test('training tabs retain their actions, expose the selection and fit together',()=>{
 for(const [key,label] of [['upcoming','Próximos'],['history','Completados'],['attendance','Asistencia']]){
  assert.ok(js.includes(`"aria-pressed":D==="${key}",onClick:()=>C("${key}")`));
  assert.ok(js.includes('" '+label+'"'));
 }
 assert.match(css,/\.pro-training-tabs button\s*\{[^}]*min-height:44px/);
});
