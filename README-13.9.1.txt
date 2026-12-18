PORTAL UNIFICADO DO AGENTE — V13.9.1
CANDIDATA À HOMOLOGAÇÃO — 17/12/2026

ORDEM
1. Fazer backup, manter as variáveis e os ambientes separados. Executar
   01_Portal_13_9_Rotina.sql no SQL Editor do banco ROTINA de homologação.
   Não executar no banco Comercial e não colocar SQL como página HTML.
2. Extrair 02_Portal_13_9_1_GitHub.zip e atualizar a branch de homologação do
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
- Nenhuma alteração de senha, PIN, vínculo ou credencial. Comercial mantém
  conexão de leitura e separado da Rotina. Não foram incluídos segredos.
- A projeção não é exibida para recorte iniciado após dia 1 ou quando a
  apuração não permite estimativa confiável; histórico indisponível é sinalizado.
- Modo Reunião da loja usa produção líquida/atingimento para a meta e mostra projeção do lucro líquido da empresa; cenário positivo/negativo automático. O filtro do agente compara identidade sem diferença de caixa/espaços.
- Lead time usa a data da venda e a data de início do serviço; apresenta média, faixas visuais e permite adicionar/salvar faixas personalizadas no navegador.
- A tela principal de indicadores inclui Projeção de Lucro, calculada pelo ritmo do período. Detalhes de loja e agente mantêm os indicadores originais.
- Apenas a tela principal de análises foi simplificada: tabelas mostram dimensão, quantidade, margem e tarifa total; benchmarking de cias usa barras percentuais. Detalhes da loja, detalhes do agente e busca de loja permanecem completos.
- Venda sem promotor, mas com emissor, é atribuída ao emissor e não excluída por falta de promotor.
- Avatar Player Otávio atualizado sem o fundo quadriculado.

PRÉVIA
03_Portal_13_9_1_Previa_Local.html: HTML isolado, dados fictícios e quatro
perfis demonstrativos. Não levar para GitHub como versão de produção.
Funções que exigem serviços externos não têm integração real na prévia.

VALIDAÇÃO
Esta atualização ainda precisa ser publicada e conferida na homologação. Não foi executada em banco real nem validada em produção. Os testes anteriores pertencem à versão-base e não foram repetidos nesta atualização.
