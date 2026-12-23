'use strict';
const {hash}=require('./finance-v13.cjs');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const unitPattern=/^[0-9a-f-]{36}\|[0-9a-f-]{36}$/i;
async function rpc(env,token,fn,args={},request=fetch){
 const base=new URL(env.ROTINA_SUPABASE_URL);
 if(base.protocol!=='https:'||! /^[a-z0-9-]+\.supabase\.co$/.test(base.hostname)||base.username||base.password||base.port||base.pathname!=='/'||base.search||base.hash)throw Error('config');
 const r=await request(base.origin+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:env.ROTINA_SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!r.ok){const e=Error('RPC unavailable');e.http=r.status;throw e;}return r.json();
}
function scopeFor(profile,manager,bindings,view){
 if(!profile?.active||!uuid.test(profile.user_id))return null;
 if(profile.role==='performance'&&['Administrador','Performer'].includes(manager))return {kind:'manager',role:manager};
 if(!['gerente','colaborador'].includes(profile.role)||!Array.isArray(bindings))return null;
 const rows=bindings.filter(b=>b.user_id===profile.user_id&&unitPattern.test(b.unidade)&&typeof b.agente==='string'&&b.agente.trim());
 if(rows.length!==1)return null;
 const b=rows[0];return {kind:profile.role==='gerente'&&view==='store'?'store':'agent',unit:b.unidade,agent:b.agente.trim().toUpperCase()};
}
function scopedReview(r,scope){
 if(scope.kind==='manager')return r;
 const agentes=r.agentes.filter(a=>a.unidade===scope.unit&&(scope.kind==='store'||a.nome===scope.agent));
 const lojas=scope.kind==='store'?r.lojas.filter(a=>a.unidade===scope.unit):[];
 // Never serialize totals, commercial diagnostic, pending tickets or another unit for restricted users.
 return {competencia:r.competencia,range:r.range,regime:r.regime,official:false,aviso:'Prévia não oficial. Resultados limitados ao seu acesso aprovado.',agentes,lojas,pendencias:[],scope:scope.kind};
}
// Restrict the detailed ledger before serialization. A participant may see the
// financial composition of a sale in which they participated, but never the
// other participants' goal or remuneration allocations. A captain sees only
// the approved unit's allocations and its own pending sales.
function scopedLedger(ledger,scope){
 if(scope.kind==='manager')return ledger;
 const allows=(unit,agent)=>unit===scope.unit&&(scope.kind==='store'||agent===scope.agent);
 return ledger.flatMap(row=>{
  const parts=row.parts.filter(p=>allows(p.unit,p.agent));
  const plusAllowed=!!row.plusAgent&&allows(row.unit,row.plusAgent);
  const localSale=row.unit===scope.unit&&(scope.kind==='store'||[row.issuer,row.promoter].includes(scope.agent));
  if(!parts.length&&!plusAllowed&&!localSale)return [];
  const ownName=n=>allows(row.unit,n)?n:null;
  return [{id:row.id,number:row.number,date:row.date,unit:row.unit,unitLabel:row.unitLabel,
   issuer:ownName(row.issuer),promoter:ownName(row.promoter),supplier:row.supplier,product:row.product,
   productGroup:row.productGroup,status:row.status,counted:row.counted,currency:row.currency,route:row.route,airline:row.airline,motive:row.motive,segments:row.segments,hotel:row.hotel,payment:row.payment,channel:row.channel,serviceStart:row.serviceStart,
   mode:row.mode,historical:row.historical,historicalGoal:row.historicalGoal,pendingReview:row.pendingReview,provisionalFinancial:row.provisionalFinancial,missingNet:row.missingNet,issues:row.unit===scope.unit?(row.issues||[]):[],financial:row.financial?Object.fromEntries(Object.entries(row.financial).filter(([k])=>!['premiacao','lucroLiquido'].includes(k))):null,parts:parts.map(p=>({...p})),
   plus:plusAllowed?row.plus:0,plusAgent:plusAllowed?row.plusAgent:null,overAgencyAgent:row.overAgencyAgent&&allows(row.unit,row.overAgencyAgent)?row.overAgencyAgent:null}];
 });
}
function adjustmentOriginal(a){if(!a||a.regime==='historico_importado'||a.premiacao_pendente||a.meta_proporcional_simulada==null||a.premiacao_com_over_simulada==null)return null;const x={metaProporcional:Number(a.meta_proporcional_simulada),atingimento:Number(a.meta),premiacao:Number(a.premiacao_com_over_simulada)};return Object.values(x).every(Number.isSafeInteger)?x:null;}
function sourceFingerprint(data){return hash(['v13-4.4-r1',data.diagnostic.origem_hash,data.cartucho.revision,data.policy_revision??null]);}
function validateChanges(x){if(x===null)return true;return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length>0&&Object.entries(x).every(([k,v])=>['metaProporcional','atingimento','premiacao'].includes(k)&&Number.isSafeInteger(v)&&(k!=='metaProporcional'||v>=0));}
function withAdjustments(data,rows){const fingerprint=sourceFingerprint(data);const idx=new Map();for(const x of rows){const k=x.unidade+'|'+x.agente;const prev=idx.get(k);if(!prev||prev.revisao<x.revisao)idx.set(k,x);}for(const a of data.revisao.agentes){const x=idx.get(a.unidade+'|'+a.nome),original=adjustmentOriginal(a);if(!x){a.ajuste={estado:'none',revisao:0};continue;}const same=original&&x.origem_hash===fingerprint&&Object.keys(original).every(k=>original[k]===x.original?.[k])&&validateChanges(x.alteracoes);a.ajuste={estado:!same?'review_required':x.alteracoes===null?'revoked':'applied',revisao:x.revisao,original,alteracoes:same?x.alteracoes:null,ajustado:same&&x.alteracoes?{...original,...x.alteracoes}:null,justificativa:x.justificativa,autor:x.autor,criado_em:x.criado_em};}return data;}
// Admin-only diagnostic: each commercial identity is counted once per sale and unit.
function unlinkedSaleUsers(ledger,bindings){
 const norm=x=>String(x??'').trim().toUpperCase();const linked=new Set(bindings.filter(x=>x.ativo).map(x=>x.unidade+'|'+norm(x.agente))),missing=new Map(),seen=new Set();
 for(const x of ledger){if(x.counted===false)continue;for(const name of new Set([norm(x.issuer),norm(x.promoter)].filter(Boolean))){if(x.mode==='Intercâmbio'&&x.approved&&x.parts?.some(p=>norm(p.agent)===name&&linked.has(p.unit+'|'+name)))continue;const k=x.unit+'|'+name,saleKey=x.id+'|'+k;if(linked.has(k)||seen.has(saleKey))continue;seen.add(saleKey);if(!missing.has(k))missing.set(k,{name,unit:x.unit,store:x.unitLabel||'Unidade não identificada',count:0});missing.get(k).count++;}}
 return [...missing.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.store.localeCompare(b.store));
}
function automaticBindingAssignments(ledger,bindings){
 const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase(),used=new Set(),assignments=[];
 for(const item of unlinkedSaleUsers(ledger,bindings)){
  const matches=[...new Map(bindings.filter(v=>{
   const aliases=[v.username,v.name,v.nome,v.full_name,v.nome_completo,[v.first_name,v.last_name].filter(Boolean).join(' ')];
   return aliases.some(x=>norm(x)===norm(item.name))&&!['PERFORMANCE','ADMIN','ADMINISTRADOR','PERFORMER'].includes(norm(v.role));
  }).map(v=>[v.user_id,v])).values()];
  if(matches.length!==1)continue;const user=matches[0];
  if(!user.user_id||used.has(user.user_id)||(user.ativo&&user.unidade&&user.unidade!==item.unit))continue;
  used.add(user.user_id);assignments.push({user_id:user.user_id,unidade:item.unit,agente:item.name});
 }
 return assignments;
}
module.exports={unlinkedSaleUsers,automaticBindingAssignments,rpc,scopeFor,scopedReview,scopedLedger,adjustmentOriginal,sourceFingerprint,validateChanges,withAdjustments};
