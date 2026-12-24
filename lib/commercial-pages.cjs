'use strict';
// Complete keyset traversal. Page size is not a result limit. The caller must
// supply a repeatable-read, read-only transaction and enforce authorization.
function validatePeriod(from,to){
 for(const s of [from,to]){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw Error('invalid period');}
 if(from>to)throw Error('invalid period');
}
async function traverse(fetchPage, consume, pageSize=500, compare=(a,b)=>a.date<b.date?-1:a.date>b.date?1:a.id.localeCompare(b.id)){
 if(!Number.isInteger(pageSize)||pageSize<1||pageSize>1000)throw Error('invalid page size');
 let cursor=null,total=0;
 for(;;){
  const page=await fetchPage(cursor,pageSize);
  if(!Array.isArray(page)||page.length>pageSize)throw Error('invalid page');
  if(!page.length)return total;
  for(const row of page){const next={date:row.issue_date,id:row.id};
   if(typeof next.date!=='string'||typeof next.id!=='string'||(cursor&&compare(next,cursor)<=0))throw Error('invalid cursor order');
   cursor=next;
  }
  await consume(page); total+=page.length;
 }
}
// Only select fields actually granted to the existing read-only database role.
// Querying a privilege for a column that does not exist can itself raise 42703.
const optionalTicketFields=['service_start_date','service_end_date','rota_resumida','canal_venda','forma_de_pagamento','airline_iata','net_profit','observacao','observation','observations','obs','comentario','comments','remarks','nota','notes'];
async function readableColumns(tx,schema,table){
 const rows=await tx`select a.attname as column_name from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid=a.attrelid join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname=${schema} and c.relname=${table} and a.attnum>0 and not a.attisdropped and has_schema_privilege(n.oid,'USAGE') and has_column_privilege(c.oid,a.attnum,'SELECT')`;
 return new Set(rows.map(r=>r.column_name));
}
async function readableFields(tx){const cols=await readableColumns(tx,'public','tickets');return {raw:cols.has('raw_payload'),airline:cols.has('airline_iata'),optional:optionalTicketFields.filter(c=>cols.has(c))};}
async function readCommercialBranches(tx){const cols=await readableColumns(tx,'public','branches');return tx`select id,company_id,name ${cols.has('abbreviation')?tx`, abbreviation`:tx``} from public.branches`;}
async function scanTickets(tx,{from,to,raw=false,airline=false,optional=[]},consume){
 validatePeriod(from,to);
 // Explicit allowlist; no user input can become a SQL identifier.
 const has=k=>optional.includes(k)||(k==='airline_iata'&&airline);
 // Use the same UUID keyset regardless of whether issue_date is DATE or TIMESTAMP.
 // Half-open bounds include all timestamps on the final day.
 const compareById=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
 return traverse((cursor,size)=>tx`select id::text as id, issue_date::text as issue_date, company_id, branch_id, external_id, issuer, promoter, supplier, status_code, accounting_status, currency ${has('service_start_date')?tx`, service_start_date`:tx``} ${has('service_end_date')?tx`, service_end_date`:tx``} ${has('rota_resumida')?tx`, rota_resumida`:tx``} ${has('canal_venda')?tx`, canal_venda`:tx``} ${has('forma_de_pagamento')?tx`, forma_de_pagamento`:tx``} ${has('airline_iata')?tx`, airline_iata`:tx``} ${has('net_profit')?tx`, net_profit::text as net_profit`:tx``} ${has('observacao')?tx`, observacao`:tx``} ${has('observation')?tx`, observation`:tx``} ${has('observations')?tx`, observations`:tx``} ${has('obs')?tx`, obs`:tx``} ${has('comentario')?tx`, comentario`:tx``} ${has('comments')?tx`, comments`:tx``} ${has('remarks')?tx`, remarks`:tx``} ${has('nota')?tx`, nota`:tx``} ${has('notes')?tx`, notes`:tx``} ${raw?tx`, raw_payload`:tx``} from public.tickets where issue_date >= ${from}::date and issue_date < (${to}::date + interval '1 day') ${cursor?tx`and id>${cursor.id}::uuid`:tx``} order by id limit ${size}`,consume,500,compareById);
}
// Optional classification projection is a fallback, never a prerequisite for totals.
async function classificationReader(tx){
 const cols=await readableColumns(tx,'portal_integracao','classificacao_venda_v13');
 const fields=['codigo_produto','grupo_produto','motivo_viagem'];
 const has=k=>cols.has(k);
 if(!has('ticket_id')||!fields.some(has))return async()=>new Map();
 return async ids=>{
  if(!ids.length)return new Map();
  const rows=await tx`select ticket_id::text as ticket_id ${has('codigo_produto')?tx`, codigo_produto`:tx``} ${has('grupo_produto')?tx`, grupo_produto`:tx``} ${has('motivo_viagem')?tx`, motivo_viagem`:tx``} from portal_integracao.classificacao_venda_v13 where ticket_id=any(${ids}::uuid[])`;
  const out=new Map();for(const row of rows){if(out.has(row.ticket_id))throw Error('classificacao duplicada');out.set(row.ticket_id,row);}return out;
 };
}
module.exports={readCommercialBranches,validatePeriod,traverse,scanTickets,readableFields,readableColumns,classificationReader};
