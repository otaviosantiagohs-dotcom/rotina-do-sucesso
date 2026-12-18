PORTAL UNIFICADO DO AGENTE — V13.9.2
CANDIDATA À HOMOLOGAÇÃO — 18/12/2026

ORDEM
1. Fazer backup e manter as variáveis e os ambientes separados. Esta versão
   não acrescenta migração SQL. Se a migração 13.9 ainda não foi aplicada,
   execute 01_Portal_13_9_Rotina.sql somente no banco ROTINA de homologação.
   Não executar no banco Comercial nem repetir uma migração já aplicada.
2. Extrair 02_Portal_13_9_2_GitHub.zip e atualizar a branch de homologação do
   GitHub, mantendo o conteúdo na raiz do projeto e as variáveis existentes.
   O Vercel deve executar npm run build. Não alterar senhas nem PINs.
3. Conferir os quatro perfis, datas, modo reunião e retorno no calendário.
4. Após homologação funcional, promover a mesma versão à main/produção.
   A migração da Rotina também deve ser aplicada no ambiente oficial antes
   da ativação do portal oficial, se os bancos forem distintos.

ALTERAÇÕES
- Motor financeiro existente preservado. Consulta personalizada, mesmo mês,
  padrão dia 1 ao dia atual, meses anteriores completos, sem datas futuras.
- Visão individual de agente/capitão baseada no HTML validado, mantendo
  vínculo e escopo; projeção respeita a competência e faixas existentes.
- Modo Reunião em loja/agente para Administrador e Performer, referenciado
  no HTML aprovado; três ações obrigatórias, comentário opcional, retorno
  sem hora. Uma extensão do calendário da Rotina guarda o plano e a tarefa
  de dia inteiro, com escopo do responsável, sem criar compromisso duplicado.
- Nenhuma senha, PIN ou credencial foi alterada. Comercial mantém conexão de
  leitura e separado da Rotina. Vínculos automáticos novos usam apenas
  correspondência única com usuário existente; não foram incluídos segredos.
- A projeção não é exibida para recorte iniciado após dia 1 ou quando a
  apuração não permite estimativa confiável; histórico indisponível é sinalizado.
- Modo Reunião da loja usa produção líquida/atingimento para a meta e mostra projeção do lucro líquido da empresa; cenário positivo/negativo automático. O filtro do agente compara identidade sem diferença de caixa/espaços.
- Lead time usa a data da venda e a data de início do serviço; apresenta média, faixas visuais e permite adicionar/salvar faixas personalizadas no navegador.
- A tela principal de indicadores inclui Projeção de Lucro, calculada pelo ritmo do período. Detalhes de loja e agente mantêm os indicadores originais.
- Apenas a tela principal de análises foi simplificada: tabelas mostram dimensão, quantidade, margem e tarifa total; benchmarking de cias usa barras percentuais. Detalhes da loja, detalhes do agente e busca de loja permanecem completos.
- Venda sem promotor, mas com emissor, é atribuída ao emissor e não excluída por falta de promotor.
- Vínculos sem usuário são associados automaticamente apenas quando existe um único usuário existente com nome de usuário ou nome completo correspondente e sem vínculo ativo conflitante. Casos ambíguos permanecem para decisão manual.
- Venda em Captação só é distribuída automaticamente quando há cadastro ativo de captador. A aprovação manual como Captação pode valer para uma venda específica sem cadastrar o promotor; o cadastro de captador permanece opcional e só afeta vendas futuras.
- Avatar Player Otávio atualizado sem o fundo quadriculado.

VALIDAÇÃO
A validação automatizada da versão 13.9.2 foi executada localmente. A integração com os bancos, o login real e a persistência devem ser confirmados no ambiente de homologação antes da promoção à main. Não foi executada alteração em banco real nesta preparação.

BANCO
Não há nova migração SQL nesta versão. Os vínculos automáticos e as aprovações usam as RPCs já previstas na migração 13.9. A migração existente continua necessária caso ainda não tenha sido aplicada ao banco Rotina de homologação.
