'use strict';
// Review only. Financial identity is the commercial company/branch/name triple,
// never a Rotina authorization. Competence-specific approvals never leak months.
const {originalAgent}=require('./sale-eligibility.cjs');
const {normalizeSale,historical,allocate,round,cents,rate}=require('./finance-v13.cjs');
const {summarizeCartucho}=require('./cartucho-comercial.cjs');
const {resolvePolicy,completePolicy,matchingCaptor}=require('./financial-policy.cjs');
const name=x=>String(x??'').trim().toUpperCase();
const unit=x=>`${x.company_id}|${x.branch_id}`;
const key=(u,n)=>`${u}|${name(n)}`;
const brl=x=>String(x);
function review(month,rows,components,agents,targets,branches,ledger=null,policy={}){
 ledger=ledger||[];policy=completePolicy(policy,branches);
 const summary=summarizeCartucho(month,agents,targets),legacy=historical(month+'-01');
 const aIndex=new Map(agents.map(a=>[key(unit(a),a.agent_name),a]));const elsewhere=(u,n)=>!aIndex.has(key(u,n))&&agents.some(a=>name(a.agent_name)===n&&unit(a)!==u);
 const tIndex=new Map(targets.map(t=>[unit(t),t]));
 const bIndex=new Map(branches.map(b=>[unit({company_id:b.company_id,branch_id:b.id}),b.name]));const branchIndex=new Map(branches.map(b=>[b.company_id+'|'+b.id,b]));
 const comp=new Map();for(const c of components){if(!comp.has(c.ticket_id))comp.set(c.ticket_id,[]);comp.get(c.ticket_id).push(c);}
 const byAgent=new Map(),byUnit=new Map(),byPending=new Map(),seen=new Set();
 let base=0n,meta=0n,classified=0n,unclassified=0n,valid=0,own=0,capture=0,exception=0,thirty=0,custom=0,exchange=0,excluded=0,overCount=0,overEmissor=0n,overAg=0n,tarifa=0n,overCredited=0n,overPending=0n,overMismatch=0,legacyCount=0,legacyMissing=0,legacyPrem=0n;const pendingNames=new Set(),captorKeys=new Set();
 const getA=(u,n)=>{const k=key(u,n);if(!byAgent.has(k))byAgent.set(k,{unidade:u,loja:bIndex.get(u)||u,nome:name(n),base_propria:0n,meta:0n,fixa:0n,over_plus:0n,over_ag:0n,lucro_liquido:0n,base_premiacao:0n,lucro_pendente:0,historical_missing:0,vendas:0,pendencias:0});return byAgent.get(k);};
 const getU=u=>{if(!byUnit.has(u))byUnit.set(u,{unidade:u,loja:bIndex.get(u)||u,meta_atribuida:0n,meta_pendente:0n,base_vendas:0n,over_ag:0n,over_plus:0n,premiacao_historica:0n,vendas:0});return byUnit.get(u);};
 for(const a of agents)getA(unit(a),a.agent_name);
 for(const t of targets)getU(unit(t));
 const add=(u,n,m,p,b=0n)=>{const a=getA(u,n);a.meta+=m;a.fixa+=p;a.base_propria+=b;a.vendas++;getU(u).meta_atribuida+=m;};
 for(const r of rows){
  if(seen.has(r.ticket_id)||!String(r.issue_date).startsWith(month+'-'))throw Error('duplicidade ou competência divergente');seen.add(r.ticket_id);
  const u=unit(r),p=name(r.promoter),e=name(r.issuer),v=normalizeSale({...r,commercial_agent:r.commercial_agent??originalAgent(r,null,branchIndex.get(u))},comp.get(r.ticket_id)||[]);
  const entry=ledger?{id:String(r.ticket_id),number:String(r.external_id??r.ticket_id),company:String(r.company_id),unit:u,unitLabel:bIndex.get(u)||u,date:r.issue_date.slice(0,10),issuer:e,promoter:p,supplier:String(r.supplier||''),status:String(r.status_code||''),counted:v.counted,currency:String(r.currency||''),product:String(r.codigo_produto||''),productGroup:String(r.grupo_produto||''),payment:String(r.forma_de_pagamento||''),channel:String(r.canal_venda||''),serviceStart:r.service_start_date||null,route:String(r.route||r.rota_resumida||''),airline:String(r.airline_iata||''),motive:String(r.motivo_viagem||''),manager:String(r.gerente||''),segments:r.segments||[],hotel:r.hotel||null,captureChannel:String(r.canal_captacao||''),mode:'Excluída',decisionRevision:0,approved:false,issues:v.issues,financial:null,parts:[],plus:0,plusAgent:null}:null;
  if(entry)ledger.push(entry);
  if(!v.financial){excluded++;if(v.counted){entry.mode='Pendente financeiro';getU(u);for(const n of new Set([p,e].filter(Boolean)))getA(u,n);}continue;}const f=v.financial;
  if(entry){entry.financial=Object.fromEntries(['du','com','mp','base','meta','overAg','overEmissor','tarifa'].map(k=>[k,Number(f[k])]));entry.mode='Pendente';entry.historical=!!f.historical;entry.missingNet=!!f.missingNet;entry.originalPrem=f.historical&&f.originalPrem!==null?Number(f.originalPrem):null;}
  const addPart=(x,ownBase=0n,goalUnit=x.unit)=>{if(entry)entry.parts.push({agent:x.agent,unit:x.unit,goalUnit,meta:Number(x.meta),fixed:Number(x.prem),ownBase:Number(ownBase),weight:x.bps??10000});};valid++;base+=f.base;meta+=f.meta;const shop=getU(u);shop.base_vendas+=f.base;shop.vendas++;
  // Both incentives come from the actual Wintour components, irrespective of supplier or tariff.
  if(f.overEmissor!==0n||f.overAg!==0n){overCount++;overEmissor+=f.overEmissor;overAg+=f.overAg;tarifa+=f.tarifa;getA(u,e).over_plus+=f.overEmissor;getA(u,e).over_ag+=f.overAg;shop.over_ag+=f.overAg;shop.over_plus+=f.overEmissor;overCredited+=f.overEmissor;if(entry){entry.plus=Number(f.overEmissor);entry.plusAgent=e;entry.overAgencyAgent=e;}}
  if(legacy){
   const a=getA(u,p);a.vendas++;a.lucro_liquido+=f.base;a.fixa+=f.originalPrem??0n;shop.premiacao_historica+=f.originalPrem??0n;legacyPrem+=f.originalPrem??0n;legacyCount++;
   if(f.missingNet||f.originalPrem===null){a.historical_missing++;legacyMissing++;}
   if(entry){entry.mode='Histórico importado';entry.parts.push({agent:p,unit:u,goalUnit:u,meta:0,fixed:f.originalPrem===null?null:Number(f.originalPrem),ownBase:0,weight:10000});}
   continue;
  }
  const label=name(bIndex.get(u));
  // Explicit exception: only Lyara receives 15%, both goal shares accrue to Universo Fortaleza.
  if(month==='2026-11'&&['26526','26527'].includes(String(r.external_id))&&p==='LYARA'&&e==='SAMYLLE'&&label==='UNIVERSO - FORTALEZA'){
   const lyara=agents.filter(a=>name(a.agent_name)==='LYARA'&&name(bIndex.get(unit(a)))==='SOS - FORTALEZA');
   if(lyara.length===1&&aIndex.has(key(u,e))){const parts=allocate(f.base,[{agent:p,unit:unit(lyara[0]),bps:1500},{agent:e,unit:u,bps:1500}]);for(const x of parts){const a=getA(x.unit,x.agent);a.meta+=x.meta;a.fixa+=x.agent===p?x.prem:0n;a.vendas++;addPart({...x,prem:x.agent===p?x.prem:0n},0n,u);}if(entry)entry.mode='Captação';shop.meta_atribuida+=f.meta;exception++;classified+=f.meta;continue;}
  }
  // Explicit decision takes precedence over the automatic classification.
  const decision=(policy.splits||[]).find(x=>String(x.ticket_id)===String(r.ticket_id));
  if(entry&&decision){entry.decisionRevision=decision.revision||0;entry.approved=decision.active!==false;}
  let configured=null,policyInvalid=false;try{configured=resolvePolicy(r,agents,policy);}catch(err){policyInvalid=true;if(entry){entry.approved=false;entry.issues=[...entry.issues,'policy_review_required'];}}
  if(configured?.mode==='Intercâmbio'){
   const x=configured.parts[0],homeMeta=round(f.meta*BigInt(x.homeGoalBps),10000n),saleMeta=f.meta-homeMeta;
   add(x.unit,x.agent,f.meta,0n,f.base);getU(x.unit).meta_atribuida-=saleMeta;shop.meta_atribuida+=saleMeta;
   if(entry){entry.mode='Intercâmbio';entry.goalAllocations=[{unit:x.unit,meta:Number(homeMeta)},{unit:u,meta:Number(saleMeta)}];}
   addPart({...x,meta:f.meta,prem:0n},f.base,x.unit);exchange++;classified+=f.meta;continue;
  }
  if(configured?.mode==='Venda Própria'||(!policyInvalid&&!configured&&p===e&&p&&!elsewhere(u,p))){const x=configured?.parts[0]||{agent:p,unit:u};own++;classified+=f.meta;add(x.unit,x.agent,f.meta,0n,f.base);if(entry)entry.mode='Venda Própria';addPart({agent:x.agent,unit:x.unit,meta:f.meta,prem:0n},f.base);continue;}
  if(configured){if(configured.mode==='Captação'){const captor=matchingCaptor(r,policy);if(captor&&captor.active!==false)captorKeys.add(key(captor.captor_unit,p));}const parts=allocate(f.base,configured.parts);for(const x of parts){add(x.unit,x.agent,x.meta,x.prem);addPart(x);}if(entry)entry.mode=configured.mode;if(configured.mode==='Captação')capture++;else if(configured.mode==='Regra dos 30 Dias')thirty++;else custom++;classified+=f.meta;continue;}
  if(entry&&!policyInvalid){entry.issues=[...entry.issues,p===e&&elsewhere(u,p)?'exchange_review_required':'split_review_required'];}
  const k=[u,p,e].join('|');if(!byPending.has(k))byPending.set(k,{loja:bIndex.get(u)||u,promotor:p,emissor:e,vendas:0,base:0n,meta:0n,numeros:[]});const q=byPending.get(k);q.vendas++;q.base+=f.base;q.meta+=f.meta;q.numeros.push(String(r.external_id??r.ticket_id));shop.meta_pendente+=f.meta;unclassified+=f.meta;for(const n of new Set([p,e])){getA(u,n).pendencias++;pendingNames.add(`${r.company_id}|${n}`);}
 }
 if([...comp.keys()].some(k=>!seen.has(k)))throw Error('componente órfão');
 if(classified+unclassified!==meta||[...byUnit.values()].reduce((n,x)=>n+x.meta_atribuida+x.meta_pendente,0n)!==meta)throw Error('meta não conciliada');
 const days=new Date(Date.UTC(...month.split('-').map(Number),0)).getUTCDate();
 const safe=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,typeof v==='bigint'?brl(v):v]));
 const agentRows=[...byAgent].map(([k,a])=>{const c=aIndex.get(k),t=tIndex.get(a.unidade);let nominal=null,proporcional=null,faixa=null,prem=null;const pending=!!a.pendencias||pendingNames.has(a.unidade.split('|')[0]+'|'+a.nome);
  if(legacy)return safe({...a,regime:'historico_importado',meta:null,meta_nominal:null,meta_proporcional_simulada:null,patente:c?.patente??null,crm:null,faixa_simulada:30,faixa_provisoria:false,premiacao_pendente:a.historical_missing>0,premiacao_parcial_simulada:a.historical_missing&&a.fixa===0n?null:a.fixa,premiacao_com_over_simulada:a.historical_missing&&a.fixa===0n?null:a.fixa+a.over_plus});
  if(c&&t){const [int,dec='']=String(c.meta_percentual).split('.');const p=BigInt(int)*100000000n+BigInt(dec.padEnd(8,'0'));nominal=round(cents(t.target_value)*p,10000000000n);proporcional=round(cents(t.target_value)*p*BigInt(days-c.dias_ferias),10000000000n*BigInt(days));
   // A pending split can change the monthly bracket. This is a simulated value only.
   if((!pending||a.base_propria!==0n)&&typeof c.valida_crm==='boolean'&&(!c.data_inicio_tenente||c.data_inicio_tenente<=month+'-01')){try{faixa=rate(a.meta,proporcional,c.patente.toLowerCase(),c.valida_crm?'sim':'nao');prem=round(a.base_propria*BigInt(faixa),100n)+a.fixa;}catch{}}
  }
  if(prem===null&&(a.fixa!==0n||(!c&&captorKeys.has(k)&&a.base_propria===0n)))prem=a.fixa;
  return safe({...a,meta_nominal:nominal,meta_proporcional_simulada:proporcional,patente:captorKeys.has(k)?'CAPTADOR':c?.patente??null,crm:c?.valida_crm??null,faixa_simulada:faixa,faixa_provisoria:pending&&faixa!==null,premiacao_pendente:pending||(a.base_propria!==0n&&faixa===null),premiacao_parcial_simulada:prem,premiacao_com_over_simulada:prem===null?null:prem+a.over_plus});}).sort((a,b)=>a.loja.localeCompare(b.loja)||a.nome.localeCompare(b.nome));
 if(ledger){const idx=new Map(agentRows.map(a=>[key(a.unidade,a.nome),a]));const cumulative=new Map();for(const item of ledger){let weight=0n,baseUsed=0n,tariffUsed=0n;const totalWeight=item.parts.reduce((n,p)=>n+BigInt(p.weight),0n);for(const part of item.parts){weight+=BigInt(part.weight);const nextBase=round(BigInt(item.financial.base)*weight,totalWeight),nextTariff=round(BigInt(item.financial.tarifa)*weight,totalWeight);part.baseShare=Number(nextBase-baseUsed);part.tariffShare=Number(nextTariff-tariffUsed);baseUsed=nextBase;tariffUsed=nextTariff;const k=key(part.unit,part.agent),a=idx.get(k);part.prem=part.fixed;part.provisional=['Venda Própria','Intercâmbio'].includes(item.mode)&&!!a?.faixa_provisoria;if(['Venda Própria','Intercâmbio'].includes(item.mode)){if(a?.faixa_simulada==null){part.prem=null;item.issues=[...new Set([...item.issues,'premium_configuration_missing'])];continue;}const prev=cumulative.get(k)||0n,next=prev+BigInt(part.ownBase);part.prem=Number(round(next*BigInt(a.faixa_simulada),100n)-round(prev*BigInt(a.faixa_simulada),100n));cumulative.set(k,next);}}}}
 // Derive all customer-facing financial fields from the same allocated cents.
 // Historical net is an imported value, not a new base and not reduced again.
 const agentIndex=new Map(agentRows.map(a=>[key(a.unidade,a.nome),a]));for(const a of agentRows)a.lucro_pendente=a.pendencias||0;
 const totals={base_premiacao:0n,premiacao:0n,lucro_liquido:0n,lucro_pendente:0};
 const unitFinance=new Map();
 for(const item of ledger){
  if(!item.financial)continue;
  const f=item.financial;
  const knownPrem=item.parts.length>0&&item.parts.every(p=>p.prem!=null&&!p.provisional);
  const prize=knownPrem?item.parts.reduce((n,p)=>n+p.prem,0):null;
  f.premiacao=prize;
  f.basePremiacao=item.historical?(item.missingNet||item.originalPrem==null?null:f.base+item.originalPrem):f.base;
  f.lucroLiquido=item.historical?(item.missingNet?null:f.base):(prize===null?null:f.base-prize);
  const u=unitFinance.get(item.unit)||{base_premiacao:0n,premiacao:0n,lucro_liquido:0n,lucro_pendente:0};
  for(const dest of [totals,u]){dest.base_premiacao+=BigInt(f.basePremiacao??0);dest.premiacao+=BigInt(prize??0);dest.lucro_liquido+=BigInt(f.lucroLiquido??0);if(f.lucroLiquido==null||f.basePremiacao==null||prize==null)dest.lucro_pendente++;}
  unitFinance.set(item.unit,u);
  for(const part of item.parts){
   part.basisShare=item.historical?(f.basePremiacao==null?null:part.baseShare+(part.prem??0)):part.baseShare;
   part.netShare=item.historical?(item.missingNet?null:part.baseShare):(part.prem==null||part.provisional?null:part.baseShare-part.prem);
   const a=agentIndex.get(key(part.unit,part.agent));if(!a)continue;
   a.base_premiacao=String(BigInt(a.base_premiacao)+BigInt(part.basisShare??0));
   if(!item.historical)a.lucro_liquido=String(BigInt(a.lucro_liquido)+BigInt(part.netShare??0));
   if(part.netShare==null||part.basisShare==null)a.lucro_pendente++;
  }
 }
 for(const [u,f] of unitFinance)Object.assign(getU(u),f);
 // Distinct commercial sale count is independent of financial eligibility.
 const storeCounts=new Map(), agentCounts=new Map(), accumulate=(map,k,net,prem,status)=>{const c=map.get(k)||{vendas_comerciais:0,vendas_pr:0,lucro_conhecido:0,premiacao_conhecida:0};c.vendas_comerciais++;if(name(status)==='PR')c.vendas_pr++;if(net)c.lucro_conhecido++;if(prem)c.premiacao_conhecida++;map.set(k,c);};
 for(const x of ledger){if(!x.counted)continue;
  accumulate(storeCounts,x.unit,x.financial?.lucroLiquido!=null,x.financial?.premiacao!=null,x.status);
  const identities=new Map(x.parts.map(p=>[key(p.unit,p.agent),p]));
  if(!x.parts.length)for(const n of new Set([x.issuer,x.promoter].filter(Boolean)))identities.set(key(x.unit,n),null);
  for(const [k,p] of identities)accumulate(agentCounts,k,p?.netShare!=null,p?.prem!=null&&!p?.provisional,x.status);
 }
 for(const [u,c] of storeCounts){const s=getU(u);Object.assign(s,c);if(c.vendas_comerciais>c.lucro_conhecido)s.lucro_pendente=c.vendas_comerciais-c.lucro_conhecido;if(c.vendas_comerciais&&!c.lucro_conhecido)s.lucro_liquido=null;if(c.vendas_comerciais&&!c.premiacao_conhecida)s.premiacao=null;}
 for(const a of agentRows){const c=agentCounts.get(key(a.unidade,a.nome));if(c){Object.assign(a,c);if(c.vendas_comerciais>c.lucro_conhecido)a.lucro_pendente=c.vendas_comerciais-c.lucro_conhecido;if(c.vendas_comerciais&&!c.lucro_conhecido)a.lucro_liquido=null;}}

 return {competencia:month,regime:legacy?'historico_importado':'regras_atuais',official:false,aviso:legacy?'Até maio de 2026: lucro líquido e comissão do promotor importados, sem recálculo de faixas ou meta; campos ausentes permanecem pendentes.':'Apuração automática; Over Plus e Over Agência importados conforme emissor. Rateios e concessões seguem as regras vigentes.',cartucho:summary,totais:safe({...totals,registros:rows.length,vendas_comerciais:ledger.filter(x=>x.counted).length,pendentes_financeiras:ledger.filter(x=>x.counted&&!x.financial).length,canceladas:ledger.filter(x=>x.issues.includes('cancelled_status')).length,sem_agente:ledger.filter(x=>x.issues.includes('commercial_agent_missing')).length,vendas_pr:rows.filter(r=>name(r.status_code)==='PR').length,validos:valid,excluidos:excluded,base,meta,meta_classificada:classified,meta_pendente:unclassified,proprias:own,captacao:capture,excecao:exception,regra_30_dias:thirty,rateio_personalizado:custom,intercambio:exchange,historicas:legacyCount,historicas_incompletas:legacyMissing,premiacao_historica:legacyPrem,vendas_pendentes:valid-own-capture-exception-thirty-custom-exchange-legacyCount}),over_plus_componentes:safe({vendas:overCount,over_emissor:overEmissor,over_ag:overAg,tarifa,atribuido:overCredited,pendente:overPending,divergencias:overMismatch}),agentes:agentRows,lojas:[...byUnit.values()].map(safe),pendencias:[...byPending.values()].map(safe)};
}
module.exports={review};
