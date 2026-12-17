'use strict';
const {CANCELLED_STATUSES}=require('./sale-eligibility.cjs');
const {validatePeriod,readableFields,readableColumns}=require('./commercial-pages.cjs');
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
 const one=(choices,label,optional=false)=>{const hits=choices.filter(k=>c.has(k));if(optional&&hits.length===0)return null;if(hits.length!==1)throw Error('Campo '+label+' da fonte de contatos não confirmado.');return hits[0]};
 return {name:one(['client_name','client_full_name','client_nome'],'nome'),birth:one(['client_birth_date','client_birthdate','client_birth','client_date_of_birth','client_birth_day','client_data_nascimento'],'nascimento',true)};
}
function normalizeRows(rows){
 const seen=new Set();return rows.map(r=>{
  if(typeof r.clientId!=='string'||!r.clientId.trim()||seen.has(r.clientId)||!r.agent||!UUID.test(r.saleId)||!UNIT.test(r.unit))throw Error('Registro de contato sem identidade única.');seen.add(r.clientId);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date))throw Error('Data da compra inválida.');
  let birth=String(r.birth??'').trim();if(/^\d{2}\/\d{2}\/\d{4}$/.test(birth))birth=birth.split('/').reverse().join('-');const validBirth=/^\d{4}-\d{2}-\d{2}$/.test(birth)&&Number.isFinite(Date.parse(birth))&&new Date(birth).toISOString().slice(0,10)===birth;
  return {clientId:r.clientId,saleId:r.saleId,name:String(r.name||'Não informado'),birth:validBirth?birth:null,phone:String(r.phone??''),email:String(r.email??''),route:String(r.route??''),date:r.date,agent:r.agent,unit:r.unit,unitLabel:String(r.unitLabel??r.unit)};
 });
}
async function columns(tx){const access=await readableFields(tx);let projection=null;try{const cols=await readableColumns(tx,'portal_integracao','contatos_venda_v13');if(cols.size)projection={...contract([...cols]),route:access.optional.includes('rota_resumida'),viewRoute:cols.has('rota_resumida'),direct:['company_id','branch_id','sale_date','seller_name','branch_name','status_code'].every(x=>cols.has(x))};else projection={...contract(await tx`select column_name from information_schema.columns where table_schema='portal_integracao' and table_name='contatos_venda_v13' and has_column_privilege('portal_integracao.contatos_venda_v13',column_name,'SELECT')`),route:access.optional.includes('rota_resumida')};}catch(e){if(!access.raw)throw e;}return access.raw?{raw:true,route:access.optional.includes('rota_resumida'),fallback:projection}:projection;}
function agentsParam(tx,names){return typeof tx.array==='function'?tx.array(names):names;}
function validStatus(tx,alias,raw=false){const status=alias==='c'?tx`c.status_code`:raw?tx`coalesce(t.status_code,t.raw_payload::jsonb->>'cod_status')`:tx`t.status_code`;return tx`upper(coalesce(${status},'')) <> all(${agentsParam(tx,CANCELLED_STATUSES)}::text[])`;}
function viewScope(tx,f){const [company,branch]=f.unit.split('|');return f.unit==='all'?tx``:tx`and c.company_id=${company}::uuid and c.branch_id=${branch}::uuid`;}
async function viewPage(tx,f,cols,after,size){
 const rows=await tx`with purchases as (
 select distinct on (c.client_uid::text) c.client_uid::text as "clientId",c.ticket_id::text as "saleId",c.${tx(cols.name)}::text as name,${cols.birth?tx`c.${tx(cols.birth)}::text`:tx`null::text`} as birth,c.client_phone::text as phone,c.client_email::text as email,${cols.viewRoute?tx`c.rota_resumida::text`:tx`null::text`} as route,c.sale_date::date::text as date,upper(btrim(c.seller_name::text)) as agent,c.company_id::text||'|'||c.branch_id::text as unit,c.branch_name::text as "unitLabel"
 from portal_integracao.contatos_venda_v13 c where c.sale_date::date between ${f.from}::date and ${f.to}::date and ${validStatus(tx,'c')} and upper(btrim(c.seller_name::text))=any(${agentsParam(tx,f.sourceAgents)}::text[]) and nullif(btrim(c.client_uid::text),'') is not null and c.client_uid::text>${after} ${viewScope(tx,f)} order by c.client_uid::text,c.sale_date desc,c.ticket_id desc,c.${tx(cols.name)} nulls last,c.client_phone nulls last,c.client_email nulls last
 ) select * from purchases order by "clientId" limit ${size}`;
 return normalizeRows(rows);
}
function scope(tx,f){const parts=f.unit.split('|');return f.unit==='all'?tx``:tx`and t.company_id=${parts[0]}::uuid and t.branch_id=${parts[1]}::uuid`;}
async function catalog(tx){return tx`select b.company_id::text||'|'||b.id::text as id, b.name as name from public.branches b order by b.name,b.id`;}
async function sources(tx,f){const access=await readableFields(tx);return (await tx`select distinct upper(btrim(t.promoter)) as name from public.tickets t where t.issue_date between ${f.from}::date and ${f.to}::date and ${validStatus(tx,'t',access.raw)} and nullif(btrim(t.promoter),'') is not null ${scope(tx,f)} order by name`).map(r=>r.name);}
async function readPage(tx,f,cols,after='',size=500){
 if(cols.direct)return viewPage(tx,f,cols,after,size);
 // Deduplicate by the verified Commercial identity. Selection of origin precedes last-purchase choice.
 if(cols.raw){
 // Read only explicitly selected buyer fields. No passenger identity or raw payload leaves SQL.
 const rows=await tx`with source as (
 select t.id::text as "saleId",t.company_id::text||'|'||t.branch_id::text as unit,b.name as "unitLabel",t.issue_date::date::text as date,upper(btrim(t.promoter)) as agent,
 nullif(btrim((t.raw_payload::jsonb)#>>'{dados_princ_cli,uid}'),'') as "clientId",
 coalesce(nullif(btrim((t.raw_payload::jsonb)#>>'{dados_princ_cli,razao_social}'),''),nullif(btrim((t.raw_payload::jsonb)#>>'{dados_princ_cli,nome_fantasia}'),'')) as name,
 coalesce(nullif(btrim((t.raw_payload::jsonb)#>>'{dados_princ_cli,celular}'),''),nullif(btrim((t.raw_payload::jsonb)#>>'{dados_princ_cli,tel}'),'')) as phone,
 nullif(btrim((t.raw_payload::jsonb)#>>'{dados_princ_cli,email}'),'') as email,
 nullif(btrim((t.raw_payload::jsonb)#>>'{dados_princ_cli,data_nascimento}'),'') as birth,
 coalesce((select string_agg(concat_ws('/',nullif(seg->>'aeroporto_origem',''),nullif(seg->>'aeroporto_destino','')),' · ' order by n) from jsonb_array_elements(case jsonb_typeof((t.raw_payload::jsonb)#>'{roteiro,aereo,trecho}') when 'array' then (t.raw_payload::jsonb)#>'{roteiro,aereo,trecho}' when 'object' then jsonb_build_array((t.raw_payload::jsonb)#>'{roteiro,aereo,trecho}') else '[]'::jsonb end) with ordinality as a(seg,n)),nullif((t.raw_payload::jsonb)->>'rota_resumida',''),${cols.route?tx`t.rota_resumida::text`:tx`null::text`}) as route
 from public.tickets t join public.branches b on b.id=t.branch_id and b.company_id=t.company_id
 where t.issue_date between ${f.from}::date and ${f.to}::date and ${validStatus(tx,'t',cols.raw)} and upper(btrim(t.promoter))=any(${agentsParam(tx,f.sourceAgents)}::text[]) ${scope(tx,f)}
 ), purchases as (select distinct on ("clientId") * from source where "clientId">${after} order by "clientId",date desc,"saleId" desc)
 select * from purchases order by "clientId" limit ${size}`;
 return normalizeRows(rows);
 }
 const rows=await tx`with purchases as (
 select distinct on (c.client_uid::text) c.client_uid::text as "clientId",t.id::text as "saleId",c.${tx(cols.name)}::text as name,${cols.birth?tx`c.${tx(cols.birth)}::text`:tx`null::text`} as birth,c.client_phone::text as phone,c.client_email::text as email,${cols.route?tx`t.rota_resumida::text`:tx`null::text`} as route,t.issue_date::date::text as date,upper(btrim(t.promoter)) as agent,t.company_id::text||'|'||t.branch_id::text as unit,b.name as "unitLabel"
 from public.tickets t join portal_integracao.contatos_venda_v13 c on c.ticket_id=t.id join public.branches b on b.id=t.branch_id and b.company_id=t.company_id
 where t.issue_date between ${f.from}::date and ${f.to}::date and ${validStatus(tx,'t',cols.raw)} and upper(btrim(t.promoter))=any(${agentsParam(tx,f.sourceAgents)}::text[]) and nullif(btrim(c.client_uid::text),'') is not null and c.client_uid::text>${after} ${scope(tx,f)}
 order by c.client_uid::text,t.issue_date desc,t.id desc,c.${tx(cols.name)} nulls last,c.client_phone nulls last,c.client_email nulls last${cols.birth?tx`,c.${tx(cols.birth)} nulls last`:tx``}
 ) select * from purchases order by "clientId" limit ${size}`;
 return normalizeRows(rows);
}
async function page(tx,f,cols,after='',size=500){
 if(cols.raw&&cols.fallback&&typeof tx.savepoint==='function'){
  try{return await tx.savepoint(sp=>readPage(sp,f,cols,after,size));}catch(e){if(!['42501','42703','42883','42P01','22P02','22023'].includes(e.code))throw e;return readPage(tx,f,cols.fallback,after,size);}
 }return readPage(tx,f,cols,after,size);
}
async function all(tx,f,cols){const rows=[];let after='';for(;;){const current=await page(tx,f,cols,after);if(!current.length)return rows;const next=current.at(-1).clientId;if(next===after)throw Error('Paginação sem avanço.');rows.push(...current);after=next;if(current.length<500)return rows;}}
// Only identifiers travel from the browser; the database supplies the contact details.
function selection(input){
 if(!Array.isArray(input)||!input.length||input.length>20000)throw Error('invalid selection');
 const seen=new Set();return input.map(x=>{if(!x||typeof x.clientId!=='string'||!x.clientId.trim()||x.clientId.length>1000||!UUID.test(x.saleId)||seen.has(x.clientId))throw Error('invalid selection');seen.add(x.clientId);return {clientId:x.clientId,saleId:x.saleId};});
}
function selectedContacts(rows,chosen){
 const by=new Map(rows.map(r=>[r.clientId,r]));
 return chosen.map(x=>{const r=by.get(x.clientId);if(!r||r.saleId!==x.saleId){const e=Error('selection_changed');e.http=409;throw e;}return r;});
}
module.exports={UUID,filter,contract,normalizeRows,columns,catalog,sources,page,all,selection,selectedContacts};
