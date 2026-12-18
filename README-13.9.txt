PORTAL UNIFICADO DO AGENTE — V13.9.0
CANDIDATA À HOMOLOGAÇÃO — 17/12/2026

ORDEM
1. Fazer backup, manter as variáveis e os ambientes separados. Executar
   01_Portal_13_9_Rotina.sql no SQL Editor do banco ROTINA de homologação.
   Não executar no banco Comercial e não colocar SQL como página HTML.
2. Extrair 02_Portal_13_9_GitHub.zip e atualizar a branch de homologação do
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
- Gatilhos de condução são uma coleção contextual limitada, não um milhão de
  gatilhos validados; melhor histórico usa competências carregadas e fechadas.

PRÉVIA
03_Portal_13_9_Previa_Local.html: HTML isolado, dados fictícios e quatro
perfis demonstrativos. Não levar para GitHub como versão de produção.
Funções que exigem serviços externos não têm integração real na prévia.

VALIDAÇÃO
Build local e seis testes de regressão passaram: período, datas inválidas,
projeção, pendências, rateio e isolamento. O navegador disponível no executor
não iniciou; o SQL não foi executado em banco real. A aprovação financeira
anterior do responsável foi preservada, sem alegar nova validação de valores
reais, operação de produção, segurança integral ou homologação em ambiente vivo.
