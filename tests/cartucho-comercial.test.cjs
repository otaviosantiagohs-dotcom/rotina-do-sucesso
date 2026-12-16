const {test}=require('node:test');const a=require('node:assert/strict');const {summarizeCartucho}=require('../lib/cartucho-comercial.cjs');
const t={company_id:'c',branch_id:'b',year:2026,month:11,target_value:'30000.00'};
const p={company_id:'c',branch_id:'b',year:2026,month:11,agent_name:'A',dias_ferias:10,patente:'TENENTE',meta_percentual:'50.00000000',valida_crm:false,data_inicio_tenente:null};
test('commercial allocation uses exact percent and vacation days',()=>{const r=summarizeCartucho('2026-11',[p],[t]);a.equal(r.meta_individual_nominal_centavos,'1500000');a.equal(r.meta_individual_proporcional_simulada_centavos,'1000000');a.deepEqual(r.issues,{});a.equal(r.official,false)});
test('missing CRM or promotion date is not silently assumed',()=>{const {valida_crm,data_inicio_tenente,...q}=p;const r=summarizeCartucho('2026-11',[q],[t]);a.equal(r.issues.crm_nao_informado,1);a.equal(r.issues.data_tenente_nao_exportada,1)});
test('duplicate agent same company and branch fails',()=>a.throws(()=>summarizeCartucho('2026-11',[p,{...p,agent_name:' a '}],[t])));
test('same name in different branches stays separate',()=>a.equal(summarizeCartucho('2026-11',[p,{...p,branch_id:'z'}],[t,{...t,branch_id:'z'}]).agents,2));
test('revision independent of row order and sensitive to CRM',()=>{const p2={...p,agent_name:'B'};const r=x=>summarizeCartucho('2026-11',x,[t]).revision;a.equal(r([p,p2]),r([p2,p]));a.notEqual(r([p]),r([{...p,valida_crm:true}]))});
test('invalid percentage and wrong period rejected',()=>{a.throws(()=>summarizeCartucho('2026-11',[{...p,meta_percentual:'101'}],[t]));a.throws(()=>summarizeCartucho('2026-12',[p],[t]))});
