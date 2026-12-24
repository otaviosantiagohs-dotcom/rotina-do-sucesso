# Portal Unificado do Agente — versão 14.2.2

Atualização de 23/12/2026. Base do checkpoint anterior: **14.1.23**; preserva o checkpoint funcional anterior e consolida os ajustes pendentes de resultados, venda, layout e Arena, além de manter as campanhas e permissões da versão anterior. A versão anterior deve permanecer disponível como checkpoint no histórico do GitHub/Vercel.

## Publicação em homologação

1. Na branch de homologação (Preview) do GitHub, faça upload de todos os arquivos contidos no ZIP, preservando os caminhos. Faça commit. Não mude a branch de produção.
2. Aguarde o novo deployment Preview na Vercel e abra a URL desse deployment. O título da página e este README devem mostrar 14.2.2.
3. Em Campanhas por ZIP, como Performance/Admin, importe separadamente o arquivo CNTACORDO_Campanha_14_2_0.zip. O código CNTACORDO é o mesmo, portanto a configuração existente é atualizada.
4. Não altere as variáveis de ambiente, credenciais, RLS ou conexões que estiverem funcionando. O pacote não exige uma migração SQL nova. Se a origem não fornecer lucro líquido ou componentes históricos, verifique as permissões e os campos da origem Comercial antes de executar qualquer SQL.

O ZIP contém apenas o material-fonte de publicação, API, assets, scripts necessários ao build e README. Não contém SQL, APK, testes, dist, node_modules, segredos ou pacotes de campanha externos. O build gera dist.

## Ajustes da versão

### Resultados comerciais

- Competências até 30/11/2026: vendas elegíveis entram como histórico conferido, sem voltar à fila de validação de rateio, sem aplicar nova faixa de premiação. Cancelamentos e vendas sem identidade comercial continuam sujeitos aos critérios de elegibilidade existentes.
- Lucro líquido histórico usa net_profit da origem; premiação usa os componentes de comissão registrados (comissao_promotor e comissao_emissor, quando disponíveis). Se o lucro direto estiver ausente mas a base e os componentes registrados estiverem completos, deriva-se o líquido a partir deles. Dados ausentes não são inventados nem aguardam aprovação na Rotina.
- O regime anterior a junho não publica meta histórica; de junho a novembro, quando possível, o atingimento usa 70% da base reconstruída com líquido e premiação da origem, sem nova faixa. Meta nominal/proporcional vem do cartucho histórico existente.
- A partir de 01/12/2026: mantém classificação e rateio vigentes. Venda pendente de classificação entra provisoriamente no lucro líquido e no atingimento da unidade, preservando o aviso de pendência. É utilizado o lucro da origem quando disponível; na falta dele, o líquido derivado dos componentes atuais e, na falta de comissão registrada, a base como estimativa provisória. Quando nem a base pode ser determinada, não se fabrica meta/premiação. Não se atribui um rateio individual não aprovado.
- Ao consultar novamente, os valores são lidos da origem; a correção aprovada substitui o provisório, sem somar duas vezes.
- Não houve mudança no fluxo de autenticação, permissões de login, configuração de conexão Comercial ou layout existente do Modo Reunião. Não há alteração de dados históricos no banco: o tratamento é na leitura/apuração.

### Resultados e permissões

- Na tabela de agentes para capitão, a ordem é Vendas; Atingimento da Meta / Meta no mesmo campo; % da Meta; Faixa Prem.; Base Prem.; Prem. R$; Over Plus R$; e Over Agência R$. O valor atingido e a meta usam cores distintas.
- No acesso individual, agente e capitão não recebem Lucro Líquido. Over Agência fica restrito ao capitão; Over Plus permanece visível ao agente e capitão. Os mesmos limites se aplicam ao Excel individual/equipe.
- O atingimento segue a base destinada à meta (incluindo rateios), nunca o lucro líquido. No detalhe geral, os cartões de Atingimento da Meta e Projeção de atingimento foram movidos para a seção expansível “Cálculos a 30%”. O cartão “Projeção geral da empresa” foi removido. A lista de companhias aéreas mostra dez linhas inicialmente, com rolagem vertical para consultar as demais; os cartões de análise usam espaçamento mais compacto.

### Detalhes de resultados

- Margem por produto mostra Quantidade de Vendas, Tarifa Total e Margem de Lucratividade. Benchmarking de cias mantém quantidade, tarifa e margem. As tabelas preservam nomes legíveis com rolagem horizontal dentro do cartão, sem quebrar palavras em uma letra por linha.
- Benchmarking por companhia em ordem por volume, com quantidade, tarifa, margem e barra proporcional.
- Lead time com seis faixas padrão (até 2, 3–10, 11–20, 21–40, 41–60 e acima de 60 dias), e possibilidade de faixas personalizadas adicionais.

### Campanhas

- A importação agora recebe pacotes ZIP com `campaign.json` na raiz. A interface não oferece mais importação avulsa/colagem de JSON. O ZIP é validado no navegador antes do salvamento pela API autenticada.
- A estrutura de campanha no ZIP define período, origem/métrica, regras, Arena e permissões. O modelo visual continua no portal; o ZIP não executa HTML/JavaScript arbitrário. A CNTACORDO é fornecida como um arquivo separado para importar no portal e não está dentro do pacote GitHub.
- CNTACORDO conta cada emissão válida como 1 ponto para o emissor, mesmo quando há captador. O público autorizado vê o Top 10 com nome, unidade e pontos e seu próprio cartão com pontos, posição e saldo para passar a posição seguinte ou entrar no Top 10.
- O Top 5 usa os avatares equipados no Player, sem fotos embutidas no ZIP. A interface preserva a proporção e mostra a posição acima do avatar. As posições seguintes aparecem em lista. O cartão individual usa o vínculo do usuário autenticado em `campaign_user_links`; confirme o vínculo na campanha se o emissor exibido não for a pessoa logada.
- Agentes, capitães, aspirantes e captadores não recebem valores de Over individuais, totais da campanha ou totais de Over. Esses dados ficam restritos ao administrador. A opção de Over Plus do participante foi removida; o administrador pode configurar por perfil quais campos e seções de campanha aparecem.
- O pacote de campanha pode conter `campaign.json` e, opcionalmente, `README.txt`. O portal não executa HTML ou JavaScript importado. Para atualizar uma campanha, importe um ZIP com o mesmo código.

- O botão Ocultar/Exibir salva a visibilidade na configuração da campanha e no cadastro da campanha. A tela administrativa usa o estado persistido da configuração como fonte da verdade e informa erro se uma das atualizações falhar.
- Cada campanha tem um menu de permissões: quais perfis podem abrir (capitão, agente/tenente, aspirante e captador) e quais campos cada perfil pode ver. Performance/Admin sempre tem acesso completo.
- Para campanhas antigas, a tela cria e salva a política de permissões sem substituir a configuração de resultado existente. A configuração extraída do ZIP segue armazenada na tabela de configurações de campanhas no banco Rotina; não requer SQL novo se a estrutura atual já estiver disponível.
- Exclusão de campanhas continua reservada ao Administrador e exige confirmação. Essa ação pode apagar histórico e vínculos; use apenas quando for intencional.

### Detalhes e classificação de vendas

- A observação da venda é lida pelos nomes de coluna legíveis autorizados na origem e por aliases do payload Wintour; quando disponível aparece no detalhamento da venda.
- Emissor e promotor iguais não são forçados para Intercâmbio só porque a pessoa tem vínculo cadastrado em outra unidade. A modalidade e a unidade da venda continuam editáveis pelo Administrador.

### Projeção individual

- Na opção “Mês completo (até hoje)”, a projeção parte da apuração desde o dia 1 e vai até o último dia do mês. Os ritmos Tranquilo, Atual e Mais forte aplicam 80%, 100% e 120% do ritmo observado.
- A projeção da meta é baseada no atingimento de meta, não no lucro líquido. A pendência de premiação não apaga a projeção de atingimento; a premiação projetada depende dos dados e regras necessários.
- A orientação textual acompanha o cenário e indica se a meta está projetada para ser alcançada ou quanto ainda falta. O cartão superior fica dedicado à premiação já conquistada, e as simulações estão reunidas em “Quanto posso conquistar?”.

### Arena ao vivo

- Módulo servido na mesma origem do portal para corrigir a entrega de dados via mensagens entre página e iframe. Imagens dimensionadas no ranking.
- Campanhas de contagem de emissões configuradas para Arena aparecem como itens de ranking, se a campanha e o acesso forem autorizados.
- Registro de ultrapassagens reais por ranking, período e filtros. A primeira leitura cria uma referência, não uma ultrapassagem fictícia. Ao abrir/reabrir o item, repete a última ultrapassagem observada, com posição inicial, posição final e nomes de todas as pessoas ultrapassadas.
- A última ultrapassagem continua no armazenamento de sessão da aba e é repetida quando a Arena/item é aberto novamente; reabrir o módulo já não apaga o histórico local. O registro não sincroniza entre dispositivos/usuários nem recupera movimentações ocorridas antes da primeira observação; não há migração global nesta versão.

## Verificações locais

- `npm run build` executou as verificações de integridade do pacote. Sem credenciais no ambiente local, o build encerrou com “login bloqueado” e não publicou nem conectou ao Supabase/Vercel.
- As APIs e módulos editados passaram em `node --check`; o mapeador de venda foi conferido com payload presente e ausente.
- Não executei testes automatizados nem conexão real com Supabase/Vercel. A homologação real deve confirmar login, permissões, consulta comercial, campanha e Arena no Preview.

## Arquivo para o GitHub

O ZIP contém os arquivos-fonte e dependências de build da versão 14.2.2, preservando caminhos. Não inclui SQL, APK, testes, `dist`, `node_modules`, segredos ou o ZIP de campanha separado.
