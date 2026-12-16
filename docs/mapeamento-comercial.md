# V13 — Mapeamento dos inventários recebidos

Confirmado pelos CSVs de colunas (comercial query-5, rotina query-8) e políticas (query-7 e query-9). Não confundir estrutura com conteúdo validado.

| Conceito | Comercial | Rotina | Situação |
|---|---|---|---|
| Empresa | companies.id/name | companies.id/name | UUID independentes; exigir correspondência explícita |
| Loja | branches.id/company_id/name/abbreviation/external_id | units.id/company_id/name/short_code | cruzar por empresa e unidade, validar duplicidades |
| Agente | profiles.id/wintour_name/full_name/branch_id | profiles.user_id/username/unit_id; campaign_user_links.wintour_user | vínculo aprovado, não inferir só pelo nome |
| Venda | tickets.id/external_id/issue_date | sem equivalente | fonte comercial |
| Emissor/promotor | tickets.issuer/promoter | identificador Wintour | confirmar formato e rateios |
| Lucro registrado | tickets.net_profit | — | não equivale automaticamente à base elegível |
| DU | tickets.du_amount | — | não confirmado se líquida |
| Receita/custas cartão/Over | sem colunas explícitas verificadas | — | funções de apuração ou projeção autorizada de raw_payload |
| Fornecedor/companhia/canal/pagamento/moeda | tickets.supplier/airline_iata/canal_venda/forma_de_pagamento/currency | — | confirmado estruturalmente |
| Produto | wintour_services.product_code/product_group | — | chave por venda ainda não identificada |
| Meta individual | apuracao_cartucho_agentes.meta_percentual × targets.target_value (seller_targets vazio em nov/2026) | individual_operational_goals (metas operacionais, não financeiras) | não misturar |
| Meta loja | targets.company_id/branch_id/year/month/target_value | operational_unit_goals (operacional) | não misturar |
| CRM/patente/férias | apuracao_cartucho_agentes | profiles.career_rank | validar competência e precedência |
| Cliente | clients; sem vínculo explícito em tickets exportado | — | bloqueado até identificar vínculo e permissões mínimas |

O motor antigo calcula B=DU líquida+receita agência-custas cartão MP, meta=70% de B. Regra aprovada em 16/12/2026: componentes financeiros ausentes valem zero; USD já convertido em BRL. Componentes presentes inválidos continuam pendentes. Não executar funções cujo comportamento e privilégios não foram revisados. Inventário complementar: supabase/inventario_integracao_comercial.sql. Revisar definições antes de compartilhar se contiverem segredos embutidos.

RLS: o CSV comercial anterior às novas políticas mostra SELECT público verdadeiro para companies/profiles/seller_targets e política ALL verdadeira para branches. Quatro políticas específicas foram instruídas posteriormente, sem verificação externa. Diagnóstico usa usuário real e consulta somente existência de registros; não demonstra isolamento por perfil. A rotina usa role performance/gerente/colaborador e a distinção entre performer/admin depende de configuração adicional; não conceder escopo comercial global com base apenas em performance.

Sem tabelas rds_cal_* ou rds_game_* no inventário Rotina recebido. Scripts de referência não executados. API administrativa e extração de contatos permanecem bloqueadas.
