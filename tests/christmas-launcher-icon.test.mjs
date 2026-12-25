import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('launcher icons preserve installation identity, purpose, dimensions and complete seasonal or original set',()=>{
 const manifest=JSON.parse(readFileSync('manifest.webmanifest','utf8'));
 assert.equal(manifest.id,'./');
 assert.equal(manifest.start_url,'./#/');
 assert.equal(manifest.scope,'./');
 const variants=[['192',192,'any'],['512',512,'any'],['maskable-512',512,'maskable']];
 const original=variants.map(([name])=>'./assets/pwa-icon-'+name+'.png');
 const festive=variants.map(([name])=>'./assets/pwa-christmas-20261226-'+name+'.png');
 const paths=manifest.icons.map(icon=>icon.src);
 assert.ok([original,festive].some(set=>JSON.stringify(set)===JSON.stringify(paths)));
 variants.forEach(([,size,purpose],i)=>{
  assert.equal(manifest.icons[i].purpose,purpose);
  assert.equal(manifest.icons[i].sizes,size+'x'+size);
  assert.equal(manifest.icons[i].type,'image/png');
  for(const path of [original[i],festive[i]]){
   const png=readFileSync(path);
   assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
   assert.equal(png.readUInt32BE(16),size);
   assert.equal(png.readUInt32BE(20),size);
  }
 });
});
