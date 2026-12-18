'use strict';
// Read only, aggregate diagnostic. No customer data, ticket ids or credentials are output.
const {validatePeriod,scanTickets,readableFields,classificationReader,readCommercialBranches}=require('../lib/commercial-pages.cjs');
const {financialItems,asPayload,hasFinancialItems,mapTicket}=require('../lib/wintour-payload.cjs');
const {normalizeSale,hash}=require('../lib/finance-v13.cjs');
async function readProjectedComponents(tx,ids){
 if(!ids.length)return {rows:[],available:true};
 // A caught PostgreSQL error still aborts its current transaction. The savepoint
 // is essential: it rolls back only this optional read, so the sales scan can continue.
 try{const rows=await tx.savepoint(sp=>sp`select ticket_id::text as id,codigo,valor from portal_integracao.componentes_venda_v13 where ticket_id=any(${ids}::uuid[]) order by ticket_id,codigo,valor`);return {rows,available:true};}
 catch(error){const code=String(error?.code||'');if(['42501','42P01','42703','3F000'].includes(code))return {rows:[],available:false,reason:code==='42501'?'permission':'schema'};throw error;}
}
async function inspect(tx,from,to,capture,branches){
 validatePeriod(from,to);
 const [count]=await tx`select count(id)::text as n from public.tickets where issue_date >= ${from}::date and issue_date < (${to}::date + interval '1 day')`;
 const issues={},currencies={},statuses={},missing={},hashes=[];let valid=0,base=0n,meta=0n;
 const access=await readableFields(tx),readClass=capture?await classificationReader(tx):async()=>new Map();
 const source={json:0,projection:0,projectionUnavailable:0,projectionAccessIssue:null,detailsJson:0,detailsProjection:0};const dateAudit={field:"issue_date",compared:0,matched:0,different:0,missingLaunch:0};const byDate={};let pr=0,commercial=0,cancelled=0,missingAgent=0,prPending=0;
 const branchIndex=new Map((branches??await readCommercialBranches(tx)).map(b=>[b.company_id+'|'+b.id,b]));
 const actual=await scanTickets(tx,{from,to,...access},async rows=>{
  const payloads=new Map(rows.map(r=>[r.id,access.raw?asPayload(r.raw_payload):null]));
  const ids=rows.filter(r=>!hasFinancialItems(payloads.get(r.id))).map(r=>r.id);
  // A missing/denied projection must not block all results or become zero revenue.
  const projection=await readProjectedComponents(tx,ids),projected=projection.rows;
  if(!projection.available){source.projectionUnavailable+=ids.length;source.projectionAccessIssue=projection.reason;}
  const by=new Map();for(const r of projected){if(!by.has(r.id))by.set(r.id,[]);by.get(r.id).push({codigo:r.codigo,valor:r.valor});}
  const classes=await readClass(rows.filter(r=>{const p=payloads.get(r.id);return !p||!p.codigo_produto||!p.grupo_produto||!p.motivo_viagem;}).map(r=>r.id));
  for(const r of rows){
   const p=payloads.get(r.id),direct=hasFinancialItems(p),c=direct?financialItems(p):(by.get(r.id)||[]);
   source[direct?'json':'projection']++;
   if(p)source.detailsJson++;else if(classes.has(r.id))source.detailsProjection++;
   const mapped=mapTicket(r,p,classes.get(r.id),branchIndex.get(r.company_id+'|'+r.branch_id));
   if(!direct&&!projection.available)mapped.components_source_unavailable=true;
   const d=String(mapped.issue_date).slice(0,10),day=byDate[d]??={registros:0,pr:0,vendas:0,canceladas:0,sem_agente:0,elegiveis:0};day.registros++;
   if(mapped.launch_date){dateAudit.compared++;if(mapped.launch_date===d)dateAudit.matched++;else dateAudit.different++;}else dateAudit.missingLaunch++;
   if(String(mapped.status_code).trim().toUpperCase()==='PR'){pr++;day.pr++;}
   if(capture){capture.vendas.push(mapped);for(const x of c)capture.componentes.push({ticket_id:r.id,...x});}
   const x=normalizeSale(mapped,c);
   if(x.counted){commercial++;day.vendas++;}else if(x.issues.includes('cancelled_status')){cancelled++;day.canceladas++;}else{missingAgent++;day.sem_agente++;}
   if(String(mapped.status_code??'').toUpperCase()==='PR'&&!x.financial)prPending++;
   hashes.push([x.id,x.sourceHash]);const currency=mapped.currency||'(ausente)',status=mapped.status_code||'(ausente)';currencies[currency]=(currencies[currency]||0)+1;statuses[status]=(statuses[status]||0)+1;
   for(const k of ['taxa_du','taxa_cartao_du','comissao_ag','comissao_mp','over_ag','over_emissor','tarifa'])if(!c.some(i=>i.codigo===k))missing[k]=(missing[k]||0)+1;
   for(const i of x.issues)issues[i]=(issues[i]||0)+1;if(x.financial){valid++;day.elegiveis++;base+=x.financial.base;meta+=x.financial.meta;}
  }
 });
 if(BigInt(count.n)!==BigInt(actual))throw Error('count mismatch');
 return {status:'diagnostico_nao_oficial',periodo:{from,to},registros:actual,vendas_comerciais:commercial,canceladas:cancelled,sem_agente:missingAgent,vendas_pr:pr,validos_parciais:valid,pendentes_financeiras:commercial-valid,pr_pendentes_financeiros:prPending,datas:dateAudit,por_dia:byDate,moedas:currencies,status_venda:statuses,componentes_ausentes:missing,pendencias:issues,fonte:source,base_parcial_centavos:String(base),meta_parcial_centavos:String(meta),origem_hash:hash(hashes.sort((a,b)=>a[0].localeCompare(b[0]))),aviso:'Apuração automática; classificação, cartucho e concessões dependem dos cadastros existentes.'};
}
async function main(){const [from='2026-11-01',to='2026-11-30']=process.argv.slice(2);validatePeriod(from,to);const dsn=process.env.COMERCIAL_DATABASE_URL;const u=new URL(dsn);if(u.protocol!=='postgresql:'||!u.username.startsWith('portal_comercial.')||!u.hostname.endsWith('.pooler.supabase.com')||u.pathname!=='/postgres'||!u.password||u.hash||u.search)throw Error('invalid config');const fs=require('node:fs');const caPath=process.env.SUPABASE_CA_PATH;const ssl={rejectUnauthorized:true,servername:u.hostname,...(caPath?{ca:fs.readFileSync(caPath,'utf8')}:{})};const sql=require('postgres')(dsn,{ssl,max:1,prepare:false,connect_timeout:10});try{const result=await sql.begin('isolation level repeatable read read only',async tx=>{await tx`set local statement_timeout='60s'`;const [role]=await tx`select current_user as name,current_setting('transaction_read_only') as readonly`;if(role.name!=='portal_comercial'||role.readonly!=='on')throw Error('unexpected role');return inspect(tx,from,to);});console.log(JSON.stringify(result,null,2));}finally{await sql.end({timeout:2})}}
if(require.main===module)main().catch(e=>{const code=String(e?.code||'');console.error('Auditoria real não executada. '+(/^[A-Z0-9_]{3,50}$/.test(code)?code:'Verifique configuração, acesso e schema.'));process.exitCode=1;});
module.exports={inspect,readProjectedComponents};
