# Portal Unificado do Agente — versão 14.1.1

Esta atualização corrige o diagnóstico do login: quando a senha é aceita, mas o Supabase não permite ler o perfil em `public.profiles`, a tela informa que a consulta foi recusada e orienta a aplicar a política de acesso do projeto **Rotina**. Perfil inexistente/inativo continua sendo tratado separadamente. O restante do portal, inclusive o Modo Reunião e a conexão Comercial, foi preservado da versão 14.1.0.

## Arquivos desta entrega

- `Portal_14_1_1_GitHub.zip`: conteúdo para enviar à raiz do GitHub.
- `README_14_1_1.md`: estas instruções.
- `V14_1_1_ROTINA_LOGIN.sql`: SQL curto e exclusivo para corrigir a leitura do perfil no login.

O arquivo SQL é entregue à parte. Não o coloque no GitHub, e não o execute no Supabase Comercial.

## Aplicar a correção

1. No projeto Supabase da **Rotina**, abra o SQL Editor e crie uma consulta nova.
2. Abra `V14_1_1_ROTINA_LOGIN.sql`, copie o arquivo inteiro, cole na consulta nova e execute. A última consulta retorna `rls_ativo`, `select_concedido` e `politica_propria_criada`; as três devem ficar `true`.
3. Substitua os arquivos do repositório pelo conteúdo do ZIP, faça commit e aguarde a implantação **Preview** no Vercel.
4. Tente entrar novamente. Se ainda não entrar, a tela agora diferencia leitura de perfil recusada de perfil inexistente/inativo.

O SQL confere se está no banco da Rotina, mantém RLS ativo e autoriza cada pessoa a ler somente a própria linha de perfil. Não cria usuários, não altera senhas e não modifica o Comercial.

## Publicação

O ZIP contém somente arquivos para o repositório: código, testes, scripts, recursos públicos, configurações e este README. Não inclui `dist`, APK, credenciais, `.env` ou arquivos SQL. O Vercel deve executar `npm run build` e publicar `dist`.

Mantenha no ambiente **Preview** do Vercel as variáveis já utilizadas pelo projeto: `ROTINA_SUPABASE_URL`, `ROTINA_SUPABASE_PUBLISHABLE_KEY`, `ROTINA_SUPABASE_SECRET_KEY` (servidor), `COMERCIAL_DATABASE_URL` e `SUPABASE_CA_PEM`.

A revisão local valida o código e o build, mas não autentica contra seu projeto real; essa confirmação depende do Preview conectado às variáveis corretas.
