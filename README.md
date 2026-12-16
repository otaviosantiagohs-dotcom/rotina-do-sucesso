# Portal Unificado do Agente — V13.4.8

Versão consolidada sobre V13.4.7. Ajustes 15–21, 16/12/2026.
Mantém as duas bases separadas e os módulos anteriores, sem alteração de esquema.

## Ajustes
15. Vigência financeira: vendas anteriores a 01/06/2026 usam o lucro líquido importado (`public.tickets.net_profit`) e a premiação original do promotor (`comissao_promotor` em `valores[].item[]`, ou projeção existente de componentes). Sem cálculo retroativo de 30%: 30% é a política histórica, o valor efetivo registrado prevalece. Identidade, status PR e moeda respeitam os critérios anteriores. Atingimento pelas regras atuais não é inventado para esses meses. Valores faltantes são sinalizados; totais com lacunas são parciais. Após 01/06/2026, permanecem o motor vigente, cartucho, rateios, exceções e aprovações. O histórico importado é somente leitura.
16. Over Plus (`over_emissor`, incentivo do agente) e Over Agência (`over_ag`, incentivo da empresa) vêm diretamente dos componentes de vendas elegíveis, sem restrição de fornecedor ou exigência de 1% da tarifa. Atribuição ao emissor e à unidade da venda; premiação regular permanece separada. Ambos aparecem nos resultados de agentes, unidades, detalhes de venda e exportações.
17. Usuários sem vínculo: lista de linhas mais compactas, com nome, unidade, quantidade e ações Cadastrar, Vincular, Intercâmbio. Mantém as rotinas existentes de cadastro e vínculo.
18. Configurações centralizadas: usuários/vínculos, empresas/unidades, performers, regras/vigência, metas comerciais/concessões, captadores, permissões, escudos e integração. Funções administrativas preservam as autorizações anteriores. Aprovações individuais de vendas permanecem em Acompanhar Resultados.
19. Extração: quantidade numérica, controle deslizante, presets, seleção/desmarcação individual, rolagem vertical/horizontal e cabeçalho fixo; seleção inicial vazia para evitar distribuição involuntária. Ao confirmar, o servidor consulta novamente a fonte autorizada e salva somente os identificadores selecionados, validando a última venda e rejeitando seleções obsoletas. O download é gerado a partir do plano salvo, sem enviar contatos fornecidos pelo navegador.
20. Navegação: destinos administrativos reunidos em Configurações, Arena dentro da Rotina, menu mobile com acesso aos módulos e remoção dos atalhos redundantes. A tela de aprovações permanece operacional.
21. Metas operacionais temporariamente desativadas: abas, indicadores de meta operacional e carregamento desses registros desativados na interface. Não foram removidos os indicadores diários nem os dados históricos. Metas comerciais preservadas.

## Publicação
1. Substitua os arquivos do projeto pelo conteúdo deste ZIP, incluindo src, lib, api, scripts, public-assets, package.json e vercel.json; não substitua apenas o HTML.
2. Mantenha as variáveis de ambiente existentes na Vercel. Build: `npm run build`; saída: `dist`. Não é necessário inserir novas credenciais neste pacote.
3. Não há nova migração SQL para a V13.4.8. Se a instalação V13.4.7 já está concluída no Banco Rotina, não execute SQL novamente. Caso ainda não tenha sido executada, o arquivo de instalação anterior permanece disponível em supabase/INSTALAR_V13_4_7_ROTINA.sql. Nunca execute essa instalação no Banco Comercial.
4. O acesso Comercial deve permitir SELECT de net_profit e dos componentes comissao_promotor, over_emissor, over_ag (por JSON ou pela projeção existente). Não se concede privilégios adicionais automaticamente. Se algum campo histórico não estiver acessível, haverá indicação de pendência, e não um valor calculado fictício.
5. A versão não adiciona bloqueios de publicação além dos controles existentes de configuração e autenticação. O código não contém chaves/credenciais.

## Verificação
- 120/120 testes Node aprovados, incluindo limite de datas maio/junho, ausência explícita de campos históricos, leitura dos dois Overs em fornecedores diversos, seleção e proteção contra IDs obsoletos, rotas e componentes de layout.
- 16 scripts inline passaram em análise sintática; build local concluído.
- Testes de navegador preparados/atualizados, mas não executados com sucesso: o wrapper Chromium existe, entretanto o executável real não está instalado no ambiente. Verificações visuais e de interação não podem ser afirmadas nesta versão.
- Os testes locais usam dados sintéticos, sem conexão aos dois bancos remotos. O fechamento real dos meses históricos e a publicação efetiva não foram verificados aqui.
- As verificações de versões anteriores em docs são histórico, não comprovação do comportamento da V13.4.8.

## Decisões de implementação
A premiação histórica foi mapeada ao componente nominal comissao_promotor fornecido nos exemplos Wintour; se o ERP usar outra coluna histórica específica, esse mapeamento precisa ser conferido no banco real. Nenhum lucro líquido foi calculado a partir de prev_lucro_bruto. Over Agência foi atribuído ao emissor que gerou o incentivo na unidade da venda, sem ratear com os participantes da premiação. Contatos são selecionados inicialmente na ordem de última compra decrescente, nome e identidade, com possibilidade de seleção individual. Nenhuma alteração foi aplicada no banco remoto.
