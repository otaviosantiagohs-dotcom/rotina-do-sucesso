# Portal Unificado do Agente — versão 14.2.7

## O que mudou

- CNTACORDO passa a ser uma campanha nativa do portal, sem exigir importação de ZIP. O portal cria a configuração padrão se ela tiver sido removida e migra uma vez uma configuração antiga para o modelo nativo, preservando a visibilidade atual. Depois da migração, as permissões continuam editáveis no menu administrativo.
- O card pessoal recebe o nome e o avatar do perfil autenticado. O resultado individual é ligado ao emissor Wintour quando o nome corresponder de forma única; esse vínculo é persistido para as próximas consultas.
- A busca de perfis e vínculos agora percorre páginas, reduzindo o risco de ignorar participantes que ficam depois do limite padrão do banco.
- O pódio usa o avatar Player de cada usuário mapeado; a lista mantém nome, empresa/unidade completa e pontos.
- A área administrativa não mostra mais um seletor de importação ZIP. Ela mantém controles de visibilidade, permissões, vínculo e exclusão.
- O carregamento segue isolado por sessão e sem cache para evitar reaproveitar a identidade de outro usuário.

## Publicação

1. Extraia `Portal_14_2_7_GitHub.zip` na branch de homologação/Preview, preservando os caminhos.
2. Faça commit e confira no Preview o título 14.2.7.
3. Entre com perfis diferentes e abra CNTACORDO. Confira o card pessoal, o pódio, as unidades completas e o ranking do mês selecionado.
4. Caso um emissor não tenha correspondência única com um perfil, entre como Performance/Admin e faça o vínculo explícito na administração da campanha. O sistema não associa nomes ambíguos automaticamente.

## Banco e validação

- Não há SQL novo e nenhuma configuração de acesso ou credencial foi alterada.
- `npm run build` e `node --check api/campaigns-admin.js` foram executados para gerar e conferir os arquivos.
- Este ambiente não tem conexão autenticada com os dados de produção; o vínculo automático e os avatares precisam ser conferidos no deployment Preview com as contas reais.
