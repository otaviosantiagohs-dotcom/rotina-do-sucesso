# Portal Unificado do Agente — versão 14.2.6

Atualização focada na ligação do card pessoal da CNTACORDO. Corrige uma falha em que o perfil autenticado podia ficar fora da busca geral de perfis e, por isso, o card superior não recebia identidade/avatar embora o cabeçalho do portal mostrasse o Player.

## Publicar

1. Substitua os arquivos da branch **Preview/homologação** pelos arquivos do `Portal_14_2_6_GitHub.zip`, preservando os caminhos.
2. Faça commit, aguarde o deployment Preview e confira o título 14.2.6.
3. Acesse Campanhas com o usuário João e abra CNTACORDO. O card pessoal agora consulta o perfil pelo ID autenticado diretamente e busca o avatar equipado desse mesmo ID, mesmo quando o nome ainda não foi relacionado a uma emissão.
4. Se o perfil aparecer, mas as emissões continuarem sem associação, entre como Performance/Admin e use a configuração de vínculo Wintour para associar o nome do emissor correto. O sistema só vincula automaticamente quando a correspondência é única; isso evita exibir pontos de outra pessoa.
5. O ZIP CNTACORDO é separado e pode ser importado pelo portal para restaurar a configuração da campanha.

## Correções nesta versão

- Busca direta do perfil autenticado por `user_id`, além da leitura geral limitada/paginada.
- O avatar equipado do próprio usuário é consultado diretamente pelo ID da sessão, sem depender de a campanha já ter resolvido o nome Wintour. O avatar do podium continua associado pelo vínculo seguro de emissor.
- Quando o perfil é localizado, mas nenhuma emissão pode ser ligada com segurança, o card mostra o nome/avatar do perfil e informa que as emissões não foram identificadas no mês, em vez de exibir uma identidade vazia ou inventar posição/pontos.
- Mantidas: recarga da campanha ao abrir, invalidação de respostas antigas, controle de cache, unidade com marca/código e regras de visibilidade financeira.
- Mantida a correção de aprovação: venda própria sempre pode ser escolhida quando emissor e promotor são a mesma pessoa; a unidade da venda é selecionável e Intercâmbio continua opcional. A observação aparece no detalhamento.
- Mantido o bloco único de competência/período na apuração individual.

## Validação e banco

- `npm run build` passou pelas verificações de integridade 14.2.6.
- `node --check api/campaigns-admin.js` passou.
- O ambiente de build não contém credenciais Supabase/Comercial. Não foi possível testar o vínculo com os dados reais nem publicar no Preview.
- **Não há SQL novo.** Não altere credenciais, RLS ou variáveis de ambiente.

## Pacotes

- `Portal_14_2_6_GitHub.zip`: fonte do portal para GitHub/Preview.
- `CNTACORDO_Campanha_14_2_6.zip`: configuração CNTACORDO para importar no portal.
