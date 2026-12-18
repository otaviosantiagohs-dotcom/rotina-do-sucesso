# Portal Unificado do Agente — Grupo SOS

**Versão 14.0.6**

## Conteúdo deste pacote

Projeto completo para substituir o conteúdo atual do repositório GitHub. Inclui `api`, `database`, `dist`, `lib`, `public-assets`, `scripts`, `src`, `tests`, `package.json` e `vercel.json`.

## Ajustes desta versão

- Restaura a consulta SQL e a paginação de vendas usadas na versão 13.9.
- Preserva as funcionalidades comerciais e demais recursos implantados depois da 13.9.
- Isola a leitura opcional dos componentes financeiros em um savepoint para que uma falha nessa consulta não aborte a leitura das vendas.
- Atualiza a versão do projeto e deste README para 14.0.6.

## Banco de dados

A apuração comercial usa a conexão `COMERCIAL_DATABASE_URL` no ambiente de publicação e a função de sessão do banco Rotina para autenticar o usuário. O botão de verificação de conexão confirma a visibilidade básica das tabelas, mas não substitui a validação da consulta comercial completa.

As funções e tabelas de campanhas JSON continuam dependendo da migração `database/V14_0_1_Campanhas_JSON_Rotina.sql` no Supabase da Rotina. Aplique-a uma única vez no banco da Rotina. **Não execute essa migração no banco Comercial.**

## Validação

Requer Node.js 22 ou superior.

```sh
npm run build
npm test
```

O build e os testes locais não acessam o Supabase de produção. A conexão real depende das variáveis de ambiente e permissões configuradas na Vercel.
