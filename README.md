# Portal Unificado do Agente — V13.9.3

**Pacote para homologação · 18/12/2026**

## Publicação

1. Envie o conteúdo de `02_Portal_13_9_3_GitHub.zip` para a raiz da branch de homologação.
2. Preserve as variáveis existentes; o Vercel executa `npm run build`.
3. Esta entrega não adiciona uma migração SQL. Mantenha aplicada a migração Rotina da V13.9. Use apenas o arquivo SQL da V13.9 se ela ainda não tiver sido aplicada; nunca execute esse SQL no banco Comercial.
4. Promova para `main` somente depois da homologação.

## Ajustes desta versão

- O filtro de intervalo usa campos de calendário nativos e não aceita data final posterior a hoje.
- A projeção de lucro usa os dados acumulados do mês e permanece igual quando o intervalo exibido muda.
- A projeção de premiação do Modo Reunião é calculada com o mês completo até a data atual, mesmo que a tela mostre um intervalo personalizado.
- A visão principal de agentes ficou compacta e segue a ordem: Vendas, Atingimento de meta/Meta, Margem, % Meta e Faixa. A tela detalhada do agente e os detalhes da loja mantêm as informações completas.
- Os cartões de análise usam colunas compactas e reduzem a largura reservada ao nome para evitar rolagem horizontal.
- Rótulos de viagem com entidades HTML são decodificados antes de aparecer.
- O clique em um dia do calendário atualiza apenas a agenda daquele dia, sem reconstruir a tela inteira.
- A lista de usuários para vínculo está em ordem alfabética e ganhou busca.
- O Modo Reunião mostra um destaque positivo baseado nos números disponíveis, sem seletor manual de cenário.
- As regras vigentes de captação e vendas com emissor permanecem intactas.

## Verificação

Os 10 testes automatizados passaram e o build local foi executado. Sem as variáveis de integração, o build local mantém o login bloqueado; o build de publicação precisa usar as variáveis já configuradas no Vercel. A consulta aos bancos reais e a gravação de vínculos/decisões devem ser confirmadas na homologação; esta entrega não alterou nenhum banco.
