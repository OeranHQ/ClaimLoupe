import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { studyHandler, researchHandler, allocate } from '../server/study.ts';

import { demoCases as cases } from '../study/demo-cases.ts';
const migrations = new URL('../drizzle/', import.meta.url);
function fixture(split) {
  const sql = new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys=ON');
  for (const file of readdirSync(migrations).filter(x=>x.endsWith('.sql')).sort()) {
    sql.exec(readFileSync(new URL(file,migrations),'utf8'));
  }
  function statement(query, args=[]) {
    return {
      bind: (...items) => statement(query,items),
      first: async column => { const row=sql.prepare(query).get(...args); return column ? row?.[column] ?? null : row ?? null; },
      all: async () => ({results:sql.prepare(query).all(...args)}),
      execute: () => ({meta:sql.prepare(query).run(...args)}),
      run: async () => ({meta:sql.prepare(query).run(...args)}),
    };
  }
  const db = {
    prepare: statement,
    batch: async statements => {
      sql.exec('BEGIN');
      try { const result=statements.map(s=>s.execute());sql.exec('COMMIT');return result; }
      catch(err) {sql.exec('ROLLBACK');throw err;}
    }
  };
  let time=1_800_000_000_000;
  const deps={db,cases,split,researchKey:'test-coordinator',now:()=>time};
  async function call(handler,path,body,headers) {
    const request=new Request('https://study.test/api/'+path,{method:body ? 'POST':'GET',headers:{'content-type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
    const response=await handler(request,deps);
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  function browser(){
    let cookie='';
    return async(body,headers={})=>{
      const result=await call(studyHandler,'study',body,{cookie,...headers});
      if(result.cookie) cookie=result.cookie;
      return result;
    };
  }
  return {sql,browser,configureSplit:value=>{deps.split=value},tick:n=>{time+=n},research:(body,key='test-coordinator')=>call(researchHandler,'research',body,{authorization:'Bearer '+key})};
}
async function enroll(browser){
  assert.equal((await browser()).data.stage,'consent');
  const practice = await browser({action:'consent',consent:true});
  assert.equal(practice.data.stage,'practice',JSON.stringify(practice));
  return practice.data;
}
test('15-person allocation covers every case under every arm; no repeats, paired example separated',()=>{
  const counts=new Map();
  for(let n=0;n<15;n++){
    const assigned=allocate(cases,n);
    assert.equal(new Set(assigned.map(x=>x.item.id)).size,6);
    assert.equal(new Set(assigned.map(x=>x.item.records.map(r=>JSON.stringify(r)).join())).size,6);
    for(const arm of ['raw','author','independent']) assert.equal(assigned.filter(x=>x.condition===arm).length,2);
    for(const x of assigned) counts.set(x.item.id+x.condition,(counts.get(x.item.id+x.condition)||0)+1);
  }
  assert.equal(counts.size,90);
  assert.ok([...counts.values()].every(x=>x===1));
});
test('consent, practice, timed resume, race-safe verdict, server expiry, completion and withdrawal',async()=>{
  const f=fixture(), b=f.browser(), stranger=f.browser();
  const practice=await enroll(b);
  assert.equal(practice.task.deadline,null);
  assert.equal((await b({action:'start',expectedOrdinal:1})).status,409);
  assert.equal((await stranger()).data.stage,'consent');
  assert.equal((await stranger({action:'submit',caseId:'D01'})).status,401);
  assert.equal((await b({action:'practice',response:'reject'})).data.stage,'ready');
  let state=(await b({action:'start',expectedOrdinal:1})).data;
  assert.equal(state.stage,'review');
  assert.equal(state.task.deadline-state.task.startedAt,180000);
  const first=state.task;
  for(const secret of ['truth','origin','referenceQuery','referenceTotals','checker_response','independent','author']) {
    assert.equal(Object.hasOwn(first,secret),false,secret);
  }
  assert.deepEqual((await b({action:'start',expectedOrdinal:1})).data.task, first);
  f.tick(12345);
  assert.equal((await b()).data.task.deadline,first.deadline);
  const submit={action:'submit',caseId:first.id,response:'approve',confidence:4};
  const results=await Promise.all([b(submit),b(submit)]);
  for(const result of results) assert.equal(result.data.completed,1);
  await b({...submit,response:'reject',confidence:1});
  let rows=(await f.research()).data.rows;
  assert.equal(rows.length,6);
  assert.deepEqual([rows[0].response,rows[0].confidence,rows[0].elapsed_s],['approve',4,12.345]);
  assert.match(rows[0].evidence_hash,/^[0-9a-f]{64}$/);
  state=(await b({action:'start',expectedOrdinal:2})).data;
  f.tick(180000);
  state=(await b({...submit,caseId:state.task.id})).data;
  assert.equal(state.lastOutcome,'timeout');assert.equal(state.completed,2);
  assert.equal((await b()).data.completed,2);
  rows=(await f.research()).data.rows;
  assert.deepEqual([rows[1].timeout,rows[1].response,rows[1].elapsed_s],[true,null,180]);
  for(let n=2;n<6;n++){
    state=(await b({action:'start',expectedOrdinal:n+1})).data;
    await b({...submit,caseId:state.task.id});
  }
  assert.equal((await b()).data.stage,'complete');
  assert.equal((await b({action:'start',expectedOrdinal:6})).data.stage,'complete');
  assert.equal((await b({action:'withdraw'})).data.stage,'consent');
  assert.equal((await f.research()).data.rows.length,0);
});
test('a stale start intent never starts a different report', async () => {
  const f = fixture(), b = f.browser();
  await enroll(b);
  await b({action:'practice',response:'approve'});
  for (const expectedOrdinal of [undefined, '1', 0, 7, 1.5]) {
    assert.equal((await b({action:'start',expectedOrdinal})).status, 400);
  }
  assert.equal((await b({action:'start',expectedOrdinal:2})).data.stage, 'ready');
  const startFirst = {action:'start',expectedOrdinal:1};
  const first = (await b(startFirst)).data.task;
  await b({action:'submit',caseId:first.id,response:'approve',confidence:4});
  const stale = await b(startFirst);
  assert.equal(stale.status, 200);
  assert.equal(stale.data.stage, 'ready');
  assert.equal(stale.data.completed, 1);
  assert.equal(f.sql.prepare('SELECT first_display_at FROM assignments WHERE position=1').get().first_display_at, null);
  const startSecond = {action:'start',expectedOrdinal:2};
  const second = (await b(startSecond)).data.task;
  f.tick(1000);
  assert.deepEqual((await b(startFirst)).data.task, second);
  assert.deepEqual((await b(startSecond)).data.task, second);
  f.tick(179000);
  const expired = (await b(startSecond)).data;
  assert.equal(expired.stage, 'ready');
  assert.equal(expired.completed, 2);
  assert.equal(expired.lastOutcome, 'timeout');
});
test('research requires secret, simulates stale expiry, coordinator withdrawal, irreversible closing and linked-data destruction',async()=>{
  const f=fixture(), a=f.browser(), b=f.browser();
  const pa=await enroll(a);await enroll(b);
  assert.equal((await f.research(null,'wrong')).status,403);
  assert.equal((await f.research({action:'close',confirm:'CLOSE'})).status,400);
  await b({action:'practice',response:'approve'});await b({action:'start',expectedOrdinal:1});
  const removed=await f.research({action:'withdraw',participantKey:pa.participantKey});
  assert.equal(removed.data.rows.length,6);
  assert.equal((await a()).data.stage,'consent');
  f.tick(180001);
  const final=await f.research({action:'close',confirm:'CLOSE AND ANONYMIZE'});
  assert.equal(final.data.closed,true);
  assert.equal(final.data.rows.filter(x=>x.timeout).length,1);
  assert.equal(final.data.rows.filter(x=>x.status==='assigned').length,5);
  for(const row of final.data.rows) {
    assert.equal(row.decided_at,null);assert.equal(row.first_display_at,null);
    assert.equal(Object.hasOwn(row,'withdrawal_code'),false);
  }
  assert.equal(f.sql.prepare('SELECT count(*) AS n FROM participants WHERE session IS NOT NULL OR withdrawal_code IS NOT NULL OR consent_at IS NOT NULL').get().n,0);
  assert.equal((await b()).data.stage,'closed');
  assert.equal((await b({action:'withdraw'})).status,409);
  assert.equal((await a({action:'consent',consent:true})).status,409);
});
test('concurrent consent retries create one participant; cross-site mutation rejected',async()=>{
 const f=fixture(),b=f.browser();await b();
 const body={action:'consent',consent:true};
 assert.equal((await b(body,{origin:'https://other.test'})).status,403);
 const retries=await Promise.all([b(body),b(body),b(body)]);
 assert.deepEqual(retries.map(x=>x.status),[200,200,200]);assert.equal(new Set(retries.map(x=>x.data.participantKey)).size,1);
 assert.equal((await f.research()).data.rows.length,6);
});
test('held-out deployments assign only held-out cases and balance every case over three participants', async()=>{
  const f=fixture('held-out');
  for(let i=0;i<3;i++) {
    const b=f.browser();await enroll(b);await b({action:'practice',response:'approve'});
    const state=(await b({action:'start',expectedOrdinal:1})).data;
    assert.equal(state.studySplit,'held-out');assert.match(state.task.id,/^H/);
  }
  const {rows,studySplit}= (await f.research()).data;
  assert.equal(studySplit,'held-out');assert.equal(rows.length,18);assert.ok(rows.every(x=>x.split==='held-out'));
  assert.equal(new Set(rows.map(x=>x.case_id+x.condition)).size,18);
  f.configureSplit('development');
  assert.equal((await f.browser()()).status,409);
  assert.equal((await f.research()).status,409);
});
test('invalid and conflicting configuration fails before allocation even after all participants withdraw',async()=>{
  const f=fixture('bad');
  assert.equal((await f.browser()()).status,503);assert.equal((await f.research()).status,503);
  f.configureSplit('development');
  const b=f.browser();await enroll(b);await b({action:'withdraw'});
  f.configureSplit('held-out');
  assert.equal((await b()).status,409);
  f.configureSplit('development');await enroll(b);
  f.sql.prepare("UPDATE assignments SET split='held-out' WHERE position=0").run();
  assert.equal((await f.research()).status,409);
});
