'use strict';
const {round,rate}=require('./finance-v13.cjs');
const {period,commercialPeriod,businessToday}=require('./homologation.cjs');
function dateValid(s){return typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
function dateRange(month,from,to,now=new Date()){
 const bounds=commercialPeriod(month,now),today=businessToday(now);
 if(month>today.slice(0,7))throw Error('future month');
 if(from===undefined&&to===undefined)return bounds;
 if(!dateValid(from)||!dateValid(to)||from.slice(0,7)!==month||to.slice(0,7)!==month||from>to||to>bounds.to)throw Error('invalid range');
 return {from,to};
}
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
const num=x=>x==null?null:Number(x);
function journey(a,range,month){
 const elapsed=days(range.from,range.to)+1,remaining=Math.max(0,days(range.to,period(month).to)),target=num(a.meta_proporcional_simulada),meta=num(a.meta),current=num(a.premiacao_parcial_simulada),plus=num(a.over_plus);
 const eligible=a.regime!=='historico_importado'&&!a.premiacao_pendente&&!a.faixa_provisoria&&(target>0||String(a.patente).toUpperCase()==='ASPIRANTE')&&[meta,current,num(a.base_propria),num(a.fixa),target].every(Number.isSafeInteger)&&['TENENTE','ASPIRANTE'].includes(String(a.patente).toUpperCase())&&typeof a.crm==='boolean'&&a.faixa_simulada!=null;
 const scale=(x,p)=>Number(round(BigInt(x)*BigInt(elapsed*100+remaining*p),BigInt(elapsed*100)));
 const canProjectGoal=Number.isSafeInteger(meta)&&Number.isSafeInteger(target)&&target>0;
 const scenario=p=>{
  // Goal attainment can be projected from eligible meta production even when
  // award settlement is partial, CRM is unavailable, or a prize rule is pending.
  if(!canProjectGoal)return {meta:null,prize:null,band:null,plus:null};
  const m=scale(meta,p),canProjectAward=a.regime!=='historico_importado'&&['TENENTE','ASPIRANTE'].includes(String(a.patente).toUpperCase())&&Number.isSafeInteger(num(a.base_propria))&&Number.isSafeInteger(num(a.fixa))&&typeof a.crm==='boolean';
  if(!canProjectAward)return {meta:m,prize:null,band:null,plus:plus===null?null:scale(plus,p)};
  const pr=rate(BigInt(m),BigInt(target),String(a.patente).toLowerCase(),a.crm?'sim':'nao');
  return {meta:m,prize:Number(round(BigInt(scale(Number(a.base_propria),p))*BigInt(pr),100n))+scale(Number(a.fixa),p),band:pr,plus:plus===null?null:scale(plus,p)};
 };
 // A selected subperiod beginning after day one is not month-to-date.
 const projectable=range.from===month+'-01';
 const scenarios=projectable?[80,100,120].map(scenario):[0,0,0].map(()=>({meta:null,prize:null,band:null,plus:null}));
 const bands=String(a.patente).toUpperCase()==='ASPIRANTE'?[20]:a.crm===false?[20,25,28,30]:[20,25,28,30,32,33,35];
 const thresholds=[71,81,91,101,111,120];let next=null,nextReason=null;
 // Next tier is based on attained goal base and target. Pending prize rows may
 // make the payout partial, but they must not hide the next goal threshold.
 const canCalculateNext=a.regime!=='historico_importado'&&String(a.patente).toUpperCase()==='TENENTE'&&Number.isSafeInteger(target)&&target>0&&Number.isSafeInteger(meta)&&typeof a.crm==='boolean'&&Number.isFinite(Number(a.faixa_simulada));
 if(canCalculateNext){
  for(const v of thresholds){const min=v===120?Math.floor(target*120/100)+1:Math.ceil(target*v/100);const band=rate(BigInt(min),BigInt(target),'tenente',a.crm?'sim':'nao');if(min>meta&&band>a.faixa_simulada){next={band,gap:min-meta};break;}}
  if(!next)nextReason=a.crm===false&&Number(a.faixa_simulada)>=30?'CRM não validado: 30% é a faixa máxima disponível nesta configuração.':'Faixa máxima da configuração atual já alcançada.';
 }else if(String(a.patente).toUpperCase()==='TENENTE')nextReason=typeof a.crm!=='boolean'?'Faixa seguinte indisponível: validação de CRM não encontrada.':'Faixa seguinte indisponível: meta ou faixa atual não identificada.';
 return {elapsed,remaining,range,target,meta,current,plus,bands,next,nextReason,scenarios,
 daily:meta==null?null:Math.round(meta/elapsed),mission:projectable&&target>0&&meta!=null&&remaining>0?Math.max(0,Math.ceil((target-meta)/remaining)):null};
}
module.exports={dateRange,journey};
