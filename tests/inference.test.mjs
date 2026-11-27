import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {checkPassword,features,networkPredict,treePredict} from '../server/inference.mjs';
import {handle} from '../server/handler.mjs';
const models=JSON.parse(fs.readFileSync(new URL('../models/exported.json',import.meta.url)));
const fixtures=JSON.parse(fs.readFileSync(new URL('./parity.json',import.meta.url)));
test('Both hosted models match native inference over 536 seeded and boundary inputs',()=>{
  let maxDifference=0;
  for(const {x,h5,pkl} of fixtures){
    const actual=networkPredict(x,models.network);
    const argmax=a=>a.indexOf(Math.max(...a));
    assert.equal(argmax(actual),argmax(h5),JSON.stringify(x));
    assert.equal(treePredict(x,models.tree),pkl);
    for(let i=0;i<3;i++)maxDifference=Math.max(maxDifference,Math.abs(actual[i]-h5[i]));
  }
  assert.ok(maxDifference<0.0001,`Probability difference ${maxDifference}`);
});
test('Feature extraction preserves spaces and case',()=>{
  assert.deepEqual(features('Ab3! '),{length:5,uppercase:1,lowercase:1,digits:1,special:2});
  for(const value of ['',null,5,{},'a'.repeat(257),'a\n','é'])assert.throws(()=>features(value));
});
test('Actual artifacts produce all three labels',()=>{
  assert.equal(checkPassword('cat12',models).strength,'Weak');
  assert.equal(checkPassword('Garden42!',models).strength,'Medium');
  assert.equal(checkPassword('River!Cloud7Moss#26',models).strength,'Strong');
});
test('A disagreement uses the lower prediction without changing either model',()=>{
  const candidates=['!'.repeat(8),'1'.repeat(14),'A'.repeat(14),'a'.repeat(8)];
  const mismatch=candidates.map(p=>checkPassword(p,models)).find(r=>r.disagreement);
  assert.ok(mismatch,'Expected a disagreement in native models');
  assert.equal(models.labels.indexOf(mismatch.strength),Math.min(...Object.values(mismatch.predictions).map(l=>models.labels.indexOf(l))));
});
const request=(body,headers={})=>new Request('https://checker.test/api/check',{method:'POST',headers:{'Content-Type':'application/json',...headers},body});
test('API validates input and never echoes the submitted password',async()=>{
  const response=await handle(request(JSON.stringify({password:'Garden42!'})),{},models);
  assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'no-store');
  const text=await response.text();assert.ok(!text.includes('Garden42!'));assert.equal(JSON.parse(text).strength,'Medium');
  for(const body of ['{','null','[]','{}','{"password":1}','{"password":""}','{"password":"ok","unexpected":true}']){
    const invalid=await handle(request(body),{},models);assert.equal(invalid.status,400);
  }
  assert.equal((await handle(request('x'.repeat(4100)),{},models)).status,413);
  assert.equal((await handle(request('{}',{'Content-Type':'text/plain'}),{},models)).status,415);
  assert.equal((await handle(request('{}',{'Origin':'https://evil.test'}),{},models)).status,403);
});
test('Only intended assets are served; model source is not exposed as a route',async()=>{
  assert.equal((await handle(new Request('https://checker.test/models/exported.json'),{},models)).status,404);
  assert.equal((await handle(new Request('https://checker.test/api/check'),{},models)).status,405);
});
