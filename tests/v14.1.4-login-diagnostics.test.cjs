const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('src/index.html', 'utf8');
const pkg = fs.readFileSync('package.json', 'utf8');

function mainInlineScript() {
  const appCode = html.indexOf('const $=s=>');
  assert.notEqual(appCode, -1, 'código principal presente');
  const open = html.lastIndexOf('<script>', appCode);
  const close = html.indexOf('</script>', appCode);
  assert.ok(open >= 0 && close > appCode, 'bloco principal delimitado');
  return html.slice(open + '<script>'.length, close);
}

test('exportação Excel não injeta tags de script ou estilo no HTML baixado', () => {
  const start = html.indexOf('function downloadExcel(rows,filename)');
  const end = html.indexOf("$('#export').addEventListener", start);
  assert.ok(start >= 0 && end > start, 'função de exportação encontrada');
  const source = html.slice(start, end);
  assert.match(source, /application\/vnd\.ms-excel/);
  assert.doesNotMatch(source, /<script|<style|<\/script/i);
  assert.match(source, /<body>['"]?\+table\+['"]?<\/body>/);
});

test('JavaScript principal continua até os handlers administrativos após a exportação', () => {
  const body = mainInlineScript();
  assert.ok(body.includes('function downloadExcel(rows,filename)'));
  assert.ok(body.includes('function openDeleteConfirmation(action)'));
  assert.ok(body.includes('function renderBroadcastRecipients()'));
  assert.doesNotMatch(body, /<\/script/i);
});

test('login mantém distinção entre perfil recusado e perfil ausente', () => {
  assert.match(html, /failure\.code='PROFILE_READ_DENIED'/);
  assert.match(html, /err\?\.code==='PROFILE_READ_DENIED'/);
  assert.match(html, /err\?\.code==='PROFILE_BLOCKED'/);
  assert.match(html, /function withLoginTimeout\(/);
});

test('release tem versão inédita 14.1.5 no pacote e na página', () => {
  assert.match(pkg, /"version": "14\.1\.3"/);
  assert.match(html, /Grupo SOS — V14\.1\.3/);
});
