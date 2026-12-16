# Portal Unificado do Agente — V13 | Captadores e aprovações

Projeto completo para o repositório existente. A publicação não foi realizada. O bloqueio incondicional de Production permanece removido; os controles de autenticação, autorização e configuração continuam ativos.

## Alterações desta entrega
- Gestão de usuários: opção Captador, com permissões de colaborador. O vínculo Wintour aprovado registra eventos de vigência no Banco Rotina. A tela de resultados inclui Mapa de Vendas · Aprovações, cadastro/confirmacão de captadores, vínculos e concessões.
- Cadastro inicial de Enthony, Mariaedu e Ana Paula, conforme as unidades já identificadas no extrato comercial. Sem limite artificial à competência de novembro. Decisões explícitas por vigência têm prioridade; novos captadores são definidos pelo cadastro/vínculo, não pelo código.
- Aprovações com revisão, justificativa e persistência no Banco Rotina. Captação 15/15; meta 35/35 da base; regra dos 30 dias 25/5; rateio personalizado proporcional; exceções anteriores preservadas. Decisão histórica incompatível com o cartucho é sinalizada para revisão, sem impedir a leitura das outras vendas.
- Banco Comercial somente leitura. Nenhuma nova escrita, credencial, conversão monetária ou fórmula financeira foi introduzida no Comercial. Os estilos do pacote anterior foram preservados.

## Instalação
1. Se a estrutura de persistência de aprovação e captadores ainda não existir na Rotina, execute **supabase/INSTALAR_CAPTADORES_E_APROVACOES_ROTINA.sql** exclusivamente no projeto Rotina. O script inclui as migrações financeiras anteriores em uma transação e verifica a identidade da Rotina. A migração não foi executada nem validada em PostgreSQL neste ambiente. Não executar no Comercial. Se já estiver instalada, não é preciso reinstalar. A migração de contatos/calendário anterior é independente e permanece em `supabase/etapa_4_4_planos_contatos_rotina.sql`.
2. Substitua o código do repositório por este pacote, sem sobrescrever credenciais. Build: `npm run build`, saída `dist`. As variáveis já utilizadas são ROTINA_SUPABASE_URL, ROTINA_SUPABASE_PUBLISHABLE_KEY, COMERCIAL_DATABASE_URL, SUPABASE_CA_PEM, SUPABASE_SECRET_KEY. A última é exclusivamente de servidor e deve corresponder ao Banco Rotina. As variáveis precisam estar presentes no ambiente de destino. Não se incorporam credenciais privadas ao HTML.
3. No portal, Gestão de usuários → Captador; Acompanhar Resultados → Vínculos para associar ao usuário Wintour e unidade comercial corretos; Mapa de Vendas · Aprovações para classificar/aprovar uma venda; Captadores para confirmar vigências. As gravações precisam da migração acima. Não há autorização automática de acesso por coincidência de nomes.

## Validação efetivamente realizada
- 103/103 testes Node aprovados; inclui reconhecimento dos captadores em dezembro, perfil novo, vigência, desativação, aprovação/revogação, revisão, percentuais e chamadas de persistência simuladas.
- Teste de interface Chromium em 390px: mapa, aprovação de captação, confirmação de captador, requisições corretas, sem erros de JS (host e API simulados).
- Teste de contatos Chromium: geração, paginação, exportação XLSX, plano de ação e conclusão em mobile/desktop (host e API simulados).
- 15 scripts inline e todos os módulos JS/CJS passaram na verificação sintática. Build local e build com configuração Production fictícia passaram; não há credenciais de teste embutidas no pacote.
- Reprocessamento offline de 2.049 vendas de novembro: 1.962 elegíveis, 87 excluídas, 1.878 próprias, 56 captações, 2 exceções, 26 pendentes. Base R$ 1.361.175,37; meta R$ 952.823,51. O cálculo conserva os 70%.
- Blocos CSS idênticos aos do pacote Publicacao_Desbloqueada.

## Limites reais de validação
Não houve conexão autenticada aos bancos neste ambiente nem execução da migração, das gravações administrativas, ou de todos os módulos contra os serviços reais. O conector Vercel não disponibilizou o projeto. Assim, esta é uma revisão de código testada localmente, não uma homologação integral em produção. Não contém snapshots de clientes, credenciais, arquivos de ambiente reais nem `dist` pré-compilado. A decisão de publicação cabe ao responsável.
