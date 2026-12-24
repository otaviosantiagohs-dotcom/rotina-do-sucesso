# Portal Unificado do Agente — versão 14.2.11

## Ajustes desta versão

- As tabelas de detalhamento por categoria agora têm larguras proporcionais e compactas. A regra final remove o mínimo antigo de 560 px, impede valores de quebrarem e elimina a rolagem lateral nesses cards.
- No Arsenal do Player, **Meus avatares** lista avatares padrão e exclusivos concedidos à conta conectada. Avatares exclusivos de outras contas não aparecem como opção para equipar.
- Em **Conquistas**, o painel compartilhado permite selecionar um jogador e consultar os avatares que recebeu.
- CNTACORDO continua nativa no portal e não usa ZIP nem SQL.

## Publicação

1. Extraia `Portal_14_2_11_GitHub.zip` na branch de homologação/Preview, preservando os caminhos.
2. Confira os cards de detalhes em desktop e mobile: as colunas devem caber no card, sem corte horizontal e sem quebrar valores.
3. Abra **Player → Arsenal do Player → Conquistas**, selecione dois jogadores e confirme que a lista acompanha a seleção.
4. Confirme que cada conta só pode equipar avatares exclusivos concedidos a ela.

## Banco e validação

- Nenhum SQL, credencial ou variável de ambiente foi alterado.
- `npm run build` concluiu as verificações internas da versão 14.2.11.
- `node --check api/campaigns-admin.js` passou.
