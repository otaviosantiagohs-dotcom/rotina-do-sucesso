const test=require('node:test');
const assert=require('node:assert/strict');
const {mapTicket}=require('../lib/wintour-payload.cjs');
const {originalAgent}=require('../lib/sale-eligibility.cjs');
const {automaticBindingAssignments}=require('../lib/commercial-access.cjs');

test('lead time obtém início do serviço pela primeira partida quando a coluna está vazia',()=>{
 const row={id:'sale-1',issue_date:'2026-12-01',company_id:'company',branch_id:'branch',issuer:'ALICE',promoter:'ALICE'};
 const p={roteiro:{aereo:{trecho:[{data_partida:'18/12/2026',data_chegada:'18/12/2026'}]}}};
 const mapped=mapTicket(row,p);
 assert.equal(mapped.service_start_date,'2026-12-18');
 assert.equal(mapped.segments[0].departureDate,'2026-12-18');
});

test('emissor é identidade comercial válida quando promotor está vazio',()=>{
 assert.equal(originalAgent({issuer:'ALICE',promoter:null}), 'ALICE');
});

test('vínculo automático exige nome único e não troca uma unidade ativa',()=>{
 const ledger=[
  {id:'1',unit:'C|B',unitLabel:'SOS - BEL',issuer:'ALICE',promoter:'ALICE',counted:true},
  {id:'2',unit:'C|B',unitLabel:'SOS - BEL',issuer:'BOB',promoter:'BOB',counted:true},
  {id:'3',unit:'C|B',unitLabel:'SOS - BEL',issuer:'CAROL',promoter:'CAROL',counted:true}
 ];
 const users=[
  {user_id:'a',username:'alice',ativo:false,role:'colaborador'},
  {user_id:'b',username:'bob',ativo:true,unidade:'C|OTHER',role:'colaborador'},
  {user_id:'c1',username:'carol',role:'colaborador'},
  {user_id:'c2',username:'CAROL',role:'captador'}
 ];
 assert.deepEqual(automaticBindingAssignments(ledger,users),[
  {user_id:'a',unidade:'C|B',agente:'ALICE'}
 ]);
});
