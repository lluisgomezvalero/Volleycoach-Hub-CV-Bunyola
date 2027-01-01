import test from 'node:test';
import assert from 'node:assert/strict';
import {removeMatte,newYearActive} from '../assets/club-details-20270101.js';

test('New Year greeting runs from January 1 through January 7 in Mallorca',()=>{
 for(const [stamp,active] of [['2026-12-31T22:59:59Z',false],['2026-12-31T23:00:00Z',true],['2027-01-07T22:59:59Z',true],['2027-01-07T23:00:00Z',false]])
  assert.equal(newYearActive(Date.parse(stamp)),active);
});

test('Remove the outer white matte and preserve the white inside a crest',()=>{
 const pixels=new Uint8ClampedArray(5*5*4).fill(255);
 for(const i of [6,7,8,11,13,16,17,18])pixels[i*4]=0;
 removeMatte(pixels,5,5);
 for(let i=0;i<25;i++){
  const inside=i%5>0&&i%5<4&&i>=5&&i<20;
  assert.equal(pixels[i*4+3],inside?255:0);
 }
 assert.equal(pixels[12*4],255);
});
