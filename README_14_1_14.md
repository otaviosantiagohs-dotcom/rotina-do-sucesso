# Portal Unificado do Agente — versão 14.1.14

## Correção da importação de campanhas

- A tela de campanhas agora é servida em `/campaigns.html`, no mesmo domínio do portal, em vez de ser aberta como um documento `data:`. Isso mantém o seletor de arquivos e a leitura JSON no contexto normal do navegador.
- A leitura usa `FileReader` com alternativa por `file.text()`, mostra o nome selecionado e libera **Incluir campanha** após validar o JSON.
- Mantidos o salvamento autenticado, o controle de visibilidade, o histórico SOS Premia, a campanha de teste CNTACORDO e as correções anteriores do Modo Reunião.

## Publicação

Envie o conteúdo de `Portal_14_1_14_GitHub.zip` ao GitHub e publique em **Preview** no Vercel. O ZIP contém `public-assets/campaigns.html` e não contém SQL, APK, `dist`, `.env` ou `node_modules`. Não há SQL novo nesta versão.

Depois da publicação, baixe o arquivo JSON CNTACORDO para o dispositivo e selecione-o na gestão de campanhas.
