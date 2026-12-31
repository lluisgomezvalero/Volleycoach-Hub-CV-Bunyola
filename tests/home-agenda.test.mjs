import test from 'node:test';
import assert from 'node:assert/strict';
import {eventTiming,eventCards,weekSummary,recentMatch} from '../assets/home-agenda-20261231.js';
import {upcomingHomeEvents} from '../assets/team-workflows-20261222.js';
const now=Date.parse('2026-12-31T21:00:00Z');
const training={team_id:'a',event_type:'training',starts_at:'2026-12-31T22:30:00Z'};
const match={...training,event_type:'match',starts_at:'2026-12-31T21:30:00Z'};
test('Madrid calendar days across midnight, year boundary and DST',()=>{
 assert.equal(eventTiming(training,now).label,'Hoy');
 assert.equal(eventTiming({...training,starts_at:'2026-12-31T23:01:00Z'},now).label,'Mañana');
 assert.equal(eventTiming({...training,starts_at:'2027-03-28T22:10:00Z'},Date.parse('2027-03-27T23:05:00Z')).label,'Mañana');
 assert.equal(eventTiming(null,now),null);
});
test('earliest event comes first, no duplicate empty cards',()=>{
 assert.deepEqual(eventCards(training,match,'T','M'),['M','T']);
 assert.deepEqual(eventCards(training,null,'T',null),['T']);
 assert.deepEqual(eventCards(null,null,'empty',null),['empty']);
});
test('calendar week starts Monday in Mallorca, ignores invalid times',()=>{
 const rows=['2026-12-27T22:59:00Z','2026-12-27T23:00:00Z','bad'].map(starts_at=>({starts_at,minutes:75}));
 assert.deepEqual(weekSummary(rows,now),{count:1,minutes:75});
});
test('post-match shortcut only covers the current team and today or yesterday',()=>{
 const recent={...match,ends_at:'2026-12-30T14:00:00Z'};
 const end=e=>Date.parse(e.ends_at);
 assert.equal(recentMatch([recent],'a',end,now),recent);
 for(const change of [{team_id:'b'},{status:'cancelled'},{payload:{statistics_excluded:true}},{ends_at:'2026-12-28T14:00:00Z'},{ends_at:'2026-12-31T22:00:00Z'}])
  assert.equal(recentMatch([{...recent,...change}],'a',end,now),undefined);
});
test('in-progress events stay available until their end',async()=>{
 const live={...training,starts_at:'2026-12-31T20:30:00Z',ends_at:'2026-12-31T21:10:00Z'};
 function query(rows){return {select(){return this},eq(){return this},in(k,values){return query(rows.filter(e=>values.includes(e[k])))},order(){return this},lt(k,v){return query(rows.filter(e=>e[k]<v))},gte(k,v){return query(rows.filter(e=>e[k]>=v))},limit(){return {data:rows}}}}
 const db={from:()=>query([{...live,status:'cancelled'},live,training,match])};
 assert.deepEqual((await upcomingHomeEvents(db,'a',new Date(now).toISOString())).data,[live,match]);
 assert.deepEqual((await upcomingHomeEvents(db,'a',live.ends_at)).data,[training,match]);
});
