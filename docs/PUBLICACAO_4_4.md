# V13 — etapa 4.4 / candidata a homologação de publicação

## Entrega atual
- Leitura Comercial por competência, TLS verificado, transação somente leitura. Cartucho e metas permanecem no Comercial.
- A Rotina recebe exclusivamente vínculos de acesso e concessões auditáveis, não um cartucho duplicado.
- A prévia gerencial passa a oferecer formulário de concessões persistentes, revogação e histórico; o servidor recalcula a origem e os valores originais, valida revisão e invalida ajustes se a origem mudar. Não autoriza pagamento. Campos são substituições explícitas independentes, não recálculo automático da faixa por uma concessão.
- A autorização de agente e capitão é feita no servidor, por vínculo aprovado pelo Administrador e unidade atual. Sem vínculo, acesso negado. Capitão: visão individual ou unidade comercial aprovada. Agente: somente a própria linha. Não envia totais globais, pendências por venda nem dados de clientes. Visões restritas ainda são prévias automáticas, sem concessões manuais.
- O Administrador pode aprovar ou revogar vínculos pela própria tela da prévia. Nenhuma associação de nomes é aprovada automaticamente; o modelo atual admite um vínculo comercial por usuário. Não habilita escopos adicionais por suposição.
- 26 vendas seguem sem parametrização. Não inventa rateios nem atribui esses valores a prêmio. Interface de parametrização persistente de rateios ainda pendente.

## Procedimento de publicação seguro
1. Preserve a versão atual em produção e seu deployment anterior. Não faça promoção automática a Production.
2. No Supabase **Rotina** (`vhlqutmtrsjjhjnfcgke`), SQL Editor, execute `supabase/etapa_4_4_publicacao_rotina.sql` inteiro uma vez. É uma transação que cria tabelas e funções novas, sem copiar cartuchos nem alterar Comercial. A saída esperada é `escopo=true`, `concessoes=true`. O SQL foi revisado estaticamente, não executado neste ambiente.
3. Suba o conteúdo do ZIP (package.json na raiz) em branch de homologação do GitHub, com Preview da Vercel. Mantenha as quatro variáveis já conhecidas: ROTINA_SUPABASE_URL, ROTINA_SUPABASE_PUBLISHABLE_KEY, COMERCIAL_DATABASE_URL e SUPABASE_CA_PEM (PEM integral do certificado). Nunca use string de conexão no HTML, GitHub ou arquivo público. O build remoto recusa ausência dessas variáveis. Se não estiverem definidas para Preview, copie as configurações existentes da Vercel de forma segura.
4. No Preview, login Administrador, Acompanhar Resultados, novembro/2026, Consultar prévia. Confira 2.049 vendas, base R$ 1.361.175,37, meta R$ 952.823,51, Over Plus R$ 6.577,14 (salvo alteração real posterior no banco). Teste concessão com valor original e justificativa de homologação, recarregue e confirme persistência, depois revogue. Isso deixa histórico auditável; não use concessão financeira real para teste.
5. Aprove um vínculo de homologação correto por vez na própria tela, confira login de agente, capitão e gestor; tente consultar outra unidade ou perfil e confirme ausência de dados indevidos. Não aprovar vínculos sem certeza da identidade. Teste também navegação e rotinas legadas. Revogue vínculos de teste que não devam permanecer.
6. Só promova após testes reais aprovados e resolução dos módulos necessários. Não há garantia de produção hoje: a API administrativa legada continua bloqueada e os módulos dependentes de estruturas não verificadas (calendário, gamificação, contatos, rateios persistentes) não foram homologados. Não use os resultados como folha oficial. Preserve rollback.

## Evidências locais
63 testes Node aprovados; build com configuração pública de Rotina aprovado; 16 scripts inline com sintaxe JS válida. Reprodução offline com os snapshots reais já obtidos: 2.049 vendas, 1.962 elegíveis, base 136117537 centavos, meta 95282351 centavos, Over Plus 657714 centavos. Sem acesso administrativo/live ao PostgreSQL ou à Vercel nesta sessão; nenhuma migração ou deploy executado. Sem teste end-to-end real de sessão, RLS, gravação ou interface.

Nenhuma nova coleta de vendas, cartucho ou planilha oficial de novembro é necessária.
