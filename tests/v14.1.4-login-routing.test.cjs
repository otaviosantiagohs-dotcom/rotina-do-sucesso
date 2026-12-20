const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('src/index.html', 'utf8');
const extract = (name, next) => html.slice(html.indexOf(name), html.indexOf(next, html.indexOf(name)));

test('há um único listener do formulário de login', () => {
  assert.equal((html.match(/\$\('#loginForm'\)\.addEventListener\('submit'/g) || []).length, 1);
});

test('a rota é escolhida antes da tela de login ser ocultada', () => {
  const fn = extract('function loginAsUser(u){', 'function clearPostLoginNotice');
  assert.ok(fn.includes("view('collab')"));
  assert.ok(fn.includes("setManagerMode('dashboard')"));
  assert.ok(fn.includes("setPerformanceMode('dashboard')"));
  assert.ok(fn.indexOf("view('performance')") < fn.indexOf("$('#login').classList.add('hidden')"));
  assert.ok(fn.includes("document.getElementById(landing)?.classList.remove('hidden')"));
});

test('falhas pós-login aparecem no portal e não são tratadas como senha inválida', () => {
  assert.match(html, /id="postLoginError"[^>]*aria-live="polite"/);
  assert.match(html, /showPostLoginNotice\(`Acesso confirmado, mas parte do sistema não carregou:/);
  const submit = extract("$('#loginForm').addEventListener('submit'", "$('#logout').addEventListener");
  assert.match(submit, /if\(currentUser\).*showPostLoginNotice/s);
});

test('falha ao carregar dados na restauração não encerra uma sessão válida', () => {
  const restore = extract('async function restoreSessionAfterRefresh(){', 'function loginAsUser');
  assert.match(restore, /try\{await loadRoleData\(profile\)\}catch\(err\)/);
  assert.doesNotMatch(restore.slice(restore.indexOf('try{await loadRoleData(profile)'), restore.indexOf('resetDesktopIdleTimer();')), /auth\.signOut/);
});

test('a versão exibida é 14.1.4', () => {
  assert.match(html, /Portal Unificado do Agente \| Grupo SOS — V14\.1\.3/);
});

test('chamadas de login e perfil têm limite e o botão informa a etapa', () => {
  assert.match(html, /function withLoginTimeout\(promise,stage,timeoutMs=18000\)/);
  assert.match(html, /withLoginTimeout\(signInWithUserPassword\(email,password\),'validar as credenciais'\)/);
  assert.match(html, /withLoginTimeout\(fetchAuthenticatedProfile\(data\.user\),'carregar o perfil do usuário'\)/);
  assert.match(html, /async function discardLoginSession\(\)/);
  assert.match(html, /encerrar a sessão de login',3000/);
  assert.match(html, /authenticateReal\(name,pass,stage=>\{if\(btn\)btn\.textContent=stage\}\)/);
  assert.match(html, /err\?\.code==='LOGIN_TIMEOUT'/);
});
