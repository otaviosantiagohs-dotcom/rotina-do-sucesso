const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('src/index.html', 'utf8');
const sql = fs.readFileSync('V14_1_2_ROTINA_LOGIN.sql', 'utf8');

test('login distingue erro de leitura de perfil de perfil ausente/inativo', () => {
  assert.match(html, /failure\.code='PROFILE_READ_DENIED'/);
  assert.match(html, /err\?\.code==='PROFILE_READ_DENIED'/);
  assert.match(html, /err\?\.code==='PROFILE_BLOCKED'/);
});

test('mensagem do login orienta aplicação do SQL no banco Rotina', () => {
  assert.match(html, /Senha aceita, mas a leitura do perfil foi recusada pelo banco Rotina/);
  assert.match(html, /Execute o SQL de acesso ao próprio perfil/);
});

test('SQL libera somente o perfil do usuário autenticado e preserva RLS', () => {
  assert.match(sql, /RLS está desativado em public\.profiles/);
  assert.match(sql, /USING \(\(SELECT auth\.uid\(\)\) = user_id\)/);
  assert.match(sql, /portal_resultados_v13\.vinculos/);
  assert.doesNotMatch(sql, /portal_comercial|CREATE ROLE|ALTER ROLE|DROP POLICY[^;]*CASCADE/i);
});

test('delimitadores SQL estão fechados e script termina com consulta de confirmação', () => {
  assert.equal((sql.match(/\$check_login_schema\$/g)||[]).length,2);
  assert.match(sql.trim(), /FROM pg_class c\s+WHERE c\.oid = to_regclass\('public\.profiles'\);$/);
});

test('release tem versão inédita 14.1.2', () => {
  assert.match(fs.readFileSync('package.json','utf8'), /"version": "14\.1\.2"/);
  assert.match(html, /Grupo SOS — V14\.1\.2/);
});
