'use strict';
const fs=require('node:fs');
const {normalize,hash}=require('../lib/finance-v13.cjs');
function auditSnapshot(snapshot){
 const d=snapshot.comercial;
 if(!d||!/^20\d\d-(0[1-9]|1[0-2])$/.test(snapshot.competencia)||!['vendas','componentes','classificacao','lojas','agentes','metas_lojas','metas_agentes'].every(k=>Array.isArray(d[k])))throw Error('Snapshot inválido');
 const sales=new Map(d.vendas.map(r=>[r.ticket_id,r]));
 if(sales.size!==d.vendas.length||String(sales.size)!==String(d.total??d.total_registros))throw Error('Contagem ou identidade de venda divergente');
 const by=new Map(),classes=new Map();
 for(const r of d.componentes){if(!sales.has(r.ticket_id))throw Error('Componente órfão');if(!by.has(r.ticket_id))by.set(r.ticket_id,[]);by.get(r.ticket_id).push(r);}
 for(const r of d.classificacao){if(!sales.has(r.ticket_id)||classes.has(r.ticket_id))throw Error('Classificação órfã ou duplicada');classes.set(r.ticket_id,r);}
 const profiles=new Map(),branches=new Map(d.lojas.map(r=>[r.id,r]));
 const name=s=>String(s??'').trim().toUpperCase();
 for(const p of d.agentes){if(!name(p.wintour_name))continue;const k=p.company_id+'|'+name(p.wintour_name);if(!profiles.has(k))profiles.set(k,[]);profiles.get(k).push(p);}
 const counts={},pairs={},matches={},groups=new Map(),hashes=[],exceptions=[],identityReview=[];let base=0n,meta=0n,valid=0;
 for(const r of d.vendas){if(!String(r.issue_date).startsWith(snapshot.competencia+'-'))throw Error('Competência divergente');const f=normalize({ticket_id:r.ticket_id,empresa_id:r.company_id,loja_id:r.branch_id,data_venda:r.issue_date.slice(0,10),status:r.status_code,status_contabil:r.accounting_status,moeda:r.currency,emissor:r.issuer,promotor:r.promoter,fornecedor:r.supplier,componentes_json:by.get(r.ticket_id)||[]});hashes.push([f.id,f.sourceHash]);for(const i of f.issues)counts[i]=(counts[i]||0)+1;
 if(!f.financial){exceptions.push({ticket_id:r.ticket_id,numero:r.external_id,status:r.status_code,pendencias:f.issues});continue;}
 valid++;base+=f.financial.base;meta+=f.financial.meta;const pair=name(r.issuer)===name(r.promoter)?'iguais':'diferentes';pairs[pair]=(pairs[pair]||0)+1;
 const key=r.company_id+'|'+r.branch_id;let g=groups.get(key);if(!g){g={company_id:r.company_id,branch_id:r.branch_id,loja:branches.get(r.branch_id)?.name??null,n:0,base:0n,meta:0n};groups.set(key,g);}g.n++;g.base+=f.financial.base;g.meta+=f.financial.meta;
 for(const field of ['issuer','promoter']){const candidates=profiles.get(r.company_id+'|'+name(r[field]))||[];const exact=candidates.filter(p=>p.branch_id===r.branch_id);const state=candidates.length===0?'sem_cadastro_comercial':exact.length===1?'candidato_mesma_loja':candidates.length===1?'outra_loja':'ambiguo';matches[state]=(matches[state]||0)+1;if(state!=='candidato_mesma_loja')identityReview.push({ticket_id:r.ticket_id,numero:r.external_id,campo:field,usuario:r[field],empresa:r.company_id,loja:r.branch_id,estado:state,candidatos:candidates.map(p=>({id:p.id,branch_id:p.branch_id,active:p.is_actived}))});}
 }
 return {competencia:snapshot.competencia,status:'diagnostico_nao_oficial',registros:sales.size,componentes:d.componentes.length,classificados:classes.size,validos_parciais:valid,pendencias:counts,pares:pairs,base_parcial_centavos:String(base),meta_parcial_centavos:String(meta),origem_hash:hash(hashes.sort((a,b)=>a[0].localeCompare(b[0]))),metas_individuais_retornadas:d.metas_agentes.length,metas_loja_retornadas:d.metas_lojas.length,correspondencias_comerciais_apenas_candidatas:matches,lojas:[...groups.values()].map(g=>({...g,base:String(g.base),meta:String(g.meta)})),vendas_excluidas:exceptions,revisao_identidades:identityReview,rotina:snapshot.pendencias?.rotina??'Não validada',aviso:'Sem vínculo Rotina aprovado, classificação de modalidade, cartucho, Over Plus, concessões ou autorização de fechamento. Totais por loja seguem a loja da venda, não a atribuição final de meta.'};
}
if(require.main===module){const src=process.argv[2];if(!src)throw Error('Informe o JSON de conferência');const report=auditSnapshot(JSON.parse(fs.readFileSync(src,'utf8')));console.log(JSON.stringify(report,null,2));}
module.exports={auditSnapshot};
