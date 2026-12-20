# Portal Unificado do Agente — versão 14.1.19

## Campanhas configuradas por JSON

Esta versão remove os parâmetros comerciais específicos da CNTACORDO do código da tela. Para campanhas do tipo `count` + `emissions`, o JSON define fornecedor/campo, responsável pela atribuição, status excluídos, limite do ranking, podium, componentes financeiros e textos das regras. O código interpreta as opções permitidas, consulta o Comercial em modo somente leitura e apresenta os resultados.

### Aplicar a CNTACORDO

1. Substitua os arquivos do GitHub pelo conteúdo de `Portal_14_1_19_GitHub.zip` e publique em **Preview** no Vercel.
2. Na aba Campanhas do portal, importe `CNTACORDO_Campanha_Teste_v2.json`. Ele atualiza a configuração existente de código `CNTACORDO`.
3. Abra a campanha e escolha o mês. O ranking agrupa emissões pelo campo definido no JSON (`issuer`, Emissor), aplica as exclusões configuradas e lê os componentes Over definidos no JSON.

O ZIP é apenas para o repositório GitHub. O JSON é importado no próprio módulo de campanhas, não deve ser colocado na raiz do GitHub. Não há SQL nesta versão. O ZIP não contém SQL, APK, `dist`, `.env` ou `node_modules`.
