'use strict';
// Canonical, server-only mapping. Never serialize the original customer payload.
const {statusFrom,originalAgent}=require('./sale-eligibility.cjs');
const text=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const list=v=>Array.isArray(v)?v:v&&typeof v==='object'?[v]:[];
function payload(v){if(typeof v==='string')v=JSON.parse(v);return object(v);}
function asPayload(v){try{const p=payload(v);return Object.keys(p).length?p:null;}catch{return null;}}
function hasFinancialItems(p){return !!p&&Object.hasOwn(p,'valores')&&(Array.isArray(p.valores)||!!p.valores&&typeof p.valores==='object');}
function isoDate(v){const s=text(v);if(/^\d{2}\/\d{2}\/\d{4}$/.test(s))return s.split('/').reverse().join('-');if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);return null;}
// Normalized database identity and status take priority; Wintour is the fallback
// for fields that were not projected or granted. Never expose raw customer data.
function mapTicket(row,p,classification={},branch){
 const raw=p||{},details=p?saleDetails(p):{};
 const choose=(...values)=>values.find(v=>v!=null&&String(v).trim()!=='')??null;
 return {ticket_id:row.id,external_id:choose(row.external_id,raw.idv_externo),company_id:row.company_id,branch_id:row.branch_id,issue_date:row.issue_date,launch_date:isoDate(raw.data_lancamento),
 net_profit:choose(row.net_profit),status_code:statusFrom(row.status_code,raw),commercial_agent:originalAgent(row,raw,branch),accounting_status:choose(row.accounting_status,raw.situacao_contabil),currency:choose(row.currency,raw.moeda),issuer:choose(row.issuer,raw.emissor),promoter:choose(row.promoter,raw.promotor),supplier:choose(row.supplier,raw.codigo_fornecedor,raw.fornecedor),observation:choose(row.observacao,row.observation,row.observations,row.obs,row.comentario,row.comments,row.remarks,row.nota,row.notes,raw.observacao,raw.observation,raw.observations,raw.obs,raw.comentario,raw.comments,raw.remarks,raw.nota,raw.notes,raw.observacoes,raw.comentarios),
 service_start_date:isoDate(row.service_start_date)||isoDate(raw.dt_inicio_servicos)||(details.segments||[]).map(s=>isoDate(s.departureDate)).filter(Boolean).sort()[0]||null,service_end_date:isoDate(row.service_end_date)||isoDate(raw.dt_fim_servicos),rota_resumida:choose(row.rota_resumida,raw.rota_resumida),canal_venda:choose(row.canal_venda,raw.canal_venda),forma_de_pagamento:choose(row.forma_de_pagamento,raw.forma_de_pagamento),
 ...details,airline_iata:choose(details.airline_iata,row.airline_iata),codigo_produto:choose(details.codigo_produto,classification.codigo_produto),grupo_produto:choose(details.grupo_produto,classification.grupo_produto),motivo_viagem:choose(details.motivo_viagem,classification.motivo_viagem)};
}
function financialItems(raw){const p=payload(raw);return list(p.valores).flatMap(g=>list(g.item)).map(i=>({codigo:text(i.codigo),valor:text(i.valor)})).filter(i=>i.codigo);}
function saleDetails(raw){const p=payload(raw),r=object(p.roteiro),air=list(r.aereo?.trecho),h=object(r.hotel);const segments=air.map(t=>({origin:text(t.aeroporto_origem),destination:text(t.aeroporto_destino),airline:text(t.cia_iata),flight:text(t.numero_voo),departureDate:isoDate(t.data_partida)||text(t.data_partida),departureTime:text(t.hora_partida),arrivalDate:isoDate(t.data_chegada)||text(t.data_chegada),arrivalTime:text(t.hora_chegada)}));const route=segments.length?segments.map(t=>[t.origin,t.destination].filter(Boolean).join('/')).filter(Boolean).join(' · '):text(p.rota_resumida);return {codigo_produto:text(p.codigo_produto),grupo_produto:text(p.grupo_produto),motivo_viagem:text(p.motivo_viagem),observation:text(p.observacao)||text(p.observation)||text(p.observations)||text(p.obs)||text(p.comentario)||text(p.comments)||text(p.remarks)||text(p.nota)||text(p.notes)||text(p.observacoes)||text(p.comentarios),airline_iata:text(p.cia_iata),gerente:text(p.gerente),route,segments,hotel:Object.keys(h).length?{checkIn:text(h.dt_check_in),checkOut:text(h.dt_check_out),guests:text(h.nr_hospedes),rooms:text(h.nr_apts),roomType:text(h.tipo_apt),meal:text(h.reg_alimentacao)}:null,canal_captacao:text(p.canal_captacao),posto:text(p.id_posto_atendimento)};}
function buyer(raw){const c=object(payload(raw).dados_princ_cli);return {id:text(c.uid),name:text(c.razao_social)||text(c.nome_fantasia),phone:text(c.celular)||text(c.tel),email:text(c.email),birth:text(c.data_nascimento)||null};}
module.exports={financialItems,saleDetails,buyer,asPayload,hasFinancialItems,mapTicket};
