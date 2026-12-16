'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const postgres=require('postgres');
const from='2026-11-01',to='2026-12-01';
const result={competencia:'2026-11',aviso:'Conferência interna, somente leitura; não é fechamento oficial.',comercial:{},rotina:{},pendencias:{}};
const code=e=>String(e?.code||'ERRO').match(/^[A-Z0-9_]{3,50}$/)?.[0]||'ERRO';
async function commercial(){
 const dsn=process.env.COMERCIAL_DATABASE_URL,u=new URL(dsn);
 if(u.protocol!=='postgresql:'||!u.username.startsWith('portal_comercial.')||!u.hostname.endsWith('.pooler.supabase.com')||u.pathname!=='/postgres'||!u.password||u.search||u.hash)throw Error('config');
 const sql=postgres(dsn,{ssl:{ca:fs.readFileSync(process.env.SUPABASE_CA_PATH,'utf8'),rejectUnauthorized:true,servername:u.hostname},max:1,prepare:false,connect_timeout:10});
 try{await sql.begin('isolation level repeatable read read only',async tx=>{
  await tx`set local statement_timeout='90s'`;
  const [r]=await tx`select current_user as name,current_setting('transaction_read_only') as readonly`;
  if(r.name!=='portal_comercial'||r.readonly!=='on')throw Error('role');
  const c=result.comercial;
  async function get(name,fn){try{c[name]=await tx.savepoint(fn);console.log('Comercial '+name+': '+c[name].length)}catch(e){result.pendencias['comercial.'+name]=code(e);console.log('Comercial '+name+': '+code(e))}}
  await get('vendas',sp=>sp`select id::text as ticket_id,external_id as numero_venda,company_id::text as empresa_id,branch_id::text as loja_id,issue_date::text as data_venda,status_code as status,accounting_status as status_contabil,currency as moeda,issuer as emissor,promoter as promotor,supplier as fornecedor from public.tickets where issue_date >= ${from}::date and issue_date < ${to}::date order by issue_date,id`);
  await get('componentes',sp=>sp`select ticket_id::text as ticket_id,codigo,valor from portal_integracao.componentes_venda_v13 where issue_date >= ${from}::date and issue_date < ${to}::date order by ticket_id,codigo,valor`);
  await get('classificacao_produto',sp=>sp`select ticket_id::text as ticket_id,codigo_produto,grupo_produto,motivo_viagem from portal_integracao.classificacao_venda_v13 where issue_date >= ${from}::date and issue_date < ${to}::date order by ticket_id`);
  await get('empresas',sp=>sp`select id::text,name,is_active from public.companies order by id`);
  await get('lojas',sp=>sp`select id::text,company_id::text,name,abbreviation,external_id,is_active from public.branches order by id`);
  await get('agentes',sp=>sp`select id::text,company_id::text,branch_id::text,wintour_name,is_actived,is_seller from public.profiles where is_seller order by id`);
  // Restrict export to explicitly allowed non-client business fields; do not dump whole tables.
  for(const t of ['seller_targets','targets','apuracao_cartucho_agentes','branch_members'])await get(t,async sp=>{
   const columns=(await sp`select column_name from information_schema.columns where table_schema='public' and table_name=${t} order by ordinal_position`).map(r=>r.column_name);
   const allowed=['id','company_id','branch_id','profile_id','seller_id','user_id','agent_id','year','month','competencia','reference_month','reference_year','target_value','meta','meta_liquida','meta_proporcional','percentual','percentual_meta','ferias','dias_ferias','patente','career_rank','crm','crm_validado','wintour_name','wintour_user','username','active','is_active'];
   const fields=columns.filter(k=>allowed.includes(k));
   if(!fields.length){result.pendencias['schema.'+t]='NO_APPROVED_FIELDS';return []}
   if(t!=='branch_members'&&!(columns.includes('year')&&columns.includes('month'))){result.pendencias['schema.'+t]='PERIOD_COLUMNS_UNCONFIRMED';return [{columns}]}
   return t==='branch_members'?sp`select ${sp(fields)} from public.${sp(t)}`:sp`select ${sp(fields)} from public.${sp(t)} where year=2026 and month=11`;
  });
  const [n]=await tx`select count(id)::text as n from public.tickets where issue_date >= ${from}::date and issue_date < ${to}::date`;c.total_registros=n.n;
  if(c.vendas&&String(c.vendas.length)!==n.n)result.pendencias['comercial.contagem']='MISMATCH';
 });}finally{await sql.end({timeout:2})}
}
async function rotina(){
 const base=new URL(process.env.ROTINA_SUPABASE_URL),key=process.env.ROTINA_SUPABASE_PUBLISHABLE_KEY,raw=process.env.ROTINA_LOGIN_PASSWORD;
 if(base.protocol!=='https:'||base.hostname!=='vhlqutmtrsjjhjnfcgke.supabase.co'||base.pathname!=='/'||base.username||base.password||base.search||base.hash)throw Error('config');
 if(!raw){result.pendencias['rotina.login']='NOT_PROVIDED';return}
 const call=async(p,headers,body)=>fetch(base.origin+p,{method:body===undefined?'GET':'POST',headers:{apikey:key,...headers,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000),redirect:'error'});
 const login=password=>call('/auth/v1/token?grant_type=password',{}, {email:'otaviosantiago@rotina.internal',password});
 let auth=await login(/^\d{4}$/.test(raw)?'Rds!Pin#'+raw:raw);if(!auth.ok&&/^\d{4}$/.test(raw))auth=await login(raw);
 if(!auth.ok){result.pendencias['rotina.login']='HTTP_'+auth.status;return}
 const session=await auth.json(),headers={Authorization:'Bearer '+session.access_token};if(!session.access_token)throw Error('auth');
 const rpc=async(n,p={})=>{const r=await call('/rest/v1/rpc/'+n,headers,p);if(!r.ok){result.pendencias['rotina.'+n]='HTTP_'+r.status;return null}return r.json()};
 const r=result.rotina;r.perfil=await rpc('v13_cartucho_v2_perfil');if(!['Administrador','Performer'].includes(r.perfil)){result.pendencias['rotina.perfil']='NOT_AUTHORIZED';return}
 r.confirmacao=await rpc('v13_cartucho_v2_confirmacao',{p_competencia:from});
 const safeCart=x=>x?{competencia:x.competencia,revisao:x.revisao,agentes:x.agentes,lojas:x.lojas}:null;
 r.cartucho_atual=safeCart(await rpc('v13_cartucho_v2_ler',{p_competencia:from,p_revisao:null}));
 r.cartucho_confirmado=r.confirmacao?.revisao?safeCart(await rpc('v13_cartucho_v2_ler',{p_competencia:from,p_revisao:r.confirmacao.revisao})):null;
 for(const [t,select,order] of [['companies','id,name,active','id'],['units','id,company_id,name,short_code,active','id'],['profiles','user_id,username,role,career_rank,company_id,unit_id,active','user_id'],['campaign_user_links','campaign_id,user_id,wintour_user,link_method','campaign_id,user_id']]){
  const out=[];for(let i=0;i<100000;i+=500){const res=await call('/rest/v1/'+t+'?select='+encodeURIComponent(select)+'&order='+encodeURIComponent(order)+'&limit=500&offset='+i,headers);if(!res.ok){result.pendencias['rotina.'+t]='HTTP_'+res.status;break}const a=await res.json();if(!Array.isArray(a)){result.pendencias['rotina.'+t]='INVALID_RESPONSE';break}out.push(...a);if(a.length<500)break}r[t]=out;
 }
 console.log('Rotina: perfil autorizado; revisão confirmada '+(r.cartucho_confirmado?.revisao??'não encontrada'));
}
(async()=>{try{await commercial()}catch(e){result.pendencias['comercial.conexao']=code(e)}try{await rotina()}catch(e){result.pendencias['rotina.conexao']=code(e)}const file=path.join(os.homedir(),'Desktop','conferencia_4_4.json');fs.writeFileSync(file,JSON.stringify(result,null,2),{mode:0o600});console.log('Arquivo gerado: '+file);console.log('Pendências: '+JSON.stringify(result.pendencias));})().catch(()=>{console.error('Não foi possível gravar o relatório.');process.exitCode=1});
