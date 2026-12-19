import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../../src/classify/classify.js';
import { valueChange } from '../../src/classify/units.js';

const input = {request:'Wait 48 hours', lines:[{id:'a',text:'Wait one and a half days'}, {id:'b',text:'Wait 172,800 seconds'}]};
const row = id => ({id, label:'REWORDED', reason:'Same {duration}.'});
const reply = results => JSON.stringify({results});
const ok = reply([row('b'),row('a')]);
test('one batch, last object, original order, code overrides model', async () => {
  let calls = 0;
  const r = await classify(input,{llm: async messages => {
    calls++;
    assert.equal(JSON.parse(messages[1].content).lines.length,2);
    return '{}\n' + ok;
  }});
  assert.equal(calls,1);
  assert.deepEqual(r.results.map(x=>x.label),['ADDED','REWORDED']);
  assert.deepEqual(r.results[0].valueChange,{request:'48 hours',ticket:'one and a half days'});
});
test('conversions, changed and unrelated quantities',()=>{
  for (const [a,b] of [['20 min','1,800 seconds'],['48h','1.5 days'],['$5','$8'],['5 users','six users'],['15%','16%'],['2 MB','1 MB']])
    assert.ok(valueChange(a,b),a);
  for (const [a,b] of [['30 min','1,800 s'],['20 minutes','one third of an hour'],['2 users','3 files'],['$1','100 cents'],['1 GiB','1024 MiB']])
    assert.equal(valueChange(a,b),undefined,a);
});
test('bad batches never partially accepted',async()=>{
  for (const bad of ['oops', '{}',reply([row('a')]),reply([row('a'),row('a')]),reply([row('a'),row('c')]),
    reply([row('a'),{...row('b'),label:'UNKNOWN'}]),reply([row('a'),{...row('b'),reason:''}])]) {
    let calls = 0;
    const result = await classify(input,{llm:async()=>{calls++;return bad;}});
    assert.equal(calls,2);
    assert.equal(result.status,'not_checked');
    assert.deepEqual(result.results,[]);
  }
});
test('retry recovers, timeout and invalid input fail closed',async()=>{
  let n=0;
  assert.equal((await classify(input,{llm:async()=>n++ ? ok : 'oops'})).status,'ok');
  assert.equal((await classify(input,{llm:()=>new Promise(()=>{}),deadlineMs:10})).status,'not_checked');
  for(const invalid of [{request:''},{lines:[]},{lines:Array(61).fill(row('a'))}])
    assert.equal((await classify({...input,...invalid},{llm:async()=>ok})).status,'not_checked');
});
