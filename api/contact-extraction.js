'use strict';
const {verifySession}=require('./commercial-status');
const {managerRole}=require('../lib/homologation.cjs');
const {rpc}=require('../lib/commercial-access.cjs');
const contact=require('../lib/contact-extraction.cjs');
const {validatePeriod}=require('../lib/commercial-pages.cjs');
// POST keeps criteria out of URL logs; no client-supplied contact snapshot is trusted by this endpoint.
function handler(deps={verifySession,managerRole,rpc,open:dsn=>require('postgres')(dsn.url,dsn.options)}){return async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST')return res.status(405).json({status:'method_not_allowed'});
 const token=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization||'')?.[1];if(!token)return res.status(401).json({status:'unauthorized'});
 const b=req.body,action=b?.action;
 if(!['catalog','sources','list','save','plans','detail','done'].includes(action))return res.status(400).json({status:'invalid_action'});
 let f,chosen;
 try{if(['sources','list','save'].includes(action))f=contact.filter(b,action!=='sources');if(action==='list'&&(typeof b.after!=='string'||b.after.length>1000))throw Error();if(action==='save'){chosen=contact.selection(b.selection);validatePeriod(b.actionDate,b.actionDate);if(!contact.UUID.test(b.requestId)||!contact.UUID.test(b.responsibleUnitId)||!contact.UUID.test(b.agentId)||typeof b.title!=='string'||!b.title.trim()||b.title.trim().length>180)throw Error();}if(['detail','done'].includes(action)&&!contact.UUID.test(b.id))throw Error();if(action==='detail'&&(!Number.isSafeInteger(b.offset)||b.offset<0))throw Error();}catch{return res.status(400).json({status:'invalid_filters'});}
 let sql,stage='session';
 try{
  const p=await deps.verifySession(token);if(!p)return res.status(401).json({status:'unauthorized'});
  const call=(fn,args)=>deps.rpc(process.env,token,fn,args);
  if(action==='plans')return res.status(200).json({plans:await call('v13_contact_plans_list',{})});
  if(action==='detail')return res.status(200).json(await call('v13_contact_plan_detail',{p_id:b.id,p_offset:b.offset}));
  if(action==='done')return res.status(200).json({ok:await call('v13_contact_plan_done',{p_id:b.id})});
  stage='authorization';if(p.role!=='performance'||!await deps.managerRole(process.env,token))return res.status(403).json({status:'forbidden'});
  stage='commercial_connection';const dsn=process.env.COMERCIAL_DATABASE_URL,u=new URL(dsn);if(u.protocol!=='postgresql:'||!u.username.startsWith('portal_comercial.')||!u.hostname.endsWith('.pooler.supabase.com')||u.pathname!=='/postgres'||!u.password||u.search||u.hash)throw Error('connection_config');
  sql=deps.open({url:dsn,options:{ssl:{rejectUnauthorized:true,servername:u.hostname,...(process.env.SUPABASE_CA_PEM?{ca:process.env.SUPABASE_CA_PEM}:{})},max:1,prepare:false,connect_timeout:10}});
  const out=await sql.begin('isolation level repeatable read read only',async tx=>{
   await tx`set local statement_timeout='45s'`;
   const [role]=await tx`select current_user as name,current_setting('transaction_read_only') as readonly`;if(role.name!=='portal_comercial'||role.readonly!=='on')throw Error('connection_role');
   if(action==='catalog')return {units:await contact.catalog(tx)};
   if(action==='sources')return {agents:await contact.sources(tx,f)};
   stage='contact_columns';const cols=await contact.columns(tx);stage='contact_read';
   if(action==='list'){const rows=await contact.page(tx,f,cols,b.after);return {rows,next:rows.length===500?rows.at(-1).clientId:null};}
   return {rows:contact.selectedContacts(await contact.all(tx,f,cols),chosen)};
  });
  if(action!=='save')return res.status(200).json(out);
  if(!out.rows.length)return res.status(409).json({status:'no_contacts'});
  stage='calendar_save';const result=await call('v13_contact_plan_create',{p_request:b.requestId,p_title:b.title.trim(),p_due:b.actionDate,p_unit:b.responsibleUnitId,p_assignee:b.agentId,p_filters:{...f,selectedCount:chosen.length},p_contacts:out.rows});
  return res.status(200).json({plan:result});
 }catch(e){const msg=String(e?.message||'');const schema=/^Fonte Comercial de contatos incompleta\.$|^Campo (nome|nascimento) da fonte de contatos não confirmado\.$/.test(msg);if(e?.http===409)return res.status(409).json({status:'selection_changed'});return res.status(e?.http===403?403:503).json({status:schema?'contact_schema_unconfirmed':e?.http===404?'plan_not_found':'integration_unavailable',stage,...(/^[0-9A-Z]{5}$/.test(e?.code||'')?{code:e.code}:{}),...(schema?{message:msg}:{})});}
 finally{if(sql)try{await sql.end({timeout:2})}catch{}}
};}
module.exports=handler();module.exports.handler=handler;
