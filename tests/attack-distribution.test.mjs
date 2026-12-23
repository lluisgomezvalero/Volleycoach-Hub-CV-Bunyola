import test from 'node:test';
import assert from 'node:assert/strict';
import {attackDistribution} from '../assets/attack-distribution-model-20261223.js';

const match = (id, players, date) => ({
  event:{id,starts_at:date,payload:{opponent:id}},label:id,
  record:{payload:{report:{players:players.map(([player_id,name,int,points,errors])=>({player_id,name,stats:{attack:{int,points,errors}}}))}}}
});

test('aggregates attack volume and outcomes by player across matches',()=>{
  const {games,players}=attackDistribution([
    match('J2',[['a','Àngela',20,8,2],['m','Mar',10,3,1]],'2026-10-10'),
    match('J1',[['a','Àngela',5,1,1],['m','Mar',5,2,0]],'2026-10-03')
  ]);
  assert.deepEqual(games.map(game=>game.label),['J1','J2']);
  assert.deepEqual(players.find(p=>p.id==='a'),{id:'a',name:'Àngela',attempts:25,points:9,errors:3});
  assert.equal(players.reduce((total,p)=>total+p.attempts,0),40);
});

test('skips missing reports, absent attack, and impossible attack counts',()=>{
  const {games,players}=attackDistribution([
    {event:{id:'empty'},record:null},
    match('J3',[['a','Àngela',0,0,0],['b','Berta',3,2,2],['c','Carla',4,1,0]],'2026-10-17')
  ]);
  assert.equal(games.length,1);
  assert.deepEqual(players.map(p=>p.name),['Carla']);
});
