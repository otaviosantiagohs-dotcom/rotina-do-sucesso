# Portal Unificado do Agente — versão 14.1.4

## Correção desta versão

O Modo Reunião era criado dentro do painel Comercial. Esse painel pode formar uma camada de empilhamento própria ou limitar elementos fixos, fazendo a reunião aparecer por trás das telas abertas. Agora o modal é anexado diretamente ao `document.body`, fora do painel, e usa uma camada superior para cobrir a interface inteira. Ao fechar, a rolagem é restaurada e o foco retorna ao botão que abriu a reunião.

Esta versão preserva as correções de login e da versão 14.1.3, que impediu o JavaScript principal de ser encerrado pela marcação HTML da exportação Excel. **Não é necessário executar SQL para estas correções.**

## Arquivos

- `Portal_14_1_4_GitHub.zip`: conteúdo para enviar à raiz do repositório GitHub.
- `README_14_1_4.md`: instruções e resumo da versão.

## Aplicar

1. Substitua os arquivos do repositório pelo conteúdo do ZIP e faça commit.
2. Aguarde o deploy **Preview** no Vercel.
3. Abra o Preview e confirme que o Modo Reunião cobre as telas abertas e pode ser fechado normalmente.

O ZIP não contém `dist`, APK, credenciais, `.env` ou arquivos SQL. O Vercel deve executar `npm run build` e publicar `dist`. Mantenha as variáveis de ambiente já usadas pelo projeto configuradas no ambiente **Preview**.
