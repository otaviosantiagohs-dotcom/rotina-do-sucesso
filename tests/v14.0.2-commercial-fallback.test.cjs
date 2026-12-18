'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readProjectedComponents}=require('../scripts/audit-live.cjs');
const {normalizeSale}=require('../lib/finance-v13.cjs');
const {traverse}=require('../lib/commercial-pages.cjs');

test('falha de permissão na projeção deixa o detalhamento pendente sem bloquear as vendas',async()=>{
 const tx=Object.assign(async()=>{const e=new Error('permission denied');e.code='42501';throw e},{savepoint:async fn=>fn(tx)});
 assert.deepEqual(await readProjectedComponents(tx,['ticket-1']),{rows:[],available:false,reason:'permission'});
});
test('projeção ausente não vira faturamento zero',()=>{
 const row={ticket_id:'sale-1',company_id:'c',branch_id:'b',issue_date:'2026-12-18',status_code:'PR',commercial_agent:'ANA',currency:'BRL',issuer:'ANA',promoter:'ANA',components_source_unavailable:true};
 const result=normalizeSale(row,[]);
 assert.equal(result.counted,true);
 assert.equal(result.financial,null);
 assert.ok(result.issues.includes('components_source_unavailable'));
});
test('erros diferentes de acesso/schema seguem sendo reportados',async()=>{
 const tx=Object.assign(async()=>{const e=new Error('connection lost');e.code='08006';throw e},{savepoint:async fn=>fn(tx)});
 await assert.rejects(readProjectedComponents(tx,['ticket-1']),e=>e.code==='08006');
});
test('paginação usa cursor de UUID e não depende da ordem das datas',async()=>{
 const rows=[{id:'a',issue_date:'2026-12-19'},{id:'b',issue_date:'2026-12-18'},{id:'c',issue_date:'2026-12-17'}];
 const seen=[];
 const total=await traverse(async(cursor,size)=>rows.filter(r=>!cursor||r.id>cursor.id).slice(0,size),async page=>seen.push(...page),2,(a,b)=>a.id.localeCompare(b.id));
 assert.equal(total,3);
 assert.deepEqual(seen.map(r=>r.id),['a','b','c']);
});
