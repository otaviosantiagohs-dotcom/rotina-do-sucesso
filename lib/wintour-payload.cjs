'use strict';
// Canonical, server-only mapping. Never serialize the original customer payload.
const text=v=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const list=v=>Array.isArray(v)?v:v&&typeof v==='object'?[v]:[];
function payload(v){if(typeof v==='string')v=JSON.parse(v);return object(v);}
function financialItems(raw){const p=payload(raw);return list(p.valores).flatMap(g=>list(g.item)).map(i=>({codigo:text(i.codigo),valor:text(i.valor)})).filter(i=>i.codigo);}
function saleDetails(raw){const p=payload(raw),r=object(p.roteiro),air=list(r.aereo?.trecho),h=object(r.hotel);const segments=air.map(t=>({origin:text(t.aeroporto_origem),destination:text(t.aeroporto_destino),airline:text(t.cia_iata),flight:text(t.numero_voo),departureDate:text(t.data_partida),departureTime:text(t.hora_partida),arrivalDate:text(t.data_chegada),arrivalTime:text(t.hora_chegada)}));const route=segments.length?segments.map(t=>[t.origin,t.destination].filter(Boolean).join('/')).filter(Boolean).join(' · '):text(p.rota_resumida);return {codigo_produto:text(p.codigo_produto),grupo_produto:text(p.grupo_produto),motivo_viagem:text(p.motivo_viagem),airline_iata:text(p.cia_iata),gerente:text(p.gerente),route,segments,hotel:Object.keys(h).length?{checkIn:text(h.dt_check_in),checkOut:text(h.dt_check_out),guests:text(h.nr_hospedes),rooms:text(h.nr_apts),roomType:text(h.tipo_apt),meal:text(h.reg_alimentacao)}:null,canal_captacao:text(p.canal_captacao),posto:text(p.id_posto_atendimento)};}
function buyer(raw){const c=object(payload(raw).dados_princ_cli);return {id:text(c.uid),name:text(c.razao_social)||text(c.nome_fantasia),phone:text(c.celular)||text(c.tel),email:text(c.email),birth:text(c.data_nascimento)||null};}
module.exports={financialItems,saleDetails,buyer};
