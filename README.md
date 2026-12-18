# Portal Unificado do Agente — versão 14.0.8

Pacote completo para substituir os arquivos do repositório GitHub conectado ao Vercel.

## O que esta versão preserva e corrige

- Restaura e preserva o **Modo Reunião final**, com Próxima Ação, agenda de retorno e acesso a partir das visões de loja e agente.
- No Modo Reunião, prioriza atingimento da meta: calcula a base que falta, a base necessária por dia até o fechamento, a média de base elegível por venda e a estimativa de vendas por dia. A próxima faixa de premiação aparece como informação complementar.
- Varia os insights conforme atingimento, margem e cenário, com mais de um milhão de combinações possíveis de condução.
- Mantém a conexão autenticada ao banco Comercial separado do banco da Rotina.
- Corrige a paginação da consulta Comercial para percorrer vendas por identificador estável e incluir o dia final completo do período.
- Evita o piscar do calendário ao trocar o dia e exibe retorno de carregamento durante ações e consultas.
- Trata falhas na leitura dos componentes financeiros sem transformar valores indisponíveis em zero.
- Mantém a leitura de componentes permitidos e a extração de informações.

## Publicação

1. Descompacte este arquivo.
2. Envie o conteúdo para a raiz do repositório GitHub conectado ao projeto Vercel e faça o commit.
3. Acompanhe o deploy **Preview** no Vercel para continuar os testes.
4. Confirme no portal que aparecem o Modo Reunião e as telas atualizadas de resultados.

## Configuração

As variáveis de ambiente da Rotina e do banco Comercial permanecem configuradas no Vercel. Para testes, mantenha-as no ambiente **Preview**. Não inclua senhas, chaves ou URLs secretas no GitHub.

As permissões de leitura Comercial já foram confirmadas no banco pelos resultados apresentados. Este pacote não contém arquivos SQL; não é necessário executar SQL para instalar os arquivos desta versão.

## Conteúdo

Inclui o código-fonte, os arquivos da aplicação pronta (`dist`), recursos públicos, API, scripts, configurações e testes. Não inclui APK, credenciais ou arquivos SQL.
