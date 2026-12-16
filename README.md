# V13 — correção de leitura do Banco Comercial

Consulte `docs/LEITURA_COMERCIAL_16_12.md` para o escopo atual. Código atualizado para Preview com as conexões existentes; a leitura real não foi validada neste runtime. Nenhuma configuração adicional é exigida para os campos já autorizados. Notas abaixo são histórico.

# V13 — integração direta do JSON Wintour

Leia `docs/INTEGRACAO_JSON_16_12.md` para o estado atual e as evidências da revisão. Este é um candidato para Preview, NÃO homologado para Production. As notas antigas abaixo são histórico.

# Portal Unificado do Agente — V13 | Recuperação do layout aprovado

ESTADO: recuperação técnica, NÃO homologado para publicação. O build Production permanece bloqueado para proteger a operação oficial. Não substitua a main, não desfaça o rollback e não aplique migrações por tentativa e erro.

A referência visual é o HTML fornecido pelo responsável `Portal_Unificado_do_Agente_V13_FINAL(1).html`. Foram comparados seus 45 blocos de estilo: 44 permanecem idênticos, e o outro contém a remoção da regra que ocultava o login. O HTML não é uma cópia byte a byte: retiramos entradas de demonstração e dados incorporados e alteramos a integração.

Nesta revisão: o BI gerencial original (Detalhes, Lojas, Vendedores, drill-down e XLSX) usa registros e rateios calculados pelo motor Comercial. O cartucho é lido exclusivamente no Comercial. As metas e faixas vêm do cartucho, em vez de um valor fixo de demonstração. Não inventamos nomes de companhias aéreas, motivos de viagem, metas ou premiações desconhecidas. Os indicadores de premiação incompleta aparecem sem valor fechado. Consulta e comparativo podem carregar competências diferentes. O módulo de contatos da revisão anterior permanece implementado com API e registro de plano, dependente das estruturas SQL da Rotina.

Evidência local: conciliação de 2.049 vendas do snapshot de novembro (1.962 elegíveis), R$ 1.361.175,37 de base, R$ 952.823,51 de base de meta; soma das parcelas classificadas, Over Plus atribuído e premiações individuais calculáveis conferidas centavo a centavo. O módulo BI compilado foi aberto em navegador com esse snapshot e API simulada, incluindo detalhes, lojas, vendedores, exportação XLSX e modal mobile. Isso não equivale a validar o banco atual.

Bloqueios ainda abertos: acesso remoto ao ambiente Vercel (403/404 em consultas anteriores), ausência de conexão administrativa à Rotina e ao GitHub privado, instalação/validação real das RPCs de contatos, concessões e vínculos; API administrativa original ainda não recuperada (stub), painéis originais de Agente/Capitão ainda não ligados ao detalhamento de vendas, rateios personalizados persistentes ainda não concluídos, mapeamento de companhia aérea e motivo de viagem, homologação de calendário, campanhas e gamificação. Não há garantia de funcionamento integral nem autorização para publicar.

Nenhum banco ou deployment foi alterado nesta revisão. Nenhuma credencial, lista de contatos, snapshot financeiro ou arquivo de validação com dados reais deve entrar no repositório. Os arquivos SQL incluídos são propostas de migração, não registro de execução. Não são necessárias novas coletas de novembro.

Atualização imediata de madrugada: consulte `docs/CONTINUACAO_16_12.md` para as novas correções de detalhamento por perfil e motor de captação por vigência. A descrição anterior das pendências foi parcialmente superada, mas a integração da política financeira, administração e homologação real continuam em aberto.
