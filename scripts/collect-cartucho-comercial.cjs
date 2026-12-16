'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const postgres=require('postgres');
const month='2026-11';
const norm=s=>s.toLowerCase();
const isPeriod=s=>/^(competencia|competence|reference_(date|month|year|period)|period(o)?|month|year|mes|ano|mes_referencia|ano_referencia|data_referencia|mes_competencia|ano_competencia|competencia_(mes|ano)|ref_(month|year|date)|apuracao_(mes|ano)|data_competencia)$/.test(norm(s));
const safe=s=>isPeriod(s)||/^(id|[a-z_]+_id|wintour(_[a-z]+)?|username|user_name|agente|agent|seller|vendedor|nome(_[a-z]+)?|name|empresa|company|loja|branch|unidade|unit|iata|sigla|codigo|code|meta(_[a-z_]+)?|target(_[a-z_]+)?|percentual(_[a-z_]+)?|percentage(_[a-z_]+)?|premiacao(_[a-z_]+)?|comissao(_[a-z_]+)?|commission(_[a-z_]+)?|ferias(_[a-z_]+)?|dias_ferias|valida_crm|data_inicio_tenente|agent_name|vacation(_[a-z_]+)?|patente|career_rank|rank|aspirante(_[a-z_]+)?|is_aspirante|crm(_[a-z_]+)?|observacao|observacoes|observation|notes|status|situacao|revisao|revision|confirmado(_[a-z_]+)?|confirmed(_[a-z_]+)?|approved(_[a-z_]+)?|aprovado(_[a-z_]+)?|created_at|updated_at|active|is_active|is_actived)$/.test(norm(s))&&!/password|secret|token|email|phone|cpf|client|customer|senha/.test(norm(s));
function predicate(cols){
 const names=cols.map(c=>c.column_name),find=(list)=>list.map(x=>names.find(n=>norm(n)===x)).find(Boolean);
 const year=find(['year','ano','reference_year','ano_referencia','ano_competencia','competencia_ano','ref_year','apuracao_ano']);
 const mon=find(['month','mes','reference_month','mes_referencia','mes_competencia','competencia_mes','ref_month','apuracao_mes']);
 const full=names.filter(n=>isPeriod(n)&&!/^year$|^ano$|_year$|_ano$|^ano_|^month$|^mes$|^mes_|_mes$/.test(norm(n)));
 // Every predicate is applied to textual JSON fields. No untrusted SQL interpolation.
 return {year,mon,full};
}
async function collect(){
 const dsn=process.env.COMERCIAL_DATABASE_URL,u=new URL(dsn);
 if(u.protocol!=='postgresql:'||!u.username.startsWith('portal_comercial.')||!u.hostname.endsWith('.pooler.supabase.com')||u.pathname!=='/postgres'||u.search||u.hash)throw Error('config');
 const sql=postgres(dsn,{ssl:{ca:fs.readFileSync(process.env.SUPABASE_CA_PATH,'utf8'),rejectUnauthorized:true,servername:u.hostname},max:1,prepare:false,connect_timeout:10});
 const out={competencia:month,tabelas:{},pendencias:{}};
 try{await sql.begin('isolation level repeatable read read only',async tx=>{
 await tx`set local statement_timeout='45s'`;
 const [role]=await tx`select current_user as name,current_setting('transaction_read_only') as readonly`;
 if(role.name!=='portal_comercial'||role.readonly!=='on')throw Error('role');
 const tables=await tx`select table_schema,table_name from information_schema.tables where table_schema in ('public','portal_integracao') and (table_name ilike '%cartucho%' or table_name in ('seller_targets','targets')) order by table_schema,table_name`;
 for(const {table_schema:s,table_name:t} of tables){const key=s+'.'+t;
 try{out.tabelas[key]=await tx.savepoint(async q=>{
 const cols=await q`select column_name,data_type from information_schema.columns where table_schema=${s} and table_name=${t} order by ordinal_position`;
 const fields=cols.map(x=>x.column_name).filter(safe);
 const {year,mon,full}=predicate(cols);
 const result={colunas:cols,campos_exportados:fields,linhas:[]};
 if(!fields.length||(!(year&&mon)&&!full.length)){result.pendencia='COMPETENCIA_OU_CAMPOS_NAO_IDENTIFICADOS';return result;}
 const filters=[];
 if(year&&mon)filters.push(q`(to_jsonb(t)->>${year}='2026' and to_jsonb(t)->>${mon} in ('11','Novembro','novembro','NOVEMBRO'))`);
 for(const f of full)filters.push(q`(to_jsonb(t)->>${f} ~ '^(2026-11($|[-/ T])|11/2026$|2026/11($|/)|202611$)')`);
 let filter=filters[0];for(const f of filters.slice(1))filter=q`(${filter} or ${f})`;
 const [count]=await q`select count(*)::int as n from ${q(s)}.${q(t)} t where ${filter}`;
 result.total=count.n;if(count.n>10000){result.pendencia='LIMITE_EXCEDIDO';return result;}
 result.linhas=await q`select ${q(fields)} from ${q(s)}.${q(t)} t where ${filter}`;return result;
 });console.log(key+': '+(out.tabelas[key].total??'competência não identificada'));}catch(e){out.pendencias[key]=e.code||'ERRO';}
 }
 if(!tables.some(t=>t.table_name==='apuracao_cartucho_agentes'))out.pendencias.cartucho='TABELA_NAO_VISIVEL';
 });}finally{await sql.end({timeout:2});}
 const output=path.join(os.homedir(),'Desktop','cartucho_comercial_4_4.json');fs.writeFileSync(output,JSON.stringify(out,null,2),{mode:0o600});console.log('Arquivo gerado: '+output);console.log('Pendências: '+JSON.stringify(out.pendencias));
}
if(require.main===module)collect().catch(e=>{console.error('Falha: '+(e.code||'VALIDACAO'));process.exitCode=1});
module.exports={predicate,safe};
