'use strict';
// Only an explicitly authorized cartucho manager may access the aggregate preview.
async function readCartucho(env,token,month,request=fetch){
 const base=new URL(env.ROTINA_SUPABASE_URL);
 if(base.protocol!=='https:'||! /^[a-z0-9-]+\.supabase\.co$/.test(base.hostname)||base.username||base.password||base.port||base.pathname!=='/'||base.search||base.hash)throw Error('config');
 const rpc=async(name,args)=>{const r=await request(base.origin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:env.ROTINA_SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('rpc unavailable');return r.json()};
 const profile=await rpc('v13_cartucho_v2_perfil',{});if(!['Administrador','Performer'].includes(profile))return null;
 const confirmation=await rpc('v13_cartucho_v2_confirmacao',{p_competencia:month});if(!confirmation)return {profile,confirmed:false};
 const cart=await rpc('v13_cartucho_v2_ler',{p_competencia:month,p_revisao:confirmation.revisao});
 if(!cart||cart.competencia!==month||cart.revisao!==confirmation.revisao||!Array.isArray(cart.agentes)||!cart.agentes.length||!Array.isArray(cart.lojas)||!cart.lojas.length)throw Error('invalid confirmed revision');
 return {profile,confirmed:true,revision:cart.revisao,agents:cart.agentes.length,units:cart.lojas.length};
}
// The Rotina RPC is used exclusively as an authorization check, never as a financial source.
async function managerRole(env,token,request=fetch){
 const base=new URL(env.ROTINA_SUPABASE_URL);
 if(base.protocol!=='https:'||! /^[a-z0-9-]+\.supabase\.co$/.test(base.hostname)||base.username||base.password||base.port||base.pathname!=='/'||base.search||base.hash)throw Error('config');
 const r=await request(base.origin+'/rest/v1/rpc/v13_cartucho_v2_perfil',{method:'POST',headers:{apikey:env.ROTINA_SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('profile unavailable');const p=await r.json();return ['Administrador','Performer'].includes(p)?p:null;
}
function period(month){if(typeof month!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))throw Error('invalid month');const [y,m]=month.split('-').map(Number);return {from:month+'-01',to:month+'-'+new Date(Date.UTC(y,m,0)).getUTCDate()};}
function businessToday(now=new Date()){return new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);}
function commercialPeriod(month,now=new Date()){const p=period(month),today=businessToday(now);if(month===today.slice(0,7))p.to=today;return p;}
module.exports={businessToday,commercialPeriod,readCartucho,managerRole,period};
