'use strict';
// Complete keyset traversal. Page size is not a result limit. The caller must
// supply a repeatable-read, read-only transaction and enforce authorization.
function validatePeriod(from,to){
 for(const s of [from,to]){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw Error('invalid period');}
 if(from>to)throw Error('invalid period');
}
async function traverse(fetchPage, consume, pageSize=500){
 if(!Number.isInteger(pageSize)||pageSize<1||pageSize>1000)throw Error('invalid page size');
 let cursor=null,total=0;
 for(;;){
  const page=await fetchPage(cursor,pageSize);
  if(!Array.isArray(page)||page.length>pageSize)throw Error('invalid page');
  if(!page.length)return total;
  for(const row of page){const next={date:row.issue_date,id:row.id};
   if(typeof next.date!=='string'||typeof next.id!=='string'||(cursor&&(next.date<cursor.date||(next.date===cursor.date&&next.id<=cursor.id))))throw Error('invalid cursor order');
   cursor=next;
  }
  await consume(page); total+=page.length;
 }
}
async function readableFields(tx){const [r]=await tx`select has_column_privilege(current_user,'public.tickets','raw_payload','SELECT') as raw,has_column_privilege(current_user,'public.tickets','airline_iata','SELECT') as airline`;return {raw:r?.raw===true,airline:r?.airline===true};}
async function scanTickets(tx,{from,to,raw=false,airline=false},consume){
 validatePeriod(from,to);
 return traverse((cursor,size)=>tx`select id::text as id, issue_date::text as issue_date, company_id, branch_id, external_id, issuer, promoter, supplier, status_code, accounting_status, currency, service_start_date, service_end_date, rota_resumida, canal_venda, forma_de_pagamento ${airline?tx`, airline_iata`:tx``} ${raw?tx`, raw_payload`:tx``} from public.tickets where issue_date between ${from}::date and ${to}::date ${cursor?tx`and (issue_date,id)>(${cursor.date}::date,${cursor.id}::uuid)`:tx``} order by issue_date,id limit ${size}`,consume);
}
module.exports={validatePeriod,traverse,scanTickets,readableFields};
