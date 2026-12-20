# Portal Unificado do Agente — versão 14.1.16

## Consulta de campanhas

- A leitura dos resultados da campanha agora passa pela API autenticada do portal, usando a chave do servidor Rotina. A tela deixa de consultar diretamente pelo navegador as tabelas `campaigns`, `campaign_user_links` e `campaign_results`, evitando que políticas RLS de leitura apresentem uma campanha já cadastrada como indisponível.
- A consulta confirma o vínculo individual no servidor; Performance pode consultar participantes disponíveis.
- Quando a campanha existe, mas ainda não há linhas de resultado em `campaign_results`, a tela informa que a campanha foi incluída e que os resultados ainda não foram carregados. Isso distingue falta de dados de campanha inexistente.
- Preservadas a importação JSON, o histórico SOS Premia, o Modo Reunião e os ajustes anteriores.

## Limite desta correção

O JSON CNTACORDO cadastra a configuração e o período da campanha. Ele não preenche por si só `campaign_results` e não contém regra suficiente para atribuir emissões às contas da Wintour. Portanto, esta versão corrige a consulta autenticada e a mensagem de estado; o ranking só aparecerá quando houver resultados carregados para a campanha. Não foi incluído SQL novo.

## Publicação

Envie o conteúdo de `Portal_14_1_16_GitHub.zip` ao GitHub e publique em **Preview** no Vercel. O ZIP contém somente arquivos do portal para GitHub e este README; não inclui SQL, APK, `dist`, `.env` ou `node_modules`.
