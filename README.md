# Portal Unificado do Agente — V13.4.7

Atualização sobre a V13.4.6: ajustes 10–14 de 16/12/2026. Preserva os ajustes anteriores, os bancos separados e o layout da versão publicada de homologação.

## Alterações
- Contatos: seleção da view Comercial autorizada, leitura dos dados do comprador, suporte a campos opcionais, fallback autorizado e diagnóstico de erro por etapa/código. O download e o plano de ação mantêm o fluxo existente.
- Margem individual: lucro líquido dividido pela tarifa atribuída. Quando há rateio, a tarifa e a base financeira são distribuídas na mesma proporção; arredondamento conserva o total. Margem incluída no ranking e na tabela de agentes da loja, na ordenação existente e na exportação.
- Cadastro rápido: ações separadas de cadastrar, vincular e intercâmbio, apresentação compacta por unidade. Cadastro no Banco Rotina com senha inicial 1234, troca obrigatória, perfil incompleto e acesso de colaborador. A patente inicial técnica é Tenente; os percentuais financeiros continuam dependentes do cartucho/regras. Se a unidade não puder ser identificada de forma inequívoca, o administrador seleciona a unidade existente. Criação e vínculo são operações distintas; falhas de vínculo são sinalizadas e podem ser corrigidas sem duplicar o usuário.
- Intercâmbio: decisão auditável por venda própria elegível com agente de origem conciliado no cartucho. Mantém o agente, sua premiação e seu atingimento individual na origem; distribui os 70% da meta de loja em 100% para uma das unidades ou 50/50. Não altera o cadastro de origem. Vendas com múltiplos participantes continuam no Mapa de Vendas.
- Administração: aceita ROTINA_SUPABASE_SECRET_KEY, SUPABASE_SECRET_KEY ou SUPABASE_SERVICE_ROLE_KEY do Banco Rotina, nessa ordem. Distingue chave ausente, inválida e incompatível com o projeto. Não usa credenciais administrativas no navegador. Preserva a verificação de autorização.

## Publicação
1. No SQL Editor do **Banco Rotina**, executar `supabase/INSTALAR_V13_4_7_ROTINA.sql`, que consolida as migrações de vínculos, aprovações, intercâmbio, calendário e contatos. Não executar no Banco Comercial. Não foi executado remotamente neste ambiente.
2. Atualizar a branch `homologacao-4-4` com o conteúdo integral deste ZIP (incluindo `api`, `lib`, `src`, `scripts`, `public-assets`, `package.json`, `vercel.json`). Não substituir apenas o HTML.
3. A configuração administrativa requer uma chave secret/service_role do Banco Rotina no ambiente Vercel correspondente (Preview ou Production), somente servidor. Se `SUPABASE_SECRET_KEY` já estiver presente e correta, não é necessário criar outra. Se ausente, cadastrar `ROTINA_SUPABASE_SECRET_KEY` com a chave já existente no Supabase, sem colá-la em chats ou no GitHub. Preservar as demais variáveis de integração. Build: `npm run build`, saída `dist`.

## Verificação local
- 114/114 testes Node aprovados (`docs/TESTES_LOCAIS_4_7.log`); 16 scripts inline passaram na verificação sintática; compilação local aprovada.
- Chromium: rolagem horizontal, identificação em duas linhas, extração de contatos paginada, exportação XLSX, confirmação/consulta/conclusão do plano e telas de aprovações/captadores, em testes isolados com API simulada.
- Reprocessamento do extrato offline de novembro: 2.049 vendas; base R$ 1.361.175,37; meta R$ 952.823,51; Over Plus R$ 6.577,14; 26 vendas permanecem pendentes de classificação. Totais preservados.
- Testes adicionais de distribuição de meta por intercâmbio, tarifa atribuída, leitura da view autorizada e seleção da credencial administrativa.

## Limitações
Não há conexão autorizada com os bancos remotos neste ambiente; não foi possível confirmar os campos efetivamente liberados à conta Comercial, executar o SQL, verificar a credencial no Preview/Production ou comprovar a persistência real. A compilação e os testes locais não substituem essa validação. Nenhuma alteração no Banco Comercial ou na produção foi executada.
