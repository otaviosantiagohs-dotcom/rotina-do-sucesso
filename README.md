# Portal Unificado do Agente — versão 14.2.9

## Ajustes desta versão

- As tabelas de detalhamento por categoria usam colunas proporcionais, espaçamento menor e quebra de texto para reduzir a rolagem lateral sem alterar as demais tabelas.
- O catálogo pessoal de avatares exibe avatares padrão e os avatares concedidos à própria conta. Avatares exclusivos de outras contas não aparecem como opção para equipar.
- O painel Arsenal do Player continua disponível aos agentes; a aba Conquistas mostra os avatares recebidos pela conta conectada.
- CNTACORDO continua nativa no portal e não usa ZIP nem SQL.

## Publicação

1. Extraia `Portal_14_2_9_GitHub.zip` na branch de homologação/Preview, preservando os caminhos.
2. Faça commit e confira as tabelas de detalhes em desktop e mobile.
3. Confira em duas contas que cada Arsenal mostra somente seus próprios avatares exclusivos e que o painel Player continua acessível aos agentes.

## Banco e validação

- Nenhuma migração SQL, credencial ou variável de ambiente foi alterada.
- `npm run build` concluiu as verificações internas da versão 14.2.9.
- `node --check api/campaigns-admin.js` passou.
