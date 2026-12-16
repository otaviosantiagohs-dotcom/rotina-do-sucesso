'use strict';
const {verifySession}=require('./commercial-status');
const {managerRole,period}=require('../lib/homologation.cjs');
const {loadCommercialCartucho}=require('../lib/cartucho-comercial.cjs');
const {review}=require('../lib/automatic-review.cjs');
const {readPolicy}=require('../lib/financial-policy.cjs');
const {inspect}=require('../scripts/audit-live.cjs');
const {rpc,scopeFor,scopedReview,scopedLedger,adjustmentOriginal,sourceFingerprint,validateChanges,withAdjustments}=require('../lib/commercial-access.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({status:'method_not_allowed'});
 const token=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization||'')?.[1];if(!token)return res.status(401).json({status:'unauthorized'});
 let dates;try{dates=period(req.query.month)}catch{return res.status(400).json({status:'invalid_month'})}
 let sql;
 try{
 const profile=await verifySession(token);if(!profile)return res.status(401).json({status:'unauthorized'});
 const manager=profile.role==='performance'?await managerRole(process.env,token):null;
 if(req.method==='POST'&&!manager)return res.status(403).json({status:'forbidden'});
 const bindings=manager?[]:await rpc(process.env,token,'v13_resultados_escopo');
 const scope=scopeFor(profile,manager,bindings,req.query.view);if(!scope)return res.status(403).json({status:'binding_required'});
 const policy=await readPolicy(process.env,req.query.month);
 const dsn=process.env.COMERCIAL_DATABASE_URL,u=new URL(dsn);if(u.protocol!=='postgresql:'||!u.username.startsWith('portal_comercial.')||!u.hostname.endsWith('.pooler.supabase.com')||u.pathname!=='/postgres'||!u.password||u.search||u.hash)throw Error('config');
 const ca=process.env.SUPABASE_CA_PEM;sql=require('postgres')(dsn,{ssl:{rejectUnauthorized:true,servername:u.hostname,...(ca?{ca}:{})},max:1,prepare:false,connect_timeout:10});
 const data=await sql.begin('isolation level repeatable read read only',async tx=>{await tx`set local statement_timeout='45s'`;const [r]=await tx`select current_user as name,current_setting('transaction_read_only') as readonly`;if(r.name!=='portal_comercial'||r.readonly!=='on')throw Error('role');const {agents,targets,summary:cartucho}=await loadCommercialCartucho(tx,req.query.month);const capture={vendas:[],componentes:[]};const diagnostic=await inspect(tx,dates.from,dates.to,capture);const branches=await tx`select id,company_id,name from public.branches`;const ledger=req.method==='GET'?[]:null;
 if(ledger){const classes=new Map();for(let i=0;i<capture.vendas.length;i+=500){const ids=capture.vendas.slice(i,i+500).filter(x=>!Object.hasOwn(x,'segments')).map(x=>x.ticket_id);if(!ids.length)continue;const rows=await tx`select ticket_id::text as ticket_id,codigo_produto,grupo_produto,motivo_viagem from portal_integracao.classificacao_venda_v13 where ticket_id=any(${ids}::uuid[])`;for(const row of rows){if(classes.has(row.ticket_id))throw Error('classificacao duplicada');classes.set(row.ticket_id,row);}}for(const row of capture.vendas)Object.assign(row,classes.get(row.ticket_id)||{});}
 const revisao=review(req.query.month,capture.vendas,capture.componentes,agents,targets,branches,ledger,policy);if(revisao.totais.base!==diagnostic.base_parcial_centavos||revisao.totais.meta!==diagnostic.meta_parcial_centavos)throw Error('inconsistent totals');return {cartucho,diagnostic,revisao,policy_ready:policy.ready,policy_revision:policy.revision,...(ledger?{ledger,companies:await tx`select id::text as id,name from public.companies`,branchTargets:targets.map(t=>({unit:t.company_id+'|'+t.branch_id,target:Number(require('../lib/finance-v13.cjs').cents(t.target_value))}))}: {})}});
 if(!data)return res.status(409).json({status:'cartucho_comercial_ausente'});
 if(scope.kind!=='manager')return res.status(200).json({status:'preview_not_official',revisao:scopedReview(data.revisao,scope),ledger:scopedLedger(data.ledger,scope),policy_ready:data.policy_ready,branchTargets:scope.kind==='store'?data.branchTargets.filter(t=>t.unit===scope.unit):[]});
 const fingerprint=sourceFingerprint(data);
 let history;
 try{history=await rpc(process.env,token,'v13_resultados_concessoes',{p_competencia:dates.from});if(!Array.isArray(history))throw Error('history');}catch{if(req.method==='POST')return res.status(503).json({status:'adjustments_unavailable'});return res.status(200).json({status:'preview_not_official',...data,adjustments_ready:false});}
 if(req.method==='POST'&&req.body?.action==='binding'){
 if(manager!=='Administrador')return res.status(403).json({status:'forbidden'});
 const b=req.body;if(typeof b.user_id!=='string'||typeof b.ativo!=='boolean'||(b.ativo&&!data.revisao.agentes.some(a=>a.unidade===b.unidade&&a.nome===b.agente&&a.patente)))return res.status(400).json({status:'invalid_binding'});
 await rpc(process.env,token,'v13_resultados_vinculo_salvar',{p_user_id:b.user_id,p_unidade:b.unidade??null,p_agente:b.agente??null,p_ativo:b.ativo});return res.status(200).json({status:'saved'});
 }
 if(req.method==='POST'){
 const b=req.body;if(!b||typeof b!=='object'||Array.isArray(b)||typeof b.agente!=='string'||typeof b.unidade!=='string'||!Number.isSafeInteger(b.revisao)||b.revisao<0||!validateChanges(b.alteracoes)||typeof b.justificativa!=='string'||!b.justificativa.trim()||b.justificativa.trim().length>4000)return res.status(400).json({status:'invalid_adjustment'});
 if(b.fingerprint!==fingerprint)return res.status(409).json({status:'source_changed'});
 const a=data.revisao.agentes.find(x=>x.nome===b.agente&&x.unidade===b.unidade),original=adjustmentOriginal(a);if(!original)return res.status(409).json({status:'automatic_pending'});
 const latest=history.filter(x=>x.agente===b.agente&&x.unidade===b.unidade).reduce((n,x)=>Math.max(n,x.revisao),0);if(latest!==b.revisao)return res.status(409).json({status:'revision_changed'});
 const revision=await rpc(process.env,token,'v13_resultados_concessao_salvar',{p_competencia:dates.from,p_unidade:b.unidade,p_agente:b.agente,p_revisao:b.revisao,p_origem_hash:fingerprint,p_original:original,p_alteracoes:b.alteracoes,p_justificativa:b.justificativa.trim()});
 return res.status(200).json({status:'saved',revision});
 }
 withAdjustments(data,history);let vinculos=null;if(manager==='Administrador'){try{vinculos=await rpc(process.env,token,'v13_resultados_vinculos_listar')}catch{}}return res.status(200).json({status:'preview_not_official',...data,adjustments_ready:true,fingerprint,historia:history,vinculos});
 }catch(e){return res.status(e?.http===409?409:503).json({status:'validation_unavailable'})}finally{if(sql)try{await sql.end({timeout:2})}catch{}}
};
