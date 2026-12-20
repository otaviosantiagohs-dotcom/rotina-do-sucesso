# Portal Unificado do Agente — versão 14.1.4

## Correção desta versão

O navegador estava encerrando o JavaScript principal no meio do arquivo porque o HTML de exportação Excel continha uma tag `</script>`. Isso fazia o restante do código aparecer como texto no final da página e interrompia funcionalidades da tela. A exportação agora contém apenas a tabela; a barra de carregamento continua na página do portal. O build também verifica que os handlers posteriores ao trecho de exportação permanecem dentro do JavaScript principal.

A versão preserva os recursos implantados anteriormente, incluindo o Modo Reunião, conexão Comercial e os diagnósticos de login. **Esta correção é no código do portal; não precisa executar SQL.** A política de leitura do próprio perfil já foi confirmada anteriormente no Supabase da Rotina.

## Arquivos

- `Portal_14_1_3_GitHub.zip`: conteúdo para enviar à raiz do repositório GitHub.
- `README_14_1_3.md`: instruções e histórico da versão.

## Aplicar

1. Substitua os arquivos do repositório pelo conteúdo do ZIP e faça commit.
2. Aguarde o deploy **Preview** no Vercel.
3. Atualize a página do Preview e confirme que o código não aparece no final e que o login entra no painel.

O ZIP não contém `dist`, APK, credenciais, `.env` ou arquivos SQL. O Vercel deve executar `npm run build` e publicar `dist`. As variáveis já usadas pelo projeto devem continuar configuradas no ambiente **Preview**.

## Verificações feitas

Os testes de regressão verificam os limites de login, o roteamento após autenticação, os delimitadores do JavaScript principal e o HTML da exportação Excel. O build bloqueia a publicação se handlers do portal ficarem fora do script principal. A autenticação real ainda precisa ser confirmada no deploy Preview conectado ao Supabase.
