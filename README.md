# Portal Unificado do Agente — versão 14.1.0

Esta versão preserva os recursos da 14.0.8, incluindo o Modo Reunião, e corrige a transição após a autenticação. Se a senha for aceita e uma etapa de navegação ou carregamento falhar, o portal permanece aberto no perfil correspondente e apresenta a falha dentro da tela logada. Erros ao carregar dados não encerram a sessão.

## Publicação pelo GitHub e Vercel Preview

1. Descompacte o ZIP e envie **o conteúdo da pasta** para a raiz do repositório GitHub conectado ao projeto.
2. Faça o commit e acompanhe a implantação no ambiente **Preview** do Vercel.
3. O Vercel deve executar `npm run build` e publicar a pasta `dist` gerada nesse processo.
4. Confira as variáveis no ambiente **Preview** do projeto Vercel: `ROTINA_SUPABASE_URL`, `ROTINA_SUPABASE_PUBLISHABLE_KEY`, `ROTINA_SUPABASE_SECRET_KEY` (somente servidor), `COMERCIAL_DATABASE_URL` e `SUPABASE_CA_PEM`.

Não envie `dist`, APK, credenciais, `.env` ou arquivos SQL ao GitHub. O ZIP contém somente os arquivos que devem ser enviados ao repositório; os SQLs são entregues separadamente.

## SQL e bancos Supabase

- `V14_1_0_ROTINA.sql` é para o projeto Supabase **Rotina**. Ele adiciona a política restrita para cada usuário ler o próprio perfil e reaplica de forma idempotente as funções/tabela usadas pelo Modo Reunião e pelas origens de resultado. Faça backup e execute no SQL Editor do banco Rotina, nunca no Comercial. O script valida as estruturas esperadas e aborta se não identificar o banco.
- Nenhum SQL novo é necessário no projeto **Comercial**: a conexão e a leitura comercial já foram confirmadas. Não execute o SQL de permissões anterior novamente para corrigir o redirecionamento do login; ele não controla a autenticação da Rotina.

O SQL da Rotina preserva as demais políticas de `profiles`; sua política nova libera somente a linha cujo `user_id` corresponde ao `auth.uid()` autenticado. A parte de calendário usa as funções `v139_meeting_save` e `v139_meeting_update` já adotadas pelo front-end.

## Revisão realizada

- Conferido o fluxo de autenticação, leitura de perfil, sessão restaurada, seleção de rota por perfil e submissão do formulário. Há um único listener de envio para `loginForm`.
- Comparada a base da aplicação com a 14.0.8, que preserva as funções trabalhadas no Modo Reunião.
- O redirecionamento agora termina antes de a tela de login ser escondida; uma falha em componentes opcionais não bloqueia a entrada.
- O pacote não inclui SQL, APK, credenciais ou a pasta de build `dist`.

Versão do código: `14.1.0`. Após o deploy Preview, confirme o login com um usuário de cada perfil disponível. A execução local não tem credenciais nem acesso ao projeto Vercel/Supabase, então o teste de autenticação real depende do Preview conectado.
