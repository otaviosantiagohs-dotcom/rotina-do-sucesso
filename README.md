# Portal Unificado do Agente — versão 14.1.17

## Campanha CNTACORDO

- A campanha de contagem consulta ao vivo o banco Comercial, em modo somente leitura, usando o período gravado na configuração JSON.
- Conta vendas cujo fornecedor seja `CNTACORDO`, exclui status cancelados e atribui cada emissão ao campo **emissor** da venda.
- Exibe os 10 maiores totais e destaca os 5 primeiros; a consulta é recalculada ao abrir a campanha.
- Performance pode selecionar um emissor. A pessoa vinculada vê seu total individual e o ranking previsto na configuração.
- O resultado é calculado na consulta; não precisa preencher `campaign_results` manualmente e não requer SQL.
- Campanhas anteriores, incluindo SOS Premia, continuam na consulta autenticada existente.

## Publicação

Envie o conteúdo de `Portal_14_1_17_GitHub.zip` à raiz do repositório GitHub e publique em **Preview** no Vercel. O ZIP não contém SQL, APK, `dist`, `.env` ou `node_modules`.

A API usa as variáveis Comerciais já exigidas pelo build e a conexão somente leitura `portal_comercial`. Se a campanha abrir com erro de conexão, revise no Preview do Vercel `COMERCIAL_DATABASE_URL` e `SUPABASE_CA_PEM`. Não execute SQL para esta versão.
