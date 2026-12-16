'use strict';
// Configuration is explicit and effective-dated. No inference from username,
// seller flag, rank or a coincidentally similar branch name.
const {hash}=require('./finance-v13.cjs');
const norm=x=>String(x??'').trim().toUpperCase();
const ymd=x=>typeof x==='string'&&/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x);
const unit=x=>typeof x==='string'&&x.split('|').length===2&&x.split('|').every(Boolean);
function resolvePolicy(row,agents,policy={}){
 const u=row.company_id+'|'+row.branch_id,p=norm(row.promoter),e=norm(row.issuer),date=row.issue_date.slice(0,10);
 const known=(u,n)=>agents.some(a=>a.company_id+'|'+a.branch_id===u&&norm(a.agent_name)===n);
 const split=(policy.splits||[]).filter(x=>String(x.ticket_id)===String(row.ticket_id)&&x.active!==false);
 if(split.length>1)throw Error('rateio duplicado');
 if(split.length){const s=split[0];const parts=s.parts; if(s.mode!=='Rateio Personalizado'&&s.mode!=='Regra dos 30 Dias'&&s.mode!=='Captação')throw Error('modalidade inválida');
  if(!Array.isArray(parts)||parts.length!==2||p===e||new Set(parts.map(a=>norm(a.agent))).size!==2||!parts.some(a=>norm(a.agent)===p)||!parts.some(a=>norm(a.agent)===e)||parts.some(a=>!unit(a.unit)||!known(a.unit,norm(a.agent))||!Number.isSafeInteger(a.bps)||a.bps<0||a.bps>10000))throw Error('participantes não conciliados');
  const bps=n=>parts.find(a=>norm(a.agent)===n).bps;
  if(s.mode==='Captação'&&(bps(p)!==1500||bps(e)!==1500))throw Error('captação inválida');
  if(s.mode==='Regra dos 30 Dias'&&![bps(p),bps(e)].sort((a,b)=>a-b).every((v,i)=>v===[500,2500][i]))throw Error('regra dos 30 dias inválida');
  return {mode:s.mode,parts:parts.map(a=>({agent:norm(a.agent),unit:a.unit,bps:a.bps})),explicit:true};
 }
 if(p===e)return null;
 const matches=(policy.captors||[]).filter(c=>c.active!==false&&c.sale_unit===u&&norm(c.agent)===p&&ymd(c.starts_on)&&c.starts_on<=date&&(!c.ends_on||ymd(c.ends_on)&&date<=c.ends_on));
 if(matches.length>1)throw Error('vínculo de captador ambíguo');
 if(!matches.length)return null;
 const c=matches[0];if(!unit(c.captor_unit)||!known(c.captor_unit,p)||!known(u,e))return null;
 return {mode:'Captação',parts:[{agent:p,unit:c.captor_unit,bps:1500},{agent:e,unit:u,bps:1500}],explicit:false};
}
async function readPolicy(env,month,request=fetch){
 const key=env.SUPABASE_SECRET_KEY;if(!key)return {ready:false,captors:[],splits:[],revision:null};
 const url=new URL(env.ROTINA_SUPABASE_URL);if(url.protocol!=='https:'||! /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)||url.pathname!=='/'||url.search||url.hash||url.username||url.password||url.port)throw Error('config');
 const headers={apikey:key,'Content-Type':'application/json'};if(!key.startsWith('sb_secret_')){try{if(JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='service_role')throw Error();}catch{throw Error('invalid server credential');}headers.Authorization='Bearer '+key;}
 const res=await request(url.origin+'/rest/v1/rpc/v13_resultados_politica_servidor',{method:'POST',headers,body:JSON.stringify({p_competencia:month+'-01'}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!res.ok){if(res.status===404)return {ready:false,captors:[],splits:[],revision:null};throw Error('financial policy unavailable');}const p=await res.json();if(!p||!Array.isArray(p.captors)||!Array.isArray(p.splits))throw Error('invalid policy response');return {...p,ready:true,revision:hash([p.captors,p.splits])};
}
module.exports={resolvePolicy,readPolicy};
