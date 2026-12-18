'use strict';
const {verifySession}=require('./commercial-status');
const {readAgentHomes,withExternalTransactions}=require('../lib/agent-presence.cjs');
const {managerRole,commercialPeriod}=require('../lib/homologation.cjs');
const {dateRange,journey}=require('../lib/journey-v139.cjs');
const {loadCommercialCartucho}=require('../lib/cartucho-comercial.cjs');
const {readCartuchoOverride,validateCartucho}=require('../lib/cartucho-editor.cjs');
const {summarizeCartucho}=require('../lib/cartucho-comercial.cjs');
const {review}=require('../lib/automatic-review.cjs');
const {readPolicy,writePolicy,decisionFor,initialCaptors}=require('../lib/financial-policy.cjs');
const {inspect}=require('../scripts/audit-live.cjs');
const {readCommercialBranches}=require('../lib/commercial-pages.cjs');
const {unlinkedSaleUsers,automaticBindingAssignments,rpc,scopeFor,scopedReview,scopedLedger,adjustmentOriginal,sourceFingerprint,validateChanges,withAdjustments}=require('../lib/commercial-access.cjs');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({status:'method_not_allowed'});
 const token=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization||'')?.[1];if(!token)return res.status(401).json({status:'unauthorized'});
 let dates;try{if(req.method==='POST'&&(req.query.from!==undefined||req.query.to!==undefined))throw Error('partial write');dates=dateRange(req.query.month,req.query.from,req.query.to)}catch{return res.status(400).json({status:'invalid_month'})}
 let sql,stage='session';
 try{
 const profile=await verifySession(token);if(!profile)return res.status(401).json({status:'unauthorized'});
 stage='authorization';
 const manager=profile.role==='performance'?await managerRole(process.env,token):null;
 if(req.method==='POST'&&(!manager||(req.query.view==='unlinked'&&manager!=='Administrador')))return res.status(403).json({status:'forbidden'});
 const bindings=manager?[]:await rpc(process.env,token,'v13_resultados_escopo');
 const scope=scopeFor(profile,manager,bindings,req.query.view);if(!scope)return res.status(403).json({status:'binding_required'});
 stage='financial_policy';
 let policy;try{policy=await readPolicy(process.env,req.query.month);}catch(e){if(req.method==='POST')throw e;policy={ready:false,captors:[],splits:[],revision:null};}
 stage='cartucho_rotina';
 const edited=await readCartuchoOverride(process.env,req.query.month);
 stage='commercial_connection';
 const dsn=process.env.COMERCIAL_DATABASE_URL,u=new URL(dsn);if(u.protocol!=='postgresql:'||!u.username.startsWith('portal_comercial.')||!u.hostname.endsWith('.pooler.supabase.com')||u.pathname!=='/postgres'||!u.password||u.search||u.hash)throw Error('config');
 const ca=process.env.SUPABASE_CA_PEM;sql=require('postgres')(dsn,{ssl:{rejectUnauthorized:true,servername:u.hostname,...(ca?{ca}:{})},max:1,prepare:false,connect_timeout:10});
 const data=await sql.begin('isolation level repeatable read read only',async tx=>{await tx`set local statement_timeout='45s'`;const [r]=await tx`select current_user as name,current_setting('transaction_read_only') as readonly`;if(r.name!=='portal_comercial'||r.readonly!=='on')throw Error('role');stage='commercial_cartucho';const source=await loadCommercialCartucho(tx,req.query.month);const {agents,targets}=edited.revision?edited:source;const cartucho=edited.revision?summarizeCartucho(req.query.month,agents,targets):source.summary;if(edited.revision)cartucho.source='Rotina — revisão '+edited.revision;stage='commercial_sales';const capture={vendas:[],componentes:[]};const branches=await readCommercialBranches(tx);const diagnostic=await inspect(tx,dates.from,dates.to,capture,branches);const ledger=[];
 stage='commercial_calculation';const revisao=review(req.query.month,capture.vendas,capture.componentes,agents,targets,branches,ledger,policy);if(revisao.totais.vendas_comerciais!==diagnostic.vendas_comerciais||revisao.totais.base!==diagnostic.base_parcial_centavos||revisao.totais.meta!==diagnostic.meta_parcial_centavos)throw Error('inconsistent totals');let projectionReview=null;const monthRange=commercialPeriod(req.query.month);if(dates.from!==monthRange.from||dates.to!==monthRange.to){const monthCapture={vendas:[],componentes:[]};await inspect(tx,monthRange.from,monthRange.to,monthCapture,branches);projectionReview=review(req.query.month,monthCapture.vendas,monthCapture.componentes,agents,targets,branches,[],policy);}return {cartucho,diagnostic,revisao,projectionReview,...(manager==='Administrador'?{cartuchoEditor:{ready:edited.ready,revision:edited.revision,agents,targets}}:{}),policy_ready:policy.ready,policy_writes_ready:policy.version===2,policy_revision:policy.revision,policy_captors:[...initialCaptors(branches),...policy.captors],...(ledger?{ledger,companies:await tx`select id::text as id,name from public.companies`,commercialAgents:agents.map(a=>({company_id:a.company_id,branch_id:a.branch_id,agent_name:a.agent_name})),commercialBranches:branches.map(b=>({unit:b.company_id+'|'+b.id,name:b.name})),branchTargets:targets.map(t=>({unit:t.company_id+'|'+t.branch_id,target:Number(require('../lib/finance-v13.cjs').cents(t.target_value))}))}: {})}});
 if(data){data.revisao.range=dates;const projections=new Map((data.projectionReview?.agentes||[]).map(a=>[a.unidade+'|'+a.nome,a]));for(const a of data.revisao.agentes){const basis=projections.get(a.unidade+'|'+a.nome)||a;a.journey=journey(basis,commercialPeriod(req.query.month),req.query.month);}}
 if(!data)return res.status(409).json({status:'cartucho_comercial_ausente'});if(manager)data.manager_role=manager;
 if(scope.kind!=='manager'){
  const revisao=scopedReview(data.revisao,scope);
  if(scope.kind==='store'){
   // The origin lookup is informational only; unavailable metadata must not block results.
   let homes=[];try{homes=await readAgentHomes(process.env);}catch{}
   revisao.agentes=withExternalTransactions(revisao.agentes,data.ledger,revisao.lojas[0],homes,data.commercialAgents,scope);
  }
  return res.status(200).json({status:'preview_not_official',revisao,ledger:scopedLedger(data.ledger,scope),policy_ready:data.policy_ready,branchTargets:scope.kind==='store'?data.branchTargets.filter(t=>t.unit===scope.unit):[]});
 }
 if(req.method==='GET'&&(req.query.from!==undefined||req.query.to!==undefined))return res.status(200).json({status:'preview_not_official',...data,manager_role:manager});
 if(req.method==='GET'&&req.query.view==='unlinked'){if(manager!=='Administrador')return res.status(403).json({status:'forbidden'});stage='user_bindings';const vinculos=await rpc(process.env,token,'v13_resultados_vinculos_listar');if(!Array.isArray(vinculos))throw Error('bindings');const unlinked=unlinkedSaleUsers(data.ledger,vinculos).map(x=>({...x,sales:data.ledger.filter(z=>z.counted&&z.unit===x.unit&&[z.issuer,z.promoter].includes(x.name)).map(z=>({id:z.id,number:z.number,date:z.date,mode:z.mode,issuer:z.issuer,promoter:z.promoter,revision:z.decisionRevision,eligible:!!z.financial}))}));return res.status(200).json({manager_role:manager,vinculos,unlinked,commercialBranches:data.commercialBranches,commercialAgents:data.commercialAgents,fingerprint:sourceFingerprint(data),policy_writes_ready:data.policy_writes_ready});}
 if(req.method==='POST'&&req.body?.action==='auto-bindings'){
  if(manager!=='Administrador')return res.status(403).json({status:'forbidden'});
  stage='user_bindings';const vinculos=await rpc(process.env,token,'v13_resultados_vinculos_listar');if(!Array.isArray(vinculos))throw Error('bindings');
  const missing=unlinkedSaleUsers(data.ledger,vinculos),assignments=automaticBindingAssignments(data.ledger,vinculos);
  let saved=0;for(const b of assignments){await rpc(process.env,token,'v13_resultados_vinculo_salvar',{p_user_id:b.user_id,p_unidade:b.unidade,p_agente:b.agente,p_ativo:true});saved++;}
  return res.status(200).json({status:'saved',linked:saved,skipped:missing.length-saved});
 }
 stage='commercial_adjustments';data.manager_role=manager;const fingerprint=sourceFingerprint(data);data.fingerprint=fingerprint;
 // Writes are authorized server-side and persisted exclusively in Rotina.
 if(req.method==='POST'&&req.body?.action==='cartucho-save'){
  if(manager!=='Administrador')return res.status(403).json({status:'forbidden'});
  if(!edited.ready)return res.status(503).json({status:'cartucho_migration_required'});
  const b=req.body;if(b.revision!==edited.revision||b.fingerprint!==fingerprint)return res.status(409).json({status:'source_changed'});
  const vinculos=await rpc(process.env,token,'v13_resultados_vinculos_listar');
  const known=[...data.commercialAgents.map(a=>({unit:a.company_id+'|'+a.branch_id,agent:a.agent_name})),...data.ledger.flatMap(x=>[x.issuer,x.promoter].filter(Boolean).map(agent=>({unit:x.unit,agent}))),...vinculos.filter(x=>x.ativo).map(x=>({unit:x.unidade,agent:x.agente}))];
  let clean;try{clean=validateCartucho(req.query.month,b,data.commercialBranches,known);}catch(e){return res.status(400).json({status:'invalid_cartucho',message:e.message});}
  const revision=await writePolicy(process.env,'v13_cartucho_editor_salvar',{p_competencia:dates.from,p_revision:b.revision,p_agents:clean.agents,p_targets:clean.targets,p_actor:profile.user_id});
  return res.status(200).json({status:'saved',revision});
 }

 if(req.method==='POST'&&['sale-decision','captor'].includes(req.body?.action)){
  const b=req.body;if(!data.policy_writes_ready)return res.status(503).json({status:'policy_migration_required',stage:'financial_policy'});
  if(b.fingerprint!==fingerprint)return res.status(409).json({status:'source_changed'});
  if(typeof b.reason!=='string'||!b.reason.trim()||b.reason.trim().length>4000)return res.status(400).json({status:'invalid_reason'});
  if(b.action==='sale-decision'){
   const entry=data.ledger.find(x=>x.id===b.ticket_id);if(!entry)return res.status(404).json({status:'sale_not_found'});if(entry.date<'2026-06-01')return res.status(409).json({status:'historical_read_only'});
   // Preserve the two explicitly approved November exceptions.
   if(entry.date.startsWith('2026-11')&&['26526','26527'].includes(entry.number)&&entry.promoter==='LYARA'&&entry.issuer==='SAMYLLE'&&entry.unitLabel.toUpperCase()==='UNIVERSO - FORTALEZA')return res.status(409).json({status:'protected_exception'});
   let decision;try{decision=decisionFor(entry,b,data.commercialAgents,policy,data.commercialBranches.map(x=>({company_id:x.unit.split('|')[0],id:x.unit.split('|')[1],name:x.name})));}catch{return res.status(400).json({status:'invalid_sale_decision'});}
   const revision=await writePolicy(process.env,'v13_resultados_decisao_servidor',{p_ticket:entry.id,p_competencia:dates.from,p_revision:b.revision,p_mode:decision.mode,p_parts:decision.parts,p_active:decision.active,p_reason:b.reason.trim(),p_actor:profile.user_id});return res.status(200).json({status:'saved',revision});
  }
  if(manager!=='Administrador')return res.status(403).json({status:'forbidden'});
  const norm=x=>String(x??'').trim().toUpperCase(),agent=norm(b.agent),knownUnit=u=>data.commercialBranches.some(x=>x.unit===u);
  const validDate=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  const knownAgent=data.revisao.agentes.some(a=>a.nome===agent&&a.unidade===b.captor_unit)||data.ledger.some(x=>x.promoter===agent&&x.unit===b.sale_unit)||data.policy_captors.some(c=>c.agent===agent&&c.captor_unit===b.captor_unit);
  if(!agent||agent.length>200||!knownUnit(b.sale_unit)||!knownUnit(b.captor_unit)||!knownAgent||typeof b.active!=='boolean'||!validDate(b.starts_on)||(b.ends_on!=null&&(!validDate(b.ends_on)||b.ends_on<b.starts_on)))return res.status(400).json({status:'invalid_captor'});
  const revision=await writePolicy(process.env,'v13_resultados_captador_servidor',{p_sale_unit:b.sale_unit,p_captor_unit:b.captor_unit,p_agent:agent,p_starts_on:b.starts_on,p_ends_on:b.ends_on||null,p_active:b.active,p_reason:b.reason.trim(),p_actor:profile.user_id});return res.status(200).json({status:'saved',revision});
 }

 if(req.method==='POST'&&req.body?.action==='binding'){
 if(manager!=='Administrador')return res.status(403).json({status:'forbidden'});
 const b=req.body;if(typeof b.user_id!=='string'||typeof b.ativo!=='boolean'||(b.ativo&&!(data.revisao.agentes.some(a=>a.unidade===b.unidade&&a.nome===b.agente&&(a.patente||data.policy_captors.some(c=>c.agent===a.nome&&c.captor_unit===a.unidade)))||data.ledger.some(x=>x.unit===b.unidade&&[x.issuer,x.promoter].includes(b.agente)))))return res.status(400).json({status:'invalid_binding'});
 await rpc(process.env,token,'v13_resultados_vinculo_salvar',{p_user_id:b.user_id,p_unidade:b.unidade??null,p_agente:b.agente??null,p_ativo:b.ativo});return res.status(200).json({status:'saved'});
 }
 let history;
 try{history=await rpc(process.env,token,'v13_resultados_concessoes',{p_competencia:dates.from});if(!Array.isArray(history))throw Error('history');}catch{if(req.method==='POST')return res.status(503).json({status:'adjustments_unavailable'});let vinculos=null;if(manager==='Administrador'){try{vinculos=await rpc(process.env,token,'v13_resultados_vinculos_listar')}catch{}}return res.status(200).json({status:'preview_not_official',...data,manager_role:manager,vinculos,adjustments_ready:false});}
 if(req.method==='POST'){
 const b=req.body;if(!b||typeof b!=='object'||Array.isArray(b)||typeof b.agente!=='string'||typeof b.unidade!=='string'||!Number.isSafeInteger(b.revisao)||b.revisao<0||!validateChanges(b.alteracoes)||typeof b.justificativa!=='string'||!b.justificativa.trim()||b.justificativa.trim().length>4000)return res.status(400).json({status:'invalid_adjustment'});
 if(b.fingerprint!==fingerprint)return res.status(409).json({status:'source_changed'});
 const a=data.revisao.agentes.find(x=>x.nome===b.agente&&x.unidade===b.unidade),original=adjustmentOriginal(a);if(!original)return res.status(409).json({status:'automatic_pending'});
 const latest=history.filter(x=>x.agente===b.agente&&x.unidade===b.unidade).reduce((n,x)=>Math.max(n,x.revisao),0);if(latest!==b.revisao)return res.status(409).json({status:'revision_changed'});
 const revision=await rpc(process.env,token,'v13_resultados_concessao_salvar',{p_competencia:dates.from,p_unidade:b.unidade,p_agente:b.agente,p_revisao:b.revisao,p_origem_hash:fingerprint,p_original:original,p_alteracoes:b.alteracoes,p_justificativa:b.justificativa.trim()});
 return res.status(200).json({status:'saved',revision});
 }
 withAdjustments(data,history);let vinculos=null;if(manager==='Administrador'){try{vinculos=await rpc(process.env,token,'v13_resultados_vinculos_listar')}catch{}}return res.status(200).json({status:'preview_not_official',...data,adjustments_ready:true,fingerprint,historia:history,vinculos});
 }catch(e){const code=typeof e?.code==='string'&&/^[0-9A-Z]{5}$/.test(e.code)?e.code:null;return res.status(e?.http===409?409:503).json({status:'validation_unavailable',stage,...(code?{code}:{})})}finally{if(sql)try{await sql.end({timeout:2})}catch{}}
};
