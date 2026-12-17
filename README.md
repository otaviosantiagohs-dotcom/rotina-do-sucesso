# Portal Unificado do Agente — V13.4.10
Atualização incremental sobre V13.4.9 (publicação GitHub). Preserva a estrutura, a autenticação, as permissões e os bancos Comercial/Rotina separados.

## Publicação
1. Descompacte o ZIP. Envie os arquivos **mantendo os caminhos de pastas**, substituindo somente os correspondentes no repositório GitHub já conectado à Vercel. Não apague o repositório nem envie o ZIP como arquivo único.
2. Faça o commit. Aguarde o deploy automático. Mantenha as variáveis de ambiente e configurações atuais da Vercel.
3. **Não há novo SQL nesta versão.** Se a migração corrigida V13.4.9 já foi executada com sucesso no banco Rotina, não execute novamente. Nenhuma alteração no banco Comercial.
4. Após o deploy: confira o total PR do período (Integração/diagnóstico), confira uma venda própria, uma venda dividida e uma loja com lucro pendente, e teste o seletor de períodos. Compare o total PR com o relatório comercial que use o mesmo período, campo de data e status.

## Revisão
- Campos e botões de filtro com altura padrão por dispositivo; detalhe de aprovação enxuto e botão Fechar compacto; formulário de rateio sem campos irrelevantes.
- Datas exibidas no formato DD/MM/AAAA (data/hora no fuso Brasília), preservando ISO nas consultas e na persistência. O relógio do cabeçalho atualiza a cada segundo. O seletor oferece Hoje, Ontem, Últimos 7 dias, Este mês, Mês anterior, escolha de mês/ano e intervalo personalizado; o período inicial é dia 1 até hoje no fuso America/Sao_Paulo. Competências anteriores continuam completas.
- Vendas: contagem de identificadores únicos com status PR, independente de conseguir apurar o financeiro; ND/NR continuam fora. O diagnóstico separa registros lidos, PR, elegíveis e PR com informação financeira pendente, e agrupa por dia. Compara issue_date (campo da consulta existente) com data_lancamento do JSON quando legível; diferenças são contabilizadas, sem trocar silenciosamente a competência das vendas. A comparação não cobre vendas fora do intervalo de issue_date. Não há remoção de outras validações de elegibilidade.
- Corrige o desalinhamento de Produtos, Fornecedores e demais análises: havia uma célula duplicada de Base de Premiação antes da Premiação; última coluna era o valor real de Atingimento da Meta. Cabeçalhos e dados agora têm uma correspondência.
- Venda própria PR com emissor e promotor iguais: classificação automática na unidade da venda quando não houver identidade conhecida exclusivamente em outra unidade, mesmo sem cartucho mensal; atribui 70% da base à meta. A faixa e a premiação continuam dependentes das configurações. Para casos de outra unidade, o mapa permite confirmar Intercâmbio e escolher divisão da meta (0%, 50% ou 100% para unidade de origem). Decisões explícitas anteriores permanecem auditáveis.
- Quando o lucro ou a premiação ainda não puderem ser apurados, o valor exibe Pendente; quando houver valores conhecidos e pendências, o total é parcial. Não substitui informação ausente por zero; um zero efetivamente calculado continua zero. Exportações preservam pendências.
- Média diária usa dias corridos inclusivos do período, inclusive dias sem venda. Projeção mensal usa a duração real do mês; para intervalos que abrangem meses diferentes, deixa a projeção mensal em aberto. Se o líquido estiver incompleto, a projeção é parcial.
- Tabela de lojas e exportação: Unidade, Vendas, Lucro Líquido, Projeção de Lucro, Margem, Atingimento da Meta, Base de Premiação, Premiação, Over Agência, Over Plus, Premiação Média. Over Emissor continua Over Plus do agente. Over Agência continua incentivo da empresa.

## Verificação
140/140 testes Node aprovados (133 anteriores mais 7 novos), build local concluído e sintaxe JS conferida. Dados de teste não substituem confirmação da contagem real da base. Não há credenciais remotas disponíveis neste ambiente. A tentativa de navegador local foi bloqueada pelo executável Chromium ausente; portanto, não houve validação visual ponta a ponta em dispositivo. A publicação permanece a cargo do repositório/Vercel já configurados.
