# Portal Unificado do Agente — Grupo SOS

**Versão 14.0.2**

## Ajustes desta versão

- Corrige a proporção das imagens do ranking da Arena ao Vivo, evitando que logos e avatares cubram o Top 5.
- Atualiza a seleção de dias do Calendário Operacional sem reconstruir toda a tela; os compromissos do dia são atualizados no próprio painel.
- Torna a leitura de arquivo de campanha compatível com navegadores que falham em `File.text()`, apresenta o nome escolhido imediatamente e organiza os controles em telas menores.
- Adiciona uma barra de progresso discreta nas ações e requisições nos módulos principal, Arena e Campanhas.
- Melhora a mensagem de erro da prévia comercial, informando a etapa da falha e a verificação correspondente, sem expor detalhes internos do banco.
- Substitui o avatar do Player por uma imagem com transparência real, preservando o caminho esperado pelo catálogo.

## Banco de dados

As funções e tabelas de campanhas JSON continuam dependendo da migração `database/V14_0_1_Campanhas_JSON_Rotina.sql` no Supabase da Rotina. Aplique uma única vez no banco da Rotina de Sucesso. **Não executar no banco Comercial.** O pacote não inclui arquivo JSON de campanha de exemplo.

A consulta de resultados comerciais depende das credenciais e permissões de leitura configuradas no ambiente de publicação. A mensagem agora identifica a etapa que falhou; o acesso ao banco real não está incluído neste código local.

## Build e validação local

Requer Node.js 22 ou superior.

```sh
npm run build
npm test
```

O build local sem credenciais valida os arquivos, mas não consulta os bancos nem publica a aplicação.
