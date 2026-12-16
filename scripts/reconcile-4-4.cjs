'use strict';
const fs=require('node:fs');
const {auditSnapshot}=require('./audit-snapshot.cjs');
const {summarizeCartucho}=require('../lib/cartucho-comercial.cjs');
const {normalize}=require('../lib/finance-v13.cjs');
const k=r=>[r.company_id,r.branch_id].join('|');
const norm=s=>String(s??'').trim().toUpperCase();
const ak=r=>k(r)+'|'+norm(r.agent_name);
function reconcile(snapshot,prior,agents){
 const d=snapshot.comercial, month=snapshot.competencia;
 if(prior.competencia!==month||Object.keys(prior.pendencias??{}).length)throw Error('Coleta anterior incompleta');
 const old=prior.tabelas['public.apuracao_cartucho_agentes'].linhas, targets=prior.tabelas['public.targets'].linhas;
 function verify(before,after){const idx=new Map(after.map(x=>[x.id,x]));if(idx.size!==after.length||before.length!==after.length||new Set(before.map(x=>x.id)).size!==before.length||before.some(x=>!idx.has(x.id)||Object.entries(x).some(([key,val])=>idx.get(x.id)[key]!==val)))throw Error('Snapshots divergentes');}
 verify(old,agents);const targetShape=r=>({id:k(r),company_id:r.company_id,branch_id:r.branch_id,year:r.year,month:r.month,target_value:r.target_value});verify(targets.map(targetShape),d.metas_lojas.map(targetShape));
 const audit=auditSnapshot(snapshot), cart=summarizeCartucho(month,agents,targets);
 const cartIndex=new Map(agents.map(a=>[ak(a),a]));const by=new Map();for(const c of d.componentes){if(!by.has(c.ticket_id))by.set(c.ticket_id,[]);by.get(c.ticket_id).push(c);}
 const groups=new Map(d.classificacao.map(c=>[c.ticket_id,c]));
 const counts={},bump=(o,k)=>o[k]=(o[k]||0)+1;
 const totals={}; const buckets={}; const amount=(name,f)=>{const b=buckets[name]??={n:0,base:0n,meta:0n};b.n++;b.base+=f.base;b.meta+=f.meta;};
 for(const v of d.vendas){const n=normalize({ticket_id:v.ticket_id,empresa_id:v.company_id,loja_id:v.branch_id,data_venda:v.issue_date.slice(0,10),status:v.status_code,status_contabil:v.accounting_status,moeda:v.currency,emissor:v.issuer,promotor:v.promoter,fornecedor:v.supplier,componentes_json:by.get(v.ticket_id)||[]});if(!n.financial)continue;const f=n.financial, same=norm(v.issuer)===norm(v.promoter),p=cartIndex.get(k(v)+'|'+norm(v.promoter)),e=cartIndex.get(k(v)+'|'+norm(v.issuer));amount(!same?'rateio_a_classificar':p&&e?'propria_candidata_cartucho_mesma_loja':'propria_sem_cartucho_mesma_loja',f);bump(totals,groups.get(v.ticket_id)?.grupo_produto??'SEM_CLASSIFICACAO');if(norm(v.supplier)==='CNTACORDO')bump(counts,'vendas_CNTACORDO');}
 const crm={},patente={};for(const a of agents){bump(crm,a.valida_crm===true?'validado':a.valida_crm===false?'nao_validado':'ausente');bump(patente,a.patente);}
 const serialized=Object.fromEntries(Object.entries(buckets).map(([k,v])=>[k,{n:v.n,base_centavos:String(v.base),meta_centavos:String(v.meta)}]));
 if(Object.values(buckets).reduce((a,b)=>a+b.base,0n)!==BigInt(audit.base_parcial_centavos)||Object.values(buckets).reduce((a,b)=>a+b.meta,0n)!==BigInt(audit.meta_parcial_centavos))throw Error('Totais não conciliados');
 return {competencia:month,estado:'integracao_dados_validada_fechamento_nao_homologado',coletas:{cartucho_mesmos_registros:agents.length,metas_loja_mesmos_registros:targets.length,perfil_rotina:snapshot.rotina?.perfil??null},cartucho:cart,crm,patente,datas_promocao_preenchidas:agents.filter(a=>a.data_inicio_tenente!==null).length,financeiro:{registros:audit.registros,validos:audit.validos_parciais,base_centavos:audit.base_parcial_centavos,meta_centavos:audit.meta_parcial_centavos,hash:audit.origem_hash,pendencias:audit.pendencias},classificacao_diagnostica:serialized,grupos_produto:totals,over_plus_diagnostico:counts,pendencias_fechamento:['Conferir patentes e datas de promoção com fechamento aprovado','Homologar distribuição de metas e exceções de unidade','Classificar rateios e aprovar vínculos de identidade e escopo','Validar Over Plus, concessões e fechamento oficial','Integrar painéis definitivos e homologar API publicada'],official:false};
}
if(require.main===module){const paths=process.argv.slice(2);if(paths.length!==3)throw Error('Informe snapshot completo, cartucho anterior e cartucho final');console.log(JSON.stringify(reconcile(...paths.map(p=>JSON.parse(fs.readFileSync(p,'utf8')))),null,2));}
module.exports={reconcile};
