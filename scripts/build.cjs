const fs=require('node:fs'); const path=require('node:path');
// Production and Preview use the same configuration and authentication checks.
const url=process.env.ROTINA_SUPABASE_URL||''; const key=process.env.ROTINA_SUPABASE_PUBLISHABLE_KEY||'';
// Remote builds fail closed if configuration is missing; local source checks still work.
if(process.env.VERCEL_ENV&&(!url||!key||!process.env.COMERCIAL_DATABASE_URL||!process.env.SUPABASE_CA_PEM||!(process.env.ROTINA_SUPABASE_SECRET_KEY||process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY)))throw Error('Configure as variáveis de integração no ambiente Vercel antes da publicação.');
if(process.env.VERCEL_ENV) require('../lib/rotina-server.cjs').serverKey(process.env);
let origin='';
if(url||key){if(!url||!key)throw Error('Configure URL e publishable da Rotina juntas.');const u=new URL(url);if(u.protocol!=='https:'||! /^[a-z0-9-]+\.supabase\.co$/.test(u.hostname)||u.pathname!=='/'||u.search||u.hash||u.username||u.password||u.port)throw Error('Use a URL HTTPS padrão do projeto Supabase.');origin=u.origin;
let valid=/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);if(!valid){try{valid=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)&&JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'}catch{}}
if(!valid)throw Error('Somente chave publishable ou anon; nunca secret/service_role.');}
let html=fs.readFileSync('src/index.html','utf8');
// Keep the source as the single deployment entry point; validate authentication
// and post-login routing before producing the Vercel output.
const legacyLogin=/#loginForm\s*\{\s*display\s*:\s*none\s*!important\s*;?\s*\}/g;
html=html.replace(legacyLogin,'#loginForm{display:block}');
const loginSubmitCount=(html.match(/\$\('#loginForm'\)\.addEventListener\('submit'/g)||[]).length;
if(!/<form\b[^>]*\bid=["']loginForm["']/.test(html)||!html.includes('authenticateReal(')||!html.includes('function loginAsUser(u)')||!html.includes('id="postLoginError"')||!html.includes("failure.code='PROFILE_READ_DENIED'")||!html.includes('function withLoginTimeout(')||loginSubmitCount!==1||/#loginForm\s*\{[^}]*display\s*:\s*none/i.test(html))throw Error('14.1.19: formulário, leitura do perfil ou limite de espera do login inválido; publicação interrompida.');
console.log('14.1.19: formulário, leitura do perfil, timeout e rota pós-autenticação validados.');
const appCodeStart=html.indexOf('const $=s=>');const appScriptOpen=html.lastIndexOf('<script>',appCodeStart);const appScriptEnd=html.indexOf('</script>',appCodeStart);const appScript=appCodeStart>=0&&appScriptOpen>=0&&appScriptEnd>appCodeStart?html.slice(appScriptOpen,appScriptEnd):'';if(!appScript.includes('function openDeleteConfirmation(action)')||!appScript.includes('function renderBroadcastRecipients()'))throw Error('14.1.19: o JavaScript principal foi encerrado antes dos handlers da página.');
console.log('14.1.19: limites do JavaScript principal validados.');
const meetingStart=html.indexOf('function openV139Meeting(');const meetingEnd=html.indexOf('\nfunction bindBI()',meetingStart);const meetingSource=meetingStart>=0&&meetingEnd>meetingStart?html.slice(meetingStart,meetingEnd):'';if(!meetingSource.includes('document.body.append(modal)')||!html.includes('.v139-meeting-modal{position:fixed;inset:0;z-index:2147483600'))throw Error('14.1.19: Modo Reunião precisa ser montado acima do painel Comercial.');
console.log('14.1.19: sobreposição global do Modo Reunião validada.');
const meetingView=fs.readFileSync('public-assets/assets/v139/views.js','utf8');if(meetingView.includes('data-scenario')||!meetingView.includes('function goalSpotlight(d,neg)')||!meetingView.includes('if(d.cap)return')||!meetingView.includes('ATINGIMENTO DA META DA LOJA'))throw Error('14.1.19: o layout de reunião precisa priorizar a meta e remover a seleção manual de cenário.');
if(!html.includes("agent:ids[0].nome")||!meetingView.includes('normalizeAgentName(ctx.agent)'))throw Error('14.1.19: associação de agente ao Modo Reunião inválida.');
console.log('14.1.19: nome canônico e comparação tolerante a acentos do agente validados.');
console.log('14.1.19: layout e prioridade de meta do Modo Reunião validados.');
if(!meetingView.includes('projectedMeta=')||!meetingView.includes('Math.round(meta/elapsedDays*monthDays)'))throw Error('14.1.19: projeção de fechamento do atingimento inválida.');
if(!meetingView.includes("line('Base projetada no fechamento',forecast)")||!meetingView.includes('known(d.projectedMeta)?money(d.projectedMeta)'))throw Error('14.1.19: projeção de fechamento deve ser exibida em reais.');
if(!fs.existsSync('api/campaigns-admin.js')||!html.includes('campaignsAdminRequest')||!html.includes("event.data?.type==='rds-campaign-json-save'"))throw Error('14.1.19: gestão autenticada de campanhas incompleta.');
const campaignApi=fs.readFileSync('api/campaigns-admin.js','utf8'),campaignFrameCheck=fs.readFileSync('public-assets/campaigns.html','utf8');if(!campaignApi.includes("req.query?.view==='results'")||!campaignApi.includes("metricType:'configured_emissions'")||!campaignApi.includes('metric.supplier_field')||!campaignApi.includes('metric.group_by')||!campaignApi.includes('metric.exclude_statuses')||!campaignApi.includes('financials.participant?.component')||!campaignApi.includes('financials.campaign_total?.component')||!html.includes("result.metricType==='configured_emissions'")||!campaignFrameCheck.includes('state.selectedCampaignConfig=payload.config||null')||!campaignFrameCheck.includes("p.status==='configuration_required'")||!campaignFrameCheck.includes('id="emissionMonth"')||!campaignFrameCheck.includes('id="emissionCampaignTotalValue"')||!campaignFrameCheck.includes('id="emissionRankingTotalValue"'))throw Error('14.1.19: consulta e regras de campanha não estão dirigidas pelo JSON.');
console.log('14.1.19: consulta de emissões e parâmetros comerciais dirigidos pelo JSON validados.');
console.log('14.1.19: consulta de campanha via API autenticada e estado sem resultados validados.');
const campaignFrame=fs.readFileSync('public-assets/campaigns.html','utf8');if(!html.includes('data-src="/campaigns.html"')||!campaignFrame.includes('Incluir campanha')||!campaignFrame.includes('Resultado anterior'))throw Error('14.1.19: tela local de campanhas, controles ou histórico ausentes.');
console.log('14.1.19: projeção de fechamento e gestão/histórico de campanhas validados.');
if(!html.includes("frame.contentWindow.postMessage(message,'*')")||!html.includes("event.source!==document.getElementById('campaignsFrame')?.contentWindow"))throw Error('14.1.19: canal seguro de mensagens para o iframe de campanhas inválido.');
if(!campaignFrame.includes('const readWithReader=')||!campaignFrame.includes('Salve o JSON no dispositivo e selecione-o novamente.')||!campaignFrame.includes('Selecionado: '+"'+selectedName+'"))throw Error('14.1.19: leitura e confirmação do arquivo JSON incompletas.');
if(!fs.readFileSync('api/campaigns-admin.js','utf8').includes("c.code==='SOS_PREMIA_2025_2026'"))throw Error('14.1.19: acesso ao histórico SOS Premia removido.');
if(!fs.readFileSync('api/campaigns-admin.js','utf8').includes("jsonConfigStatus='unavailable'")||!html.includes('jsonConfigStatus:result.jsonConfigStatus||'))throw Error('14.1.19: indisponibilidade da tabela JSON não pode bloquear campanhas existentes.');
if(!campaignFrame.includes('const readWithReader=')||!campaignFrame.includes('Salve o JSON no dispositivo e selecione-o novamente.')||!campaignFrame.includes('Selecionado: ' + "'+selectedName+'"))throw Error('14.1.19: leitura e confirmação do arquivo JSON incompletas.');
if(!campaignFrame.includes('id="jsonCampaignPaste"')||!campaignFrame.includes('updateCampaignConfigText')||!campaignFrame.includes('O navegador não conseguiu ler'))throw Error('14.1.19: alternativa de colagem do JSON ausente.');
console.log('14.1.19: tela de campanhas no mesmo domínio, leitura e alternativa de colagem JSON validadas.');
const journeySource=fs.readFileSync('lib/journey-v139.cjs','utf8');if(!journeySource.includes('const canCalculateNext=')||!journeySource.includes('nextReason=')||!journeySource.includes('faixa máxima disponível nesta configuração')||!meetingView.includes('Saldo para alcançar a meta da loja')||!meetingView.includes('d.nextReason||'))throw Error('14.1.19: faixas do agente ou mensagem da meta da loja incorretas.');
console.log('14.1.19: próxima faixa independente de pendências e contexto da loja validados.');
if(!html.includes('Array.from({length:6}')||!html.includes('meetingRequest(ym)')||!html.includes('bestHistoryAvailable:historyLoaded'))throw Error('14.1.19: histórico de seis competências anteriores não é consultado automaticamente.');
if(!meetingView.includes('6 COMPETÊNCIAS FECHADAS')||!meetingView.includes('Melhor premiação encontrada em '+"'+monthName(best.month)+'"))throw Error('14.1.19: referência histórica individual não mostra a melhor competência.');
console.log('14.1.19: melhor premiação dos seis meses anteriores validada.');

if(origin){html=html.replace('name="rotina-supabase-url" content=""',`name="rotina-supabase-url" content="${origin}"`).replace('name="rotina-supabase-publishable-key" content=""',`name="rotina-supabase-publishable-key" content="${key}"`).replace("connect-src 'none'",`connect-src 'self' ${origin} ${origin.replace('https:','wss:')}`).replace("img-src 'self' data: blob:",`img-src 'self' data: blob: ${origin}`)}
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist');fs.cpSync('public-assets','dist',{recursive:true});fs.writeFileSync('dist/index.html',html);console.log(origin?'Rotina configurada no HTML; consulta Comercial depende da API autenticada e dos vínculos aprovados.':'Build sem credenciais: login bloqueado.');
