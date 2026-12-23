'use strict';
const {createHash}=require('node:crypto');
const {commercialEligibility}=require('./sale-eligibility.cjs');
const APPROVED_POLICY=Object.freeze({alreadyBRL:Object.freeze(['USD']),missingAsZero:true});
const REQUIRED=['taxa_du','taxa_cartao_du','comissao_ag','comissao_mp'];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// All arithmetic uses integer cents. Reject ambiguous grouping and unsupported precision.
function cents(value){if(typeof value!=='string'&&!Number.isSafeInteger(value))throw Error('invalid monetary value');const s=String(value).trim();if(!/^-?\d+(?:[.,]\d{1,2})?$/.test(s))throw Error('invalid monetary value');const neg=s.startsWith('-');const [a,b='']=s.replace(/^-/, '').replace(',','.').split('.');return (neg?-1n:1n)*(BigInt(a)*100n+BigInt(b.padEnd(2,'0')));}
function round(n,d){if(d<=0n)throw Error('invalid denominator');return n<0n?-round(-n,d):(n*2n+d)/(2n*d);}
function components(items,{missingAsZero=false}={}){if(!Array.isArray(items))throw Error('invalid components');const totals=new Map();for(const item of items){if(!item||typeof item.codigo!=='string')throw Error('invalid component');if(!REQUIRED.includes(item.codigo)&&!['over_ag','over_emissor','tarifa'].includes(item.codigo))continue;const v=cents(item.valor);totals.set(item.codigo,(totals.get(item.codigo)||0n)+v);}const missing=REQUIRED.filter(k=>!totals.has(k));if(missing.length&&!missingAsZero)return {missing};const get=k=>totals.get(k)??0n;const du=get('taxa_du')-get('taxa_cartao_du'),com=get('comissao_ag'),mp=get('comissao_mp');const base=du+com-mp;return {missing,du,com,mp,base,meta:round(base*70n,100n),overAg:totals.get('over_ag')??(missingAsZero?0n:null),overEmissor:totals.get('over_emissor')??(missingAsZero?0n:null),tarifa:totals.get('tarifa')??(missingAsZero?0n:null)};}
// An explicit policy is required for non-BRL. Never use an exchange rate guess.
function normalize(row,policy=APPROVED_POLICY){if(typeof row.ticket_id!=='string'||!row.ticket_id)throw Error('invalid id');const issues=[];if(row.moeda!=='BRL'&&!(policy.alreadyBRL||[]).includes(row.moeda))issues.push('currency_unconfirmed');let f;try{f=components(row.componentes_json,{missingAsZero:policy.missingAsZero===true});if(f.missing.length&&!policy.missingAsZero)issues.push('missing_components');}catch{issues.push('invalid_components');}const exclusion=commercialEligibility(row.status,row.commercial_agent??row.promotor);if(exclusion)issues.push(exclusion);if(!row.empresa_id||!row.loja_id||!row.emissor||!(row.promotor||row.commercial_agent))issues.push('missing_identity');return {id:row.ticket_id,counted:!exclusion,issues,financial:issues.length?null:f,sourceHash:hash([row.ticket_id,row.empresa_id,row.loja_id,row.data_venda,row.status,row.status_contabil,row.moeda,row.emissor,row.promotor,row.fornecedor,Array.isArray(row.componentes_json)?row.componentes_json.map(i=>[i?.codigo,i?.valor]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))):null])};}
// Historical source values are never recomputed using the new policy.
const HISTORICAL_CUTOFF='2026-12-01';
const historical=date=>typeof date==='string'&&date.slice(0,10)<HISTORICAL_CUTOFF;
// Imported monetary values: absent is not zero. Never apply a new rate to closed sales.
function sourceAmounts(row,items){
 const amount=v=>{try{return v==null||String(v).trim()===''?null:cents(String(v));}catch{return null;}};
 const component=code=>{const xs=items.filter(x=>x.codigo===code);if(!xs.length)return null;const vs=xs.map(x=>amount(x.valor));return vs.some(v=>v===null)?null:vs.reduce((n,v)=>n+v,0n);};
 const promoter=component('comissao_promotor'),issuer=component('comissao_emissor');
 return {net:amount(row.net_profit),promoter,issuer,prem:promoter===null&&issuer===null?null:(promoter??0n)+(issuer??0n)};
}
function normalizeSale(row,items){
 const args={ticket_id:row.ticket_id,empresa_id:row.company_id,loja_id:row.branch_id,data_venda:row.issue_date,status:row.status_code,commercial_agent:row.commercial_agent,status_contabil:row.accounting_status,moeda:row.currency,emissor:row.issuer,promotor:row.promoter,fornecedor:row.supplier,componentes_json:items};
 const v=normalize(args),source=sourceAmounts(row,items);
 v.source=source;
 v.sourceHash=hash([v.sourceHash,row.net_profit??null,items.filter(x=>['comissao_promotor','comissao_emissor'].includes(x.codigo))]);
 if(!historical(row.issue_date)){
  if(row.components_source_unavailable&&v.counted){v.financial=null;v.issues.push('components_source_unavailable');v.sourceHash=hash([v.sourceHash,'financial_components_unavailable']);}
  if(!v.financial&&v.counted&&source.net!==null&&row.company_id&&row.branch_id&&!v.issues.includes('currency_unconfirmed')){
   // Direct net remains usable even if the underlying component projection is unavailable.
   let f;try{f=components(items,{missingAsZero:true});}catch{f=components([],{missingAsZero:true});}
   v.financial={...f,base:0n,meta:0n,sourceOnly:true};
  }
  if(v.financial)Object.assign(v.financial,{sourceNet:source.net,sourcePrem:source.prem});
  return v;
 }
 const issues=v.issues.filter(i=>i!=='invalid_components'&&i!=='missing_components'&&!(i==='missing_identity'&&row.company_id&&row.branch_id&&(row.promoter||row.issuer)));
 let f;try{f=components(items,{missingAsZero:true});}catch{f=components([],{missingAsZero:true});if(source.net===null)issues.push('invalid_components');}
 const net=source.net??(f&&!row.components_source_unavailable&&source.prem!==null&&!f.missing.length?f.base-source.prem:null);
 // Before June the established imported regime did not publish a goal. From June onward use the existing 70% goal base, without recalculating the imported commission.
 const basis=net!==null&&source.prem!==null?net+source.prem:null;
 const goal=row.issue_date.slice(0,10)>='2026-06-01'&&basis!==null?round(basis*70n,100n):0n;
 const missing=[];if(net===null)missing.push('historical_net_profit_missing');if(source.prem===null)missing.push('historical_commission_missing');
 return {id:v.id,counted:v.counted,issues:[...issues,...missing],historical:true,sourceHash:v.sourceHash,financial:issues.length?null:{...f,base:net??0n,meta:goal,historical:true,missingNet:net===null,originalPrem:source.prem,sourcePromoter:source.promoter,sourceIssuer:source.issuer,historicalGoal:row.issue_date.slice(0,10)>='2026-06-01'&&basis!==null}};
}
function rate(meta,target,patent,crm){if(!['tenente','aspirante'].includes(patent)||!['sim','nao'].includes(crm))throw Error('unconfirmed cartucho');if(patent==='aspirante')return 20;if(typeof target!=='bigint'||target<=0n||typeof meta!=='bigint')throw Error('unconfirmed target');const v=meta*100n;const r=v<71n*target?20:v<81n*target?25:v<91n*target?28:v<101n*target?30:v<111n*target?32:v<=120n*target?33:35;return crm==='nao'?Math.min(r,30):r;}
// Splits require explicit approved participants/units and percentage (basis points).
function allocate(base,parts){if(typeof base!=='bigint'||!Array.isArray(parts)||!parts.length||parts.some(p=>!p.agent||!p.unit||!Number.isSafeInteger(p.bps)||p.bps<0||p.bps>10000)||new Set(parts.map(p=>p.agent+'\0'+p.unit)).size!==parts.length)throw Error('invalid split');const total=parts.reduce((a,p)=>a+BigInt(p.bps),0n);if(total<=0n||total>10000n)throw Error('invalid split total');const m=round(base*70n,100n);let used=0n,cum=0n;return parts.map(p=>{cum+=BigInt(p.bps);const next=round(m*cum,total),meta=next-used;used=next;return {...p,meta,prem:round(base*BigInt(p.bps),10000n)};});}
function applyAdjustment(original,adjustment,context){if(!adjustment||adjustment.alteracoes===null)return {automatic:original,final:original,state:'none'};if(adjustment.origem_hash!==context.sourceHash||adjustment.base_hash!==context.baseHash||adjustment.cartucho_revisao!==context.cartuchoRevision)return {automatic:original,final:null,state:'review_required'};const allowed=['metaProporcional','atingimento','premiacao'];for(const [k,v] of Object.entries(adjustment.alteracoes)){if(!allowed.includes(k)||!Number.isSafeInteger(v)||(k==='metaProporcional'&&v<0))throw Error('invalid adjustment');}return {automatic:original,final:{...original,...adjustment.alteracoes},state:'applied'};}
module.exports={APPROVED_POLICY,cents,round,components,normalize,rate,allocate,applyAdjustment,hash,normalizeSale,historical,HISTORICAL_CUTOFF};
