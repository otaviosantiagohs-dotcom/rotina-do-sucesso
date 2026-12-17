'use strict';
const {serverKey}=require('./rotina-server.cjs');
const {summarizeCartucho}=require('./cartucho-comercial.cjs');
const {cents}=require('./finance-v13.cjs');
async function readCartuchoOverride(env,month,request=fetch){
 let key;try{key=serverKey(env);}catch(e){if(e.code==='ROTINA_SECRET_MISSING')return {ready:false,revision:0};throw e;}
 const headers={apikey:key,'Content-Type':'application/json'};
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 const r=await request(new URL(env.ROTINA_SUPABASE_URL).origin+'/rest/v1/rpc/v13_cartucho_editor_ler',{method:'POST',headers,body:JSON.stringify({p_competencia:month+'-01'}),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(r.status===404)return {ready:false,revision:0};
 if(!r.ok)throw Error('cartucho Rotina indisponível');
 const x=await r.json();if(!x||!Number.isSafeInteger(x.revision)||x.revision<0||(x.revision>0&&(!Array.isArray(x.agents)||!Array.isArray(x.targets))))throw Error('cartucho Rotina inválido');
 return {...x,ready:true};
}
function validateCartucho(month,body,branches,known){
 if(!Array.isArray(body.targets)||!Array.isArray(body.agents)||body.targets.length>1000||body.agents.length>10000)throw Error('Cartucho inválido');
 const [year,m]=month.split('-').map(Number),key=x=>x.company_id+'|'+x.branch_id;
 const units=new Set(branches.map(x=>x.unit)),identity=new Set(known.map(x=>x.unit+'|'+String(x.agent).trim().toUpperCase()));
 const parseUnit=r=>{if(!r||!units.has(r.unit))throw Error('Unidade desconhecida');const [company_id,branch_id]=r.unit.split('|');return {company_id,branch_id,year,month:m};};
 const targets=body.targets.map(r=>{const target_value=String(r.target_value);if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(target_value)||cents(target_value)<0n)throw Error('Meta inválida');return {...parseUnit(r),target_value};});
 const agents=body.agents.map(r=>{
  const agent_name=String(r.agent_name||'').trim().toUpperCase(),meta_percentual=String(r.meta_percentual);
  if(!identity.has(r.unit+'|'+agent_name))throw Error('Agente Wintour não identificado: '+agent_name);
  if(!/^\d{1,3}(?:\.\d{1,8})?$/.test(meta_percentual)||Number(meta_percentual)>100)throw Error('Percentual inválido');
  const dias_ferias=Number(r.dias_ferias),patente=String(r.patente||'').toUpperCase(),data_inicio_tenente=r.data_inicio_tenente||null,valida_crm=r.valida_crm,observacao=String(r.observacao||'');
  if(!['TENENTE','ASPIRANTE'].includes(patente)||typeof valida_crm!=='boolean'||!Number.isInteger(dias_ferias)||dias_ferias<0||dias_ferias>new Date(Date.UTC(year,m,0)).getUTCDate()||observacao.length>1000)throw Error('Patente, férias, CRM ou observação inválida');
  if(data_inicio_tenente!==null&&(!/^20\d\d-\d\d-\d\d$/.test(data_inicio_tenente)||Number.isNaN(Date.parse(data_inicio_tenente))||new Date(data_inicio_tenente).toISOString().slice(0,10)!==data_inicio_tenente))throw Error('Data de início inválida');
  return {...parseUnit(r),agent_name,meta_percentual,dias_ferias,patente,data_inicio_tenente,valida_crm,observacao};
 });
 const summary=summarizeCartucho(month,agents,targets);
 if(summary.lojas_percentual_acima_100||Object.values(summary.issues).some(Boolean))throw Error('Distribuição inválida. Confira metas das lojas, duplicidades, férias e percentuais.');
 const allocation=new Map();for(const a of agents){const n=(allocation.get(key(a))||0)+Number(a.meta_percentual);if(n>100.00000001)throw Error('Distribuição superior a 100%');allocation.set(key(a),n);}
 return {agents,targets,summary};
}
module.exports={readCartuchoOverride,validateCartucho};
