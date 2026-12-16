# Correção de leitura do Banco Comercial — 16/12/2026

## Escopo
Esta revisão modifica a integração de leitura, não a estrutura do banco nem as regras financeiras. Mantém o layout e as permissões do último pacote. Não exige uma nova credencial ou novo cadastro para os campos que o usuário técnico já consegue consultar. Não contém dados de clientes, chaves ou senhas.

- Detecta colunas acessíveis no catálogo do PostgreSQL antes de consultar, sem exigir que campos opcionais estejam presentes. Evita falhas de permissão ou de coluna inexistente no SELECT de detalhes.
- Usa o JSON `public.tickets.raw_payload` quando disponível ao usuário técnico. Extrai componentes de `valores[].item[]`, companhia, produto, motivo, roteiro completo, hospedagem, gerente, datas de serviço e forma de pagamento. Identidade do registro, filial, competência e status normalizados têm prioridade.
- Mantém a leitura pela projeção `portal_integracao.componentes_venda_v13` já utilizada nas coletas anteriores quando o JSON não estiver acessível ou estiver ausente/inválido. Uma consulta financeira que falha não é substituída por receita zero. A projeção opcional de classificação é consultada apenas para as colunas acessíveis; sua ausência não interrompe a apuração.
- Contatos usam `dados_princ_cli` quando o JSON é legível; o fallback não exige a coluna de rota se não estiver autorizada. Identificador do cliente na projeção é convertido para texto antes de paginar. Mantém as regras de autorização existentes.
- GET de resultados não é interrompido quando a política complementar de rateios está indisponível. Classificações desconhecidas continuam pendentes, não são inventadas. Erros retornam etapa e, quando disponível, código SQLSTATE, sem retornar credenciais, SQL ou dados pessoais.

## Validação efetivamente executada
- 87/87 testes Node passaram, incluindo cinco testes específicos da nova leitura.
- Build local concluído; 15 scripts inline não vazios passaram na análise sintática Node.
- Dados exportados anteriormente do Comercial (novembro) foram reprocessados pela nova rotina, usando um adaptador de consulta local: 2.049 vendas, 1.962 PR, base 136.117.537 centavos, meta 95.282.351 centavos; 56 captações, 2 exceções, Over Plus atribuído 657.714 centavos. Esses totais permanecem iguais aos da revisão anterior. O adaptador não constitui teste de conexão SQL remota.
- Nenhuma alteração nos bancos, na Vercel, na main ou no deployment oficial.

## Uso e limites
O ZIP contém o projeto completo para substituir o candidato da branch homologacao-4-4, mantendo as variáveis de ambiente já configuradas. Não requer executar SQL novo para esta correção. A produção continua bloqueada pelo build da versão de recuperação. A conexão remota não pôde ser exercitada neste ambiente: as variáveis de conexão não estão presentes no runtime local. Se o papel técnico só puder ler a projeção de componentes, os detalhes que só existem no JSON não podem ser obtidos sem a autorização de leitura correspondente.

Esta revisão não conclui os recursos administrativos que já estavam bloqueados, nem cria cadastro de captadores, vinculações ou rateios inexistentes. Esses pontos são distintos do mapeamento de vendas. Consulte as notas anteriores apenas para histórico. Não rotular como homologação integral ou versão definitiva de produção.
