# Portal Unificado do Agente — V13.4.6

Revisão consolidada dos nove apontamentos de 16/12/2026. Base: V13.4.5 (captadores e aprovações). Banco Comercial somente leitura; Banco Rotina para usuários, vínculos, captadores, aprovações, calendário e planos de ação. Não há bloqueio artificial de Production.

## Correções
1. UUIDs retirados dos nomes das lojas no desempenho por unidade; mantidos internamente.
2. Barras de rolagem horizontal visíveis com controle auxiliar sincronizado em tabelas com overflow (inclusive Mac e mobile).
3. Nome de exibição do agente na primeira linha, marca e IATA na segunda. Nome do cadastro Rotina quando disponível; identificador Wintour formatado quando não existe nome cadastrado. Unidades sem IATA permanecem com o nome original.
4. Total da premiação calculável aparece mesmo quando existem pendências. Faixas sujeitas a mudança são identificadas como parciais; venda sem dados suficientes não ganha valor fictício. Over Plus separado.
5. Coluna Premiação depois da Faixa, seguida da distribuição por modalidade; composição do atingimento continua no detalhe. Mantidos 70% e as regras anteriores.
6. Aba Usuários: consulta administrativa por competência de nomes Wintour (emissor/promotor) sem vínculo aprovado; permite selecionar cadastro existente ou iniciar cadastro pre-preenchido. Vínculo não é autorizado apenas por coincidência de nomes. A criação a partir de uma venda tenta registrar o vínculo selecionado quando a unidade corresponde inequivocamente ao cadastro Rotina; nos demais casos, exige vínculo explícito.
7. Extração de contatos usa o JSON do comprador quando o papel de leitura pode acessá-lo, ou a projeção Comercial autorizada. Mantém clientes com campos opcionais vazios; não confunde comprador com passageiro. A abertura da consulta não é bloqueada por erro na lista de planos anteriores. Diagnóstico HTTP/etapa mais específico.
8. Calendário: SQL com RPCs de criação, edição, cancelamento, conclusão, solicitações, ações, agenda e planos de contatos, no Banco Rotina. Preservadas autenticação, políticas de leitura e auditoria do calendário. O script corrige a ausência de RPC apresentada no print e solicita reload do schema cache. Não usa localStorage como fonte.
9. Cadastro de usuário permanece na Rotina com opção Captador. Associação Wintour por empresa/unidade/nome via vínculo persistido e aprovado. Sem escrita no banco Comercial.

## Publicação
1. No SQL Editor do **Banco Rotina**, executar `supabase/INSTALAR_V13_4_6_ROTINA.sql` (inclui as estruturas da 4.5 e as do calendário/contatos). Não executar no Comercial. As migrações possuem guardas de identidade, tabelas aditivas, RLS e RPCs com autorização. O SQL não foi executado no banco remoto nesta sessão; se a estrutura existente for incompatível, o bloco correspondente deve falhar, não substituir dados manualmente.
2. Atualizar a branch `homologacao-4-4` do repositório existente com o conteúdo integral deste ZIP. Manter as variáveis atuais da Vercel: ROTINA_SUPABASE_URL, ROTINA_SUPABASE_PUBLISHABLE_KEY, COMERCIAL_DATABASE_URL, SUPABASE_CA_PEM, SUPABASE_SECRET_KEY (somente servidor, referente ao Banco Rotina). Build `npm run build`; saída `dist`; as funções em `api/` precisam ser publicadas junto do HTML. Não substituir apenas index.html. Não há segredos no pacote.

## Validação local
- 108 testes Node aprovados, incluindo cinco regressões novas.
- 17 scripts inline passaram na verificação sintática; build local passou.
- Chromium: rolagem horizontal visível e sincronizada, nome/IATA, aprovação de captadores, extração de contatos e exportação XLSX em testes isolados com API simulada.
- Reprocessamento do extrato offline de novembro com 2.049 vendas: 1.962 elegíveis, 87 excluídas, 1.878 próprias, 56 captações, duas exceções, 26 pendentes de classificação. Base R$ 1.361.175,37; meta R$ 952.823,51; Over Plus R$ 6.577,14. A premiação exibida agora não é anulada pela existência de pendências; o total é parcial até todas as faixas/decisões estarem confirmadas.

## Limitações
A Vercel retornou lista vazia de projetos; não foi possível publicar. Sem conexão aos bancos reais neste runtime: não foi possível executar SQL, validar persistência efetiva ou confirmar se o papel Comercial tem acesso aos campos do comprador. Os testes locais não são homologação remota. Produção e Banco Comercial não foram alterados.
