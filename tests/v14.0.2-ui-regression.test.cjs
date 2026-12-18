'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('src/index.html','utf8');
const decodeFrames=()=>[...html.matchAll(/<iframe[^>]*data-src="data:text\/html;base64,([^"]+)/g)].map(m=>Buffer.from(m[1],'base64').toString('utf8'));
test('ranking images have bounded dimensions and cannot expand the Top 5 panel',()=>{
 const live=decodeFrames()[1];
 assert.match(live,/\.rds-entity-image\{[^}]*width:30px;[^}]*height:30px;[^}]*max-width:30px/);
 assert.match(live,/\.p-rank\{overflow:hidden;min-width:0\}/);
});
test('campaign import shows the chosen file and has a FileReader fallback',()=>{
 const campaigns=decodeFrames()[0];
 assert.match(campaigns,/Selecionado: '\+selectedName/);
 assert.match(campaigns,/new FileReader\(\)/);
 assert.match(campaigns,/O JSON ultrapassa 256 KB/);
});
test('calendar day selection updates only its detail panel',()=>{
 assert.match(html,/id="rdsCalendarDayDetails"/);
 assert.match(html,/root\.querySelectorAll\('\[data-cal-day\]'\)\.forEach\(b=>b\.onclick=\(\)=>\{state\.day=b\.dataset\.calDay;/);
 assert.match(html,/details\.innerHTML='<h2>'\+esc\(ISO\(state\.day\)\)/);
});
test('progress feedback is present in parent and both embedded modules',()=>{
 assert.ok(html.includes('rdsGlobalProgress'));
 assert.equal(decodeFrames().filter(x=>x.includes('rdsGlobalProgress')).length,2);
});
test('results failures retain actionable stage and connection guidance',()=>{
 assert.match(html,/result\?\.stage==='commercial_sales'\?' Confira a conexão Comercial/);
 assert.match(html,/Falha ao consultar resultados:/);
});
