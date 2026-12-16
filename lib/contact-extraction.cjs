'use strict';
const {validatePeriod}=require('./commercial-pages.cjs');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNIT=/^[0-9a-f-]{36}\|[0-9a-f-]{36}$/i;
const norm=x=>String(x??'').trim().toUpperCase();
function filter(input,selected=false){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Filtros inválidos.');
 validatePeriod(input.from,input.to);
 if(input.unit!=='all'&&(!UNIT.test(input.unit)||!input.unit.split('|').every(x=>UUID.test(x))))throw Error('Unidade de extração inválida.');
 const names=selected?input.sourceAgents:[];
 if(selected&&(!Array.isArray(names)||!names.length||names.some(n=>typeof n!=='string'||!n.trim()||n.length>200)))throw Error('Selecione os vendedores de origem.');
 return {from:input.from,to:input.to,unit:input.unit,sourceAgents:[...new Set(names.map(norm))].sort()};
}
// The known integration view has ticket_id, client_uid, client_phone, client_email.
// Require an unambiguous explicit name and birth column; never infer a buyer from passenger JSON.
function contract(columns){
 const c=new Set(columns.map(x=>typeof x==='string'?x:x.column_name));
 for(const name of ['ticket_id','client_uid','client_phone','client_email'])if(!c.has(name))throw Error('Fonte Comercial de contatos incompleta.');
 const one=(choices,label)=>{const hits=choices.filter(k=>c.has(k));if(hits.length!==1)throw Error('Campo '+label+' da fonte de contatos não confirmado.');return hits[0]};
 return {name:one(['client_name','client_full_name','client_nome'],'nome'),birth:one(['client_birth_date','client_birthdate','client_birth','client_date_of_birth','client_birth_day','client_data_nascimento'],'nascimento')};
}
function normalizeRows(rows){
 const seen=new Set();return rows.map(r=>{
  if(typeof r.clientId!=='string'||!r.clientId.trim()||seen.has(r.clientId)||!r.name||!r.agent||!UUID.test(r.saleId)||!UNIT.test(r.unit))throw Error('Registro de contato sem identidade única.');seen.add(r.clientId);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date))throw Error('Data da compra inválida.');
  const birth=String(r.birth??'').trim();const validBirth=/^\d{4}-\d{2}-\d{2}$/.test(birth)&&Number.isFinite(Date.parse(birth))&&new Date(birth).toISOString().slice(0,10)===birth;
  return {clientId:r.clientId,saleId:r.saleId,name:String(r.name),birth:validBirth?birth:null,phone:String(r.phone??''),email:String(r.email??''),route:String(r.route??''),date:r.date,agent:r.agent,unit:r.unit,unitLabel:String(r.unitLabel??r.unit)};
 });
}
async function columns(tx){return contract(await tx`select column_name from information_schema.columns where table_schema='portal_integracao' and table_name='contatos_venda_v13'`);}
function scope(tx,f){const parts=f.unit.split('|');return f.unit==='all'?tx``:tx`and t.company_id=${parts[0]}::uuid and t.branch_id=${parts[1]}::uuid`;}
async function catalog(tx){return tx`select b.company_id::text||'|'||b.id::text as id, b.name as name from public.branches b order by b.name,b.id`;}
async function sources(tx,f){return (await tx`select distinct upper(btrim(t.promoter)) as name from public.tickets t where t.issue_date between ${f.from}::date and ${f.to}::date and t.status_code='PR' and nullif(btrim(t.promoter),'') is not null ${scope(tx,f)} order by name`).map(r=>r.name);}
async function page(tx,f,cols,after='',size=500){
 // Deduplicate by the verified Commercial identity. Selection of origin precedes last-purchase choice.
 const rows=await tx`with purchases as (
 select distinct on (c.client_uid) c.client_uid::text as "clientId",t.id::text as "saleId",c.${tx(cols.name)}::text as name,c.${tx(cols.birth)}::text as birth,c.client_phone::text as phone,c.client_email::text as email,t.rota_resumida::text as route,t.issue_date::date::text as date,upper(btrim(t.promoter)) as agent,t.company_id::text||'|'||t.branch_id::text as unit,b.name as "unitLabel"
 from public.tickets t join portal_integracao.contatos_venda_v13 c on c.ticket_id=t.id join public.branches b on b.id=t.branch_id and b.company_id=t.company_id
 where t.issue_date between ${f.from}::date and ${f.to}::date and t.status_code='PR' and upper(btrim(t.promoter))=any(${f.sourceAgents}::text[]) and nullif(btrim(c.client_uid),'') is not null and c.client_uid>${after} ${scope(tx,f)}
 order by c.client_uid,t.issue_date desc,t.id desc,c.${tx(cols.name)} nulls last,c.client_phone nulls last,c.client_email nulls last,c.${tx(cols.birth)} nulls last
 ) select * from purchases order by "clientId" limit ${size}`;
 return normalizeRows(rows);
}
async function all(tx,f,cols){const rows=[];let after='';for(;;){const current=await page(tx,f,cols,after);if(!current.length)return rows;const next=current.at(-1).clientId;if(next===after)throw Error('Paginação sem avanço.');rows.push(...current);after=next;if(current.length<500)return rows;}}
module.exports={UUID,filter,contract,normalizeRows,columns,catalog,sources,page,all};
