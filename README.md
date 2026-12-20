# Portal Unificado do Agente — versão 14.1.6

## Correção do Modo Reunião individual

- Corrigido o vínculo entre o nome exibido no painel e o nome do agente retornado pela apuração. O Modo Reunião agora recebe o nome canônico associado ao registro selecionado.
- A busca individual aceita diferenças de acentuação, maiúsculas/minúsculas e espaços, mantendo a unidade como parte obrigatória da correspondência. Isso evita abrir dados de outro agente ou loja.
- A consulta comercial e o banco de dados não foram alterados; esta correção é somente no código da aplicação. Não é necessário executar SQL.

## Aplicar

Substitua os arquivos do repositório pelo conteúdo de `Portal_14_1_6_GitHub.zip`, faça commit e confira o deploy **Preview** no Vercel. O ZIP contém apenas os arquivos de publicação e configuração do projeto; não inclui `dist`, SQL, APK, credenciais, `.env` ou `node_modules`.
