# Portal Unificado do Agente — versão 14.1.2

Esta atualização evita que o login fique indefinidamente carregando. As chamadas de autenticação e leitura do perfil têm limite de espera; o botão informa a etapa atual e apresenta uma mensagem se a conexão exceder o limite. A atualização de último acesso não bloqueia a entrada. A mensagem também diferencia falha de leitura de perfil inexistente/inativo.

O restante do portal, incluindo o Modo Reunião e a conexão Comercial, foi preservado da versão 14.1.1.

## Arquivos desta entrega

- `Portal_14_1_2_GitHub.zip`: conteúdo para enviar à raiz do GitHub.
- `README_14_1_2.md`: estas instruções.
- `V14_1_2_ROTINA_LOGIN.sql`: SQL curto para leitura do próprio perfil no login.

O SQL é entregue à parte. Não o coloque no GitHub e não o execute no Supabase Comercial.

## Aplicar

1. No SQL Editor do projeto Supabase da **Rotina**, abra uma consulta nova e execute o arquivo `V14_1_2_ROTINA_LOGIN.sql` inteiro. A consulta final verifica a política, com `FROM pg_class c` incluído.
2. Substitua no GitHub os arquivos pelos conteúdos do ZIP, faça commit e aguarde o deploy **Preview** no Vercel.
3. Atualize a página do portal e tente entrar. Se a chamada exceder 18 segundos, o login exibirá a etapa que parou e uma mensagem em vez de permanecer carregando.

O SQL valida que está no projeto Rotina, mantém RLS ativo e permite que cada usuário leia somente a própria linha em `public.profiles`. Não altera usuários, senhas, dados comerciais ou políticas de outras linhas.

## Conteúdo do ZIP

Somente arquivos para o repositório: código, testes, scripts, recursos públicos, configurações e README. Não inclui `dist`, APK, credenciais, `.env` ou SQL. O Vercel deve executar `npm run build` e publicar `dist`.

Mantenha no ambiente **Preview** do Vercel as variáveis já usadas pelo projeto: `ROTINA_SUPABASE_URL`, `ROTINA_SUPABASE_PUBLISHABLE_KEY`, `ROTINA_SUPABASE_SECRET_KEY` (servidor), `COMERCIAL_DATABASE_URL` e `SUPABASE_CA_PEM`.

Os testes e o build são locais; a autenticação real ainda depende do deploy Preview conectado ao Supabase.
