'use strict';
const {hash,round,cents}=require('./finance-v13.cjs');
const key=r=>[r.company_id,r.branch_id].join('|');
const agentKey=r=>key(r)+'|'+String(r.agent_name??'').trim().toUpperCase();
const sortRows=(rows,keyFn)=>[...rows].sort((a,b)=>keyFn(a).localeCompare(keyFn(b)));
const validMonth=m=>/^20\d\d-(0[1-9]|1[0-2])$/.test(m);
function percent(v){const s=String(v??'');if(!/^\d+(?:\.\d{1,8})?$/.test(s))throw Error('invalid percent');const [a,b='']=s.split('.');const n=BigInt(a)*100000000n+BigInt(b.padEnd(8,'0'));if(n>10000000000n)throw Error('invalid percent');return n;}
function summarizeCartucho(month,agents,targets){
 if(!validMonth(month)||!Array.isArray(agents)||!Array.isArray(targets))throw Error('invalid cartucho');
 const [y,m]=month.split('-').map(Number),days=new Date(Date.UTC(y,m,0)).getUTCDate();
 const issues={},bump=k=>issues[k]=(issues[k]||0)+1,tm=new Map(),seen=new Set(),allocation=new Map();let total=0n,nominal=0n,proportional=0n,zero=0;
 for(const t of sortRows(targets,key)){if(t.year!==y||t.month!==m||!t.company_id||!t.branch_id||tm.has(key(t)))throw Error('invalid or duplicate target');const v=cents(t.target_value);if(v<0n)throw Error('negative target');tm.set(key(t),v);total+=v;}
 for(const a of sortRows(agents,agentKey)){if(a.year!==y||a.month!==m||!a.company_id||!a.branch_id||!String(a.agent_name??'').trim()||seen.has(agentKey(a)))throw Error('invalid or duplicate agent');seen.add(agentKey(a));const p=percent(a.meta_percentual);if(p===0n)zero++;if(!['TENENTE','ASPIRANTE'].includes(a.patente))bump('patente_invalida');if(typeof a.valida_crm!=='boolean')bump('crm_nao_informado');if(!Object.hasOwn(a,'data_inicio_tenente'))bump('data_tenente_nao_exportada');else if(a.data_inicio_tenente!==null&&(typeof a.data_inicio_tenente!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(a.data_inicio_tenente)))bump('data_tenente_invalida');if(!Number.isInteger(a.dias_ferias)||a.dias_ferias<0||a.dias_ferias>days){bump('ferias_invalidas');continue;}if(!tm.has(key(a))){bump('sem_meta_loja');continue;}allocation.set(key(a),(allocation.get(key(a))||0n)+p);const target=round(tm.get(key(a))*p,10000000000n);nominal+=target;proportional+=round(tm.get(key(a))*p*BigInt(days-a.dias_ferias),10000000000n*BigInt(days));}
 const crm={validado:agents.filter(a=>a.valida_crm===true).length,nao_validado:agents.filter(a=>a.valida_crm===false).length,ausente:agents.filter(a=>typeof a.valida_crm!=='boolean').length};
 const patentes={tenentes:agents.filter(a=>a.patente==='TENENTE').length,aspirantes:agents.filter(a=>a.patente==='ASPIRANTE').length};
 const over=[...allocation].filter(([k,p])=>tm.get(k)>0n&&p>10000000000n).length;
 const under=[...tm].filter(([k,v])=>v>0n&&(allocation.get(k)||0n)<10000000000n).length;
 return {source:'Comercial.public.apuracao_cartucho_agentes + public.targets',competencia:month,agents:agents.length,units:targets.length,zero_percent:zero,meta_lojas_centavos:String(total),meta_individual_nominal_centavos:String(nominal),meta_individual_proporcional_simulada_centavos:String(proportional),lojas_percentual_acima_100:over,lojas_percentual_abaixo_100:under,issues,crm,patentes,datas_promocao_preenchidas:agents.filter(a=>typeof a.data_inicio_tenente==='string'&&a.data_inicio_tenente.length>0).length,revision:hash([month,sortRows(agents,agentKey),sortRows(targets,key)]),official:false};
}
async function loadCommercialCartucho(tx,month){if(!validMonth(month))throw Error('invalid month');const [year,m]=month.split('-').map(Number);const agents=await tx`select id,company_id,branch_id,year,month,agent_name,dias_ferias,patente,data_inicio_tenente::text,valida_crm,observacao,meta_percentual::text,updated_at::text from public.apuracao_cartucho_agentes where year=${year} and month=${m} order by company_id,branch_id,agent_name,id`;const targets=await tx`select id,company_id,branch_id,year,month,target_value::text,updated_at::text from public.targets where year=${year} and month=${m} order by company_id,branch_id,id`;return {agents,targets,summary:summarizeCartucho(month,agents,targets)};}
async function readCommercialCartucho(tx,month){return (await loadCommercialCartucho(tx,month)).summary;}
module.exports={summarizeCartucho,readCommercialCartucho,loadCommercialCartucho};
