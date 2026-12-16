'use strict';
const {test}=require('node:test');const a=require('node:assert/strict');const {reconcile}=require('../scripts/reconcile-4-4.cjs');
const p={id:'p',company_id:'c',branch_id:'b',year:2026,month:11,agent_name:'A',dias_ferias:0,patente:'TENENTE',meta_percentual:'100.00000000',valida_crm:false,data_inicio_tenente:null};
const {valida_crm,data_inicio_tenente,...old}=p;
const t={id:'t',company_id:'c',branch_id:'b',year:2026,month:11,target_value:'100.00'};
const v={ticket_id:'v',company_id:'c',branch_id:'b',issue_date:'2026-11-01',status_code:'PR',accounting_status:'G',currency:'BRL',issuer:'A',promoter:'A',supplier:'CNTACORDO'};
function fixture(){return [{competencia:'2026-11',comercial:{vendas:[v],componentes:[{ticket_id:'v',codigo:'taxa_du',valor:'10.00'}],classificacao:[{ticket_id:'v',grupo_produto:'TKT'}],lojas:[],agentes:[],metas_lojas:[t],metas_agentes:[],total:'1'},rotina:{perfil:'Administrador'}},{competencia:'2026-11',tabelas:{'public.apuracao_cartucho_agentes':{linhas:[old]},'public.targets':{linhas:[t]}},pendencias:{}},[p]];}
test('offline reconciliation verifies all fields and totals without confirming payout',()=>{const r=reconcile(...fixture());a.equal(r.financeiro.base_centavos,'1000');a.equal(r.financeiro.meta_centavos,'700');a.equal(r.crm.nao_validado,1);a.equal(r.classificacao_diagnostica.propria_candidata_cartucho_mesma_loja.n,1);a.equal(r.official,false)});
test('changed previous cartucho field fails closed',()=>{const f=fixture();f[2]=[{...p,meta_percentual:'50.00000000'}];a.throws(()=>reconcile(...f),/Snapshots divergentes/)});
test('split remains unclassified even if two names exist',()=>{const f=fixture();f[0].comercial.vendas=[{...v,issuer:'B'}];const r=reconcile(...f);a.equal(r.classificacao_diagnostica.rateio_a_classificar.n,1);a.equal(r.classificacao_diagnostica.rateio_a_classificar.meta_centavos,'700')});
