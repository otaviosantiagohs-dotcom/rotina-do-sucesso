'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readProjectedComponents}=require('../scripts/audit-live.cjs');

test('projeção opcional executa em savepoint e permite seguir após falta de permissão',async()=>{
 let savepointUsed=false,transactionUsable=true;
 const denied=Object.assign(new Error('permission denied'),{code:'42501'});
 const tx=Object.assign(async()=>{if(!transactionUsable)throw Error('transaction aborted');return [];},{
  savepoint:async fn=>{savepointUsed=true;try{return await fn(async()=>{transactionUsable=false;throw denied;});}catch(e){transactionUsable=true;throw e;}}
 });
 const result=await readProjectedComponents(tx,['sale-id']);
 assert.equal(savepointUsed,true);
 assert.equal(transactionUsable,true);
 assert.deepEqual(result,{rows:[],available:false,reason:'permission'});
 await tx`select 1`;
});
