'use strict';
// Configuration is explicit and effective-dated. No inference from username,
// seller flag, rank or a coincidentally similar branch name.
const {hash}=require('./finance-v13.cjs');
const {serverKey}=require('./rotina-server.cjs');
const norm=x=>String(x??'').trim().toUpperCase();
const ymd=x=>typeof x==='string'&&/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x);
const unit=x=>typeof x==='string'&&x.split('|').length===2&&x.split('|').every(Boolean);
function resolvePolicy(row,agents,policy={}){
 const u=row.company_id+'|'+row.branch_id,p=norm(row.promoter),e=norm(row.issuer),date=row.issue_date.slice(0,10);
 const known=(u,n)=>agents.some(a=>a.company_id+'|'+a.branch_id===u&&norm(a.agent_name)===n);
 const split=(policy.splits||[]).filter(x=>String(x.ticket_id)===String(row.ticket_id)&&x.active!==false);
 if(split.length>1)throw Error('rateio duplicado');
 if(split.length){const s=split[0];const parts=s.parts;
 if(s.mode==='Intercâmbio'){
  const a=parts?.[0];if(p!==e||!Array.isArray(parts)||parts.length!==1||!a||norm(a.agent)!==e||!known(a.unit,e)||a.unit===u||a.bps!==10000||![0,5000,10000].includes(a.homeGoalBps))throw Error('intercâmbio inválido');
  return {mode:s.mode,parts:[{agent:e,unit:a.unit,bps:10000,homeGoalBps:a.homeGoalBps}],explicit:true};
 }
 if(s.mode==='Venda Própria'){if(!Array.isArray(parts)||parts.length!==1||norm(parts[0].agent)!==e||parts[0].unit!==u||(!known(u,e)&&!(p===e&&e&&!agents.some(a=>norm(a.agent_name)===e&&a.company_id+'|'+a.branch_id!==u)))||parts[0].bps!==10000)throw Error('venda própria inválida');return {mode:s.mode,parts:parts.map(a=>({agent:norm(a.agent),unit:a.unit,bps:10000})),explicit:true};}
  if(s.mode!=='Rateio Personalizado'&&s.mode!=='Regra dos 30 Dias'&&s.mode!=='Captação')throw Error('modalidade inválida');
  if(!Array.isArray(parts)||parts.length!==2||p===e||new Set(parts.map(a=>norm(a.agent))).size!==2||!parts.some(a=>norm(a.agent)===p)||!parts.some(a=>norm(a.agent)===e)||parts.some(a=>!unit(a.unit)||(!known(a.unit,norm(a.agent))&&!(s.mode==='Captação'&&norm(a.agent)===e&&a.unit===u)&&!(s.mode==='Captação'&&norm(a.agent)===p&&([matchingCaptor(row,policy)].some(c=>c&&c.active!==false&&c.captor_unit===a.unit)||policy.oneTimeCapture?.agent===p&&policy.oneTimeCapture?.unit===a.unit)))||!Number.isSafeInteger(a.bps)||a.bps<0||a.bps>10000))throw Error('participantes não conciliados');
  const bps=n=>parts.find(a=>norm(a.agent)===n).bps;
  if(s.mode==='Captação'&&(bps(p)!==1500||bps(e)!==1500))throw Error('captação inválida');
  if(parts.reduce((n,a)=>n+a.bps,0)<=0||parts.reduce((n,a)=>n+a.bps,0)>10000)throw Error('total de rateio inválido');
  if(s.mode==='Regra dos 30 Dias'&&![bps(p),bps(e)].sort((a,b)=>a-b).every((v,i)=>v===[500,2500][i]))throw Error('regra dos 30 dias inválida');
  return {mode:s.mode,parts:parts.map(a=>({agent:norm(a.agent),unit:a.unit,bps:a.bps})),explicit:true};
 }
 if(p===e)return null;
 const c=matchingCaptor(row,policy);if(!c||!ymd(c.starts_on)||(c.ends_on&&!ymd(c.ends_on)))return null;if(c.active===false||!unit(c.captor_unit)||!e||(!known(u,e)&&agents.some(a=>norm(a.agent_name)===e&&a.company_id+'|'+a.branch_id!==u)))return null;
 // Approved captor identity may exist before the monthly cartucho. It is not an access grant.
 return {mode:'Captação',parts:[{agent:p,unit:c.captor_unit,bps:1500},{agent:e,unit:u,bps:1500}],explicit:false};
}
async function readPolicy(env,month,request=fetch){
 let key;try{key=serverKey(env);}catch(e){if(e.code==='ROTINA_SECRET_MISSING')return {ready:false,captors:[],splits:[],revision:null};throw e;}
 const url=new URL(env.ROTINA_SUPABASE_URL);if(url.protocol!=='https:'||! /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)||url.pathname!=='/'||url.search||url.hash||url.username||url.password||url.port)throw Error('config');
 const headers={apikey:key,'Content-Type':'application/json'};if(!key.startsWith('sb_secret_')){try{if(JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='service_role')throw Error();}catch{throw Error('invalid server credential');}headers.Authorization='Bearer '+key;}
 const res=await request(url.origin+'/rest/v1/rpc/v13_resultados_politica_servidor',{method:'POST',headers,body:JSON.stringify({p_competencia:month+'-01'}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!res.ok){if(res.status===404)return {ready:false,captors:[],splits:[],revision:null};throw Error('financial policy unavailable');}const p=await res.json();if(!p||!Array.isArray(p.captors)||!Array.isArray(p.splits))throw Error('invalid policy response');return {...p,ready:true,revision:hash([p.captors,p.splits])};
}
function initialCaptors(){return [];}
function completePolicy(policy){return {...policy,initialCaptors:[]};}
function matchingCaptor(row,policy){const u=row.company_id+'|'+row.branch_id,p=norm(row.promoter),date=row.issue_date.slice(0,10);const match=c=>c.sale_unit===u&&norm(c.agent)===p&&c.starts_on<=date&&(!c.ends_on||date<=c.ends_on);const explicit=(policy.captors||[]).filter(match);const manual=explicit.filter(c=>c.source!=='profile'),profiles=explicit.filter(c=>c.source==='profile');const latest=xs=>{if(xs.length>1&&!xs.every(x=>Number.isSafeInteger(x.revision)))throw Error('vínculo de captador ambíguo');return [...xs].sort((a,b)=>(b.revision||0)-(a.revision||0))[0]};return latest(manual)||latest(profiles)||(policy.initialCaptors||[]).find(match)||null;}
async function writePolicy(env,fn,args,request=fetch){
 if(!['v13_resultados_decisao_servidor','v13_resultados_captador_servidor','v13_cartucho_editor_salvar'].includes(fn))throw Error('RPC inválida');
 const key=serverKey(env),url=new URL(env.ROTINA_SUPABASE_URL);if(url.protocol!=='https:'||! /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)||url.pathname!=='/'||url.search||url.hash||url.username||url.password||url.port)throw Error('config');
 const headers={apikey:key,'Content-Type':'application/json'};if(!key.startsWith('sb_secret_')){try{if(JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='service_role')throw Error();}catch{throw Error('invalid server credential');}headers.Authorization='Bearer '+key;}
 const res=await request(url.origin+'/rest/v1/rpc/'+fn,{method:'POST',headers,body:JSON.stringify(args),signal:AbortSignal.timeout(10000),redirect:'error'});if(!res.ok){const e=Error('Não foi possível persistir a decisão');const detail=await res.json().catch(()=>({}));e.http=detail.code==='40001'?409:503;throw e;}return res.json();
}
// Validate decisions against the live ledger, not the client-provided sale identity.
function decisionFor(entry,body,agents,policy,branches){
 if(!entry?.financial||typeof body.mode!=='string'||!Number.isSafeInteger(body.revision)||body.revision<0||body.revision!==entry.decisionRevision||typeof body.reason!=='string'||!body.reason.trim()||body.reason.trim().length>4000)throw Error('decisão inválida');
 if(body.revoke===true){if(!body.revision||(!entry.approved&&!entry.issues?.includes('policy_review_required')))throw Error('sem decisão para revogar');return {mode:'Venda Própria',parts:[{agent:entry.issuer,unit:entry.unit,bps:10000}],active:false};}
 const row={ticket_id:entry.id,company_id:entry.company,branch_id:entry.unit.split('|')[1],issue_date:entry.date,issuer:entry.issuer,promoter:entry.promoter};
 const parts=body.mode==='Intercâmbio'?[{agent:entry.issuer,unit:body.issuerUnit,bps:10000,homeGoalBps:body.homeGoalBps}]:body.mode==='Venda Própria'?[{agent:entry.issuer,unit:body.issuerUnit||entry.unit,bps:10000}]:[{agent:entry.promoter,unit:body.promoterUnit,bps:body.promoterBps},{agent:entry.issuer,unit:body.issuerUnit,bps:body.issuerBps}];
 const config={...policy,splits:[{ticket_id:entry.id,mode:body.mode,parts}]};
 if(body.mode==='Captação'){
  const exists=u=>branches.some(b=>b.company_id+'|'+b.id===u);
  if(!entry.promoter||!exists(body.promoterUnit)||!exists(body.issuerUnit))throw Error('unidade de captação inválida');
  // One-sale approval only: this never creates a lasting Captador registration.
  config.oneTimeCapture={agent:norm(entry.promoter),unit:body.promoterUnit};
 }
 const configuration=completePolicy(config,branches);return {...resolvePolicy(row,agents,configuration),active:true};
}
module.exports={resolvePolicy,readPolicy,initialCaptors,completePolicy,matchingCaptor,writePolicy,decisionFor};
