# Portal Unificado do Agente — versão 14.1.21

Atualização de 23/12/2026. Base informada pelo usuário: **14.1.19**; incorpora somente a evolução de campanhas da 14.1.20 e os ajustes descritos abaixo. A versão anterior deve permanecer disponível como checkpoint no histórico do GitHub/Vercel.

## Publicação em homologação

1. Na branch de homologação (Preview) do GitHub, faça upload de todos os arquivos contidos no ZIP, preservando os caminhos. Faça commit. Não mude a branch de produção.
2. Aguarde o novo deployment Preview na Vercel e abra a URL desse deployment. O título da página e este README devem mostrar 14.1.21.
3. Em Campanhas JSON, como gestor autorizado, importe separadamente o arquivo CNTACORDO_Campanha_Teste_v4.json. O código CNTACORDO é o mesmo, portanto o cadastro existente é atualizado.
4. Não altere as variáveis de ambiente, credenciais, RLS ou conexões que estiverem funcionando. O pacote não exige uma migração SQL nova. Se a origem não fornecer lucro líquido ou componentes históricos, verifique as permissões e os campos da origem Comercial antes de executar qualquer SQL.

O ZIP contém apenas o material-fonte de publicação, API, assets, scripts necessários ao build e README. Não contém SQL, APK, testes, dist, node_modules, segredos ou arquivos de configuração de campanha externos. O build gera dist.

## Ajustes da versão

### Resultados comerciais

- Competências até 30/11/2026: vendas elegíveis entram como histórico conferido, sem voltar à fila de validação de rateio, sem aplicar nova faixa de premiação. Cancelamentos e vendas sem identidade comercial continuam sujeitos aos critérios de elegibilidade existentes.
- Lucro líquido histórico usa net_profit da origem; premiação usa os componentes de comissão registrados (comissao_promotor e comissao_emissor, quando disponíveis). Se o lucro direto estiver ausente mas a base e os componentes registrados estiverem completos, deriva-se o líquido a partir deles. Dados ausentes não são inventados nem aguardam aprovação na Rotina.
- O regime anterior a junho não publica meta histórica; de junho a novembro, quando possível, o atingimento usa 70% da base reconstruída com líquido e premiação da origem, sem nova faixa. Meta nominal/proporcional vem do cartucho histórico existente.
- A partir de 01/12/2026: mantém classificação e rateio vigentes. Venda pendente de classificação entra provisoriamente no lucro líquido e no atingimento da unidade, preservando o aviso de pendência. É utilizado o lucro da origem quando disponível; na falta dele, o líquido derivado dos componentes atuais e, na falta de comissão registrada, a base como estimativa provisória. Quando nem a base pode ser determinada, não se fabrica meta/premiação. Não se atribui um rateio individual não aprovado.
- Ao consultar novamente, os valores são lidos da origem; a correção aprovada substitui o provisório, sem somar duas vezes.
- Não houve mudança no fluxo de autenticação, permissões de login, configuração de conexão Comercial ou layout existente do Modo Reunião. Não há alteração de dados históricos no banco: o tratamento é na leitura/apuração.

### Detalhes de resultados

- Quantidade de vendas, tarifa total e margem de lucratividade em colunas, com nomes legíveis; scroll horizontal restrito ao cartão quando necessário.
- Benchmarking por companhia em ordem por volume, com quantidade, tarifa, margem e barra proporcional.
- Lead time com seis faixas padrão (até 2, 3–10, 11–20, 21–40, 41–60 e acima de 60 dias), e possibilidade de faixas personalizadas adicionais.

### Campanhas

- JSON de teste separado: contagem de emissões CNTACORDO pelo emissor, mesmo quando há captador.
- Colunas de posição, emissor, emissões e Over Plus. Totais de Over Plus do Top 10 e Over Agência da modalidade; sem cartão de Over Plus do participante individual. Seletor de competência dentro do período cadastrado.
- Visibilidade, níveis de acesso e exibição na Arena configuráveis no JSON. Níveis suportados: performance, capitao, tenente, aspirante, captador. A campanha de teste permite os cinco níveis; a Arena exige também autorização preexistente.
- Exclusão de campanhas por Administrador, com confirmação. Esta ação pode excluir histórico, vínculos e configurações; use apenas em campanhas de teste ou com cópia de segurança. Não requer alterar o SOS Premia.

### Arena ao vivo

- Módulo servido na mesma origem do portal para corrigir a entrega de dados via mensagens entre página e iframe. Imagens dimensionadas no ranking.
- Campanhas de contagem de emissões configuradas para Arena aparecem como itens de ranking, se a campanha e o acesso forem autorizados.
- Registro de ultrapassagens reais por ranking, período e filtros. A primeira leitura cria uma referência, não uma ultrapassagem fictícia. Ao abrir/reabrir o item, repete a última ultrapassagem observada, com posição inicial, posição final e nomes de todas as pessoas ultrapassadas.
- O registro é da sessão da aba do navegador e não sincronizado entre dispositivos/usuários. Não recupera movimentações ocorridas antes da primeira observação; não há migration de registro global nesta versão.

## Verificações locais

- Build do projeto executado; sintaxe dos arquivos JavaScript e scripts HTML verificada.
- 11 testes novos passaram: corte histórico, valores da origem, metas, exclusão de cancelamentos, atualização dos valores provisórios, substituição por aprovação e ultrapassagens com múltiplos participantes/replay.
- A suíte anterior apresentou testes legados com referências à versão antiga e ao formato antigo dos iframes; não são testes de produção. Os arquivos de testes não integram o ZIP.
- Não houve teste de autenticação real, dados reais do Comercial/Supabase ou deployment Vercel: sem as credenciais do Preview. O navegador local não estava disponível para teste visual interativo. Recomenda-se no Preview: login, resultados de fevereiro/novembro/dezembro, uma venda pendente, modo reunião, detalhe da loja, campanha e abertura/reabertura da Arena.
