const fs=require('node:fs'); const path=require('node:path');
// Production and Preview use the same configuration and authentication checks.
const url=process.env.ROTINA_SUPABASE_URL||''; const key=process.env.ROTINA_SUPABASE_PUBLISHABLE_KEY||'';
if(!url||!key)throw Error('Build interrompido: configure ROTINA_SUPABASE_URL e ROTINA_SUPABASE_PUBLISHABLE_KEY. Sem essas variáveis o login não funciona; não publique um dist sem configuração.');
// Remote builds fail closed if configuration is missing; local source checks still work.
if(process.env.VERCEL_ENV&&(!url||!key||!process.env.COMERCIAL_DATABASE_URL||!process.env.SUPABASE_CA_PEM||!(process.env.ROTINA_SUPABASE_SECRET_KEY||process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY)))throw Error('Configure as variáveis de integração no ambiente Vercel antes da publicação.');
if(process.env.VERCEL_ENV) require('../lib/rotina-server.cjs').serverKey(process.env);
let origin='';
if(url||key){if(!url||!key)throw Error('Configure URL e publishable da Rotina juntas.');const u=new URL(url);if(u.protocol!=='https:'||! /^[a-z0-9-]+\.supabase\.co$/.test(u.hostname)||u.pathname!=='/'||u.search||u.hash||u.username||u.password||u.port)throw Error('Use a URL HTTPS padrão do projeto Supabase.');origin=u.origin;
let valid=/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);if(!valid){try{valid=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)&&JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'}catch{}}
if(!valid)throw Error('Somente chave publishable ou anon; nunca secret/service_role.');}
let html=fs.readFileSync('src/index.html','utf8');
// 4.4: normalize both the original candidate and the corrected source.
// Only change the legacy demo CSS and version label, never authentication.
const legacyLogin=/#loginForm\s*\{\s*display\s*:\s*none\s*!important\s*;?\s*\}/g;
html=html.replace(legacyLogin,'#loginForm{display:block}').replace(/Portal Unificado do Agente \| Grupo SOS — V12\.4/g,'Portal Unificado do Agente | Grupo SOS — V13');
if(!/<form\b[^>]*\bid=["']loginForm["']/.test(html)||!html.includes('authenticateReal(')||/#loginForm\s*\{[^}]*display\s*:\s*none/i.test(html)||html.includes('Grupo SOS — V12.4'))throw Error('V13: formulário real ausente ou oculto; publicação interrompida.');
console.log('V13 4.4 LOGIN FIX: formulário real preservado e CSS legado corrigido.');

if(origin){html=html.replace('name="rotina-supabase-url" content=""',`name="rotina-supabase-url" content="${origin}"`).replace('name="rotina-supabase-publishable-key" content=""',`name="rotina-supabase-publishable-key" content="${key}"`).replace("connect-src 'none'",`connect-src 'self' ${origin} ${origin.replace('https:','wss:')}`).replace("img-src 'self' data: blob:",`img-src 'self' data: blob: ${origin}`)}
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist');fs.cpSync('public-assets','dist',{recursive:true});fs.writeFileSync('dist/index.html',html);console.log(origin?'Rotina configurada no HTML; consulta Comercial depende da API autenticada e dos vínculos aprovados.':'Build sem credenciais: login bloqueado.');
