# Registro de continuidade — 16/12/2026

## Base e escopo
Recuperado o ZIP original `Portal_V13_Etapa_4_4_Candidato(1).zip`. O HTML e os módulos originais permanecem byte a byte intactos. O pacote original tinha 10 testes e bloqueava o módulo comercial e a administração. A entrega atual é uma revisão de homologação parcial, não produção. A etapa 4.4 ainda NÃO está concluída.

## Acrescentado
- `lib/finance-v13.cjs`: normalização de componentes, centavos inteiros, base DU líquida + receita agência − custas cartão MP, meta 70%, faixas conforme motor existente, rateio proporcional explícito, revisão de concessão por hash e revisão do cartucho. Não substitui o motor no HTML.
- `scripts/audit-finance.cjs`: valida a exportação `Supabase Snippet Untitled query-19.csv` (novembro/2026), identifica lacunas e gera somente totais e hash. Não expõe registros individuais.
- `scripts/audit-live.cjs`: auditoria local read-only com paginação completa e comparação com COUNT(id), classificação de lacunas e hash. Não faz deploy ou gravação.
- `VALIDAR_4_4.command`: execução local consolidada da validação e relatório. Se a conexão exigir CA, utilizar o certificado oficial do Supabase, nunca desabilitar TLS.
- Testes automatizados adicionais. Todos os testes usam dados sintéticos; o banco real não foi testado nesta sessão.

## Decisões de segurança
- Decisão aprovada pelo usuário em 16/12/2026: USD já está em BRL (sem conversão); componentes ausentes valem zero. Valores presentes inválidos permanecem pendentes; outras moedas não foram aprovadas.
- Manter base automática e concessões separadas. Alteração de origem ou revisão do cartucho exige nova conferência; não reaplicar concessão silenciosamente.
- Sem associação automática de usuário por nome. Escopos de agentes e unidades dependem de vínculos aprovados.
- Não usar valores parciais como fechamento oficial. Não expor credenciais.
- Não executar novamente migrações de referência ou scripts anteriores. As estruturas do cartucho, confirmações e ajustes foram descritas em arquivos posteriores ao ZIP; sua existência real não foi verificada nesta sessão.

## Bloqueios reais
A conta Vercel consultada anteriormente não retornou projetos/deployments. Nenhuma credencial de conexão está no ambiente. Os bytes da exportação query-19 não puderam ser materializados. As regras para USD e componentes ausentes foram confirmadas e incorporadas ao normalizador utilizado nas auditorias offline e real. Ainda falta conectar o leitor real ao motor e aos painéis, integrar cartucho e concessões persistentes, validar Over Plus, regras de classificação, escopos RLS e comparar fechamento oficial. Não se trata apenas de publicar.

## Uso
Para auditoria offline: `npm run audit:finance -- /caminho/query-19.csv`.
Para auditoria real: abrir `VALIDAR_4_4.command` no Mac (ou rodar `bash VALIDAR_4_4.command`). O arquivo `resultado_4_4.json` conterá somente agregados. Não enviar senhas ou tokens por chat. Nenhuma alteração no banco ou publicação é executada.

## Atualização das regras — 16/12/2026
27 testes locais aprovados; build aprovado sem credenciais. O teste de volume no banco não foi executado com sucesso (sem conexão/configuração válida). Mantém-se bloqueada a publicação.

## Revisão seguinte
Criada API `commercial-preview` somente leitura, autorizada por sessão ativa e RPC de gestores do cartucho, com confirmação de revisão antes e depois da consulta. A interface apresenta exclusivamente prévia agregada não oficial para gestores; não substitui os painéis de premiação nem aplica concessões. Se não houver cartucho confirmado ou conexão, falha de forma fechada. Ainda faltam homologação real, associação de agentes, classificação e Over Plus; não publicar como versão definitiva. A conta Vercel acessível não contém projetos e nenhuma configuração de banco está disponível nesta sessão.

## Evidência de execução real — 16/12/2026, 00:40 BRT
Captura do Terminal do responsável: auditoria read-only Comercial executada com sucesso após fornecer CA Supabase. A conexão Auth da Rotina já respondeu. 33/33 testes locais e build confirmados no Mac. Novembro/2026: base parcial 136117537 centavos; meta parcial 95282351 centavos; pendências not_PR=87, missing_identity=5 (podem se sobrepor). Hash de origem disponível no relatório JSON da auditoria. Não é fechamento oficial. Não repetir os testes de conexão já confirmados. Próxima coleta: detalhes financeiros de novembro sem dados de clientes, catálogo de agentes/lojas, cartucho confirmado e revisão vigente no banco Rotina, para conciliação e implementação. Não gravar credenciais no repositório.

## Conciliação do JSON comercial — 16/12/2026
Arquivo recebido `conferencia_4_4.json`: 2049 vendas únicas, 7191 componentes e 2049 classificações únicas. Motor V13 reproduziu exatamente a auditoria real (hash 1bd4eaa96fe1e8400d47d77b9acb0b37491cd4886c2e17381c06475a74206a4d). 1962 válidas na prévia, 87 não PR, 5 sem identidade (todos dentro das 87). 84 elegíveis têm emissor e promotor diferentes; 1878 iguais. Não retornou metas individuais no Comercial; 48 metas de lojas. `scripts/audit-snapshot.cjs` gera diagnóstico offline, incluindo candidatos de identidade e exceções, sem alterar dados. Candidatos NÃO são vínculos aprovados. O login da Rotina falhou (LOGIN_ROTINA); coleta comercial está concluída. `scripts/collect-rotina-only.cjs` reaproveita o arquivo na Mesa, usa usuário gestor autorizado e a senha/PIN real do Portal, com diagnóstico HTTP sem credenciais. Nenhum banco alterado. Ainda não homologados: revisão Cartucho, vínculos de agentes, regras de modalidade, Over Plus, concessões, painéis, produção.

## Correção de arquitetura — 16/12/2026
Usuário esclareceu que o cartucho financeiro oficial pertence exclusivamente à base Comercial. A Rotina fornece autenticação/perfil, unidades e vínculos; as RPCs de cartucho Rotina não devem ser fonte da apuração financeira. A coleta `conferencia_4_4_completa.json` preserva a coleta Comercial e valida perfil Administrador, 105 perfis, 83 vínculos, 33 unidades e 4 empresas Rotina. Cartucho da Rotina ausente não é impedimento financeiro. `seller_targets` vazio não prova ausência de cartucho no Comercial: a tabela `public.apuracao_cartucho_agentes` não foi consultada no comando efetivamente executado. Novo coletor somente leitura inspeciona tabelas de cartucho e seleciona exclusivamente competência novembro. A integração oficial permanece bloqueada até validar o esquema e os registros reais e retirar a dependência financeira de RPCs Rotina; nenhuma alteração remota feita.

## Cartucho Comercial recuperado
106 linhas de agentes, 48 metas de lojas, R$ 1.215.000,00 em metas de lojas, 20 linhas com percentual zero; chave composta empresa/loja/agente sem duplicações. Metas de lojas idênticas à coleta anterior. A prévia consulta Comercial (apuracao_cartucho_agentes e targets) na mesma transação read-only que as vendas; a Rotina autentica e autoriza exclusivamente. Não há confirmação financeira inferida de hash. O coletor executado omitiu valida_crm e data_inicio_tenente; não assumir valores. 2 lojas positivas com distribuição acima de 100% e 12 abaixo; distribuição não normalizada automaticamente. Simulação nominal/proporcional não homologada. 40 testes locais, build aprovado. Ainda não publicado, nem validada a nova API em produção. Fechamento oficial segue bloqueado. Próxima coleta deve incluir as duas colunas omitidas e preservar demais campos, para confronto com o snapshot. Não incluir dados reais ou credenciais no ZIP.

## Checkpoint consolidado — cartucho completo
A coleta final `cartucho_final_4_4.json` contém 106 linhas, todas idênticas nos campos comuns à coleta anterior; as 48 metas de lojas também coincidem por empresa/filial/competência. CRM validado 49, não validado 57; 104 Tenentes e 2 Aspirantes no cadastro comercial; todas as datas de início Tenente nulas. Meta nominal individual R$ 1.071.223,50; simulação proporcional por dias corridos R$ 1.027.866,41 (não homologada). Duas lojas positivas acima e doze abaixo de 100% de distribuição, sem ajuste automático. As 1.962 vendas elegíveis reconciliam R$ 1.361.175,37 de base e R$ 952.823,51 para meta, com hash idêntico à auditoria real. 1.878 vendas têm emissor/promotor iguais e correspondência exata de empresa/filial/nome no cartucho; são candidatas a próprias, não aprovação de vínculo, modalidade ou escopo. 84 divergentes somam R$ 63.237,39 de base e R$ 44.266,23 para meta; modalidade a classificar. 296 elegíveis CNTACORDO; fórmula Over Plus não homologada. Não presumir que patente registrada é a patente aprovada no fechamento, especialmente os aspirantes já definidos. Não inferir confirmação por hash.

`node scripts/reconcile-4-4.cjs conferencia_4_4_completa.json cartucho_comercial_4_4.json cartucho_final_4_4.json` reproduz a conferência sem conexão e falha em divergência de snapshots. API de diagnóstico usa CA explícita quando configurada; resumo Comercial inclui CRM/patentes. 43/43 testes locais e build aprovados. Nenhuma nova coleta, gravação, publicação, ou validação de API remota efetuada. O módulo definitivo continua bloqueado. O fechamento oficial de novembro não foi recuperado; a prévia histórica não é fechamento oficial. Próxima entrada necessária para conciliação: arquivo oficial de premiação de novembro, com exceções finais; não repetir os comandos anteriores. Preservar dados reais e senhas fora do repositório. Rotacionar credencial comercial já exposta no chat antes de publicar.

## Retificação de encerramento
A exigência anterior de planilha oficial de novembro foi retirada pelo usuário: concessões manuais não validam o cálculo automático. A revisão atual está documentada em ENCERRAMENTO_4_4.md. Não repetir coletas e não publicar versão parcial.
