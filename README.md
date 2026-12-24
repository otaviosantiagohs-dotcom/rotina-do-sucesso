# Portal Unificado do Agente — versão 14.2.8

## Correções desta versão

- O avatar do card do administrador vem do perfil vinculado ao emissor selecionado. O avatar da sessão do administrador nunca é usado como substituto para outra pessoa.
- Campanha, pódio e card pessoal usam o mesmo vínculo entre perfil, emissor Wintour e avatar equipado no Player. Nomes longos com sufixos, abreviações únicas e nomes únicos podem ser associados; vínculos duplicados ou ambíguos não escolhem uma pessoa aleatoriamente.
- Se o perfil não tiver um avatar equipado, a tela usa o avatar padrão do Player, como o próprio portal.
- No acesso individual de agentes e capitães, removemos o segundo seletor de competência da moldura externa. O filtro de competência e período do detalhamento é o único visível e continua comandando a consulta.
- CNTACORDO continua nativa no portal e não usa ZIP nem SQL.

## Publicação

1. Extraia `Portal_14_2_8_GitHub.zip` na branch de homologação/Preview, preservando os caminhos.
2. Faça commit e confira no Preview com um usuário administrador e um usuário participante.
3. Confirme que o card administrativo exibe o avatar da pessoa selecionada, que cada participante vê seus próprios pontos e que o filtro único atualiza os resultados.
4. Se um emissor continuar sem correspondência, faça o vínculo explícito como Performance/Admin; a tela não atribui pontos nem avatar por uma associação ambígua.

## Banco e validação

- Nenhum SQL, credencial, RLS ou variável de ambiente foi alterado.
- `npm run build` e `node --check api/campaigns-admin.js` passaram.
- Não havia conexão autenticada com os dados de produção neste ambiente; a associação final com os nomes e avatares reais deve ser conferida no Preview.
