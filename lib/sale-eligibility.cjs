'use strict';
// Regra de status da função original Comercial public.apuracao_vendas:
// UPPER(COALESCE(status_code, raw_payload->>'cod_status', '')) NOT IN (...).
// Nunca substituir por uma lista presumida de status positivos.
const CANCELLED_STATUSES=Object.freeze(['CA','RC','CANCELADO']);
const isCancelled=status=>CANCELLED_STATUSES.includes(String(status??'').toUpperCase());
const statusFrom=(column,payload)=>column??payload?.cod_status??null;
const norm=x=>String(x??'').trim().toUpperCase();
// A função original exclui apenas a identidade comercial vazia (não exige
// usuário cadastrado). A seleção de agente aqui é para a contagem, não rateio.
function originalAgent(row,raw,branch){
 const promoter=norm(raw?.promotor??row.promoter),issuer=norm(raw?.emissor??row.issuer);
 const sigla=norm(branch?.abbreviation).replace(/\s+/g,' ');
 const gru=branch&&Object.hasOwn(branch,'abbreviation')?sigla.startsWith('GRU'):/\b(GRU|GUARULHOS)\b/i.test(branch?.name??'');
 // When there is no promoter, the issuer is the commercial identity for this
 // sale. A valid issuer must never cause the ticket to be excluded.
 return gru&&/(EDUARDA|MARIAEDU|ENTONY|ENTHONY)/.test(promoter)?issuer:(promoter||issuer);
}
function commercialEligibility(status,agent){
 return isCancelled(status)?'cancelled_status':!norm(agent)?'commercial_agent_missing':null;
}
module.exports={CANCELLED_STATUSES,isCancelled,statusFrom,originalAgent,commercialEligibility};
