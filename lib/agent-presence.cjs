'use strict';
const {serverKey}=require('./rotina-server.cjs');
const norm=x=>String(x??'').trim().toUpperCase();
async function readAgentHomes(env,request=fetch){
 const key=serverKey(env),url=new URL(env.ROTINA_SUPABASE_URL);
 const headers={apikey:key,'Content-Type':'application/json'};
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 const res=await request(url.origin+'/rest/v1/rpc/v13_resultados_origens_servidor',{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!res.ok)throw Error('agent origins unavailable');
 const result=await res.json();if(!Array.isArray(result))throw Error('invalid agent origins');
 return result;
}
// An approved binding has precedence over a period's commercial cartucho.
// Never infer a home from the store where a transaction happened.
function agentPresence(agents,homes,cartucho,own){
 const index=(rows,read)=>{const map=new Map();for(const row of rows){const [agent,unit]=read(row);if(!norm(agent)||!unit)continue;if(!map.has(norm(agent)))map.set(norm(agent),new Set());map.get(norm(agent)).add(unit);}return map;};
 const registered=index([...homes,{agente:own.agent,unidade:own.unit}],x=>[x.agente,x.unidade]);
 const commercial=index(cartucho,x=>[x.agent_name,x.company_id+'|'+x.branch_id]);
 return agents.map(a=>{
  const strict=registered.get(norm(a.nome)),fallback=commercial.get(norm(a.nome));
  const units=strict?.size?strict:fallback;
  return {...a,agent_presence:!units?.size?'unknown':units.has(a.unidade)?'local':'external',agent_presence_source:strict?.size?'binding':fallback?.size?'cartucho':null};
 });
}
// A recognized external seller can appear in local transactions while the
// financial allocation belongs to another unit. Show the local sale count,
// never copy that person's outside financial/target amounts into this view.
function withExternalTransactions(agents,ledger,shop,homes,cartucho,own){
 const enriched=agentPresence(agents,homes,cartucho,own);
 if(!shop)return enriched;
 const existing=new Set(enriched.map(a=>norm(a.nome))),candidates=new Map();
 for(const x of ledger){
  if(x.unit!==shop.unidade||!x.counted)continue;
  for(const n of new Set([x.issuer,x.promoter].map(norm).filter(Boolean))){
   if(existing.has(n))continue;
   if(!candidates.has(n))candidates.set(n,new Set());
   candidates.get(n).add(x.id);
  }
 }
 const extra=agentPresence([...candidates].map(([nome,ids])=>({nome,unidade:shop.unidade,loja:shop.loja,vendas_comerciais:ids.size,external_transactions_only:true,meta:null,meta_proporcional_simulada:null,faixa_simulada:null,premiacao_parcial_simulada:null,premiacao_com_over_simulada:null,base_premiacao:null,lucro_liquido:null,over_plus:null,over_ag:null})),homes,cartucho,own).filter(x=>x.agent_presence==='external');
 return [...enriched,...extra].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
}
module.exports={readAgentHomes,agentPresence,withExternalTransactions};
