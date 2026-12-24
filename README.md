# Portal Unificado do Agente — versão 14.2.5

Pacote de homologação Preview baseado na versão 14.2.4. Esta atualização consolida correções da campanha CNTACORDO e inclui a classificação de venda própria/unidade e o ajuste de apresentação da apuração individual.

## Publicar o portal

1. Na branch de homologação/Preview do GitHub, substitua os arquivos pelos conteúdos deste ZIP, mantendo os caminhos e subpastas.
2. Faça commit e aguarde o deployment Preview na Vercel. Não publique na Production.
3. Entre no Preview, abra Campanhas e confirme a CNTACORDO com o mês desejado. O portal força uma nova carga da tela e dos dados a cada abertura.
4. A campanha tem um pacote ZIP separado. Importe-o pelo portal como Performance/Admin se precisar restaurar ou atualizar sua configuração. O ZIP do portal não contém o pacote da campanha.
5. Esta versão não requer SQL novo. Não altere credenciais, variáveis de ambiente, RLS ou configurações de conexão existentes.

## O que foi atualizado

### CNTACORDO e sessão

- A tela de campanha é recarregada ao abrir. Requisições antigas são descartadas quando a sessão ou o usuário muda; a resposta autenticada usa cabeçalhos sem cache e varia por autorização.
- A resolução de usuário usa vínculo salvo ou correspondência única do perfil com o emissor Wintour. A correspondência única considera nome completo e usuário do perfil como prefixo do emissor. O vínculo manual administrativo continua disponível quando não há correspondência segura; o portal não adivinha nomes ambíguos.
- A busca de avatar parte do ID do perfil vinculado e do avatar equipado no Player, incluindo imagens estáticas e do Storage. A campanha segue configurada para exibir avatar no Top 5 e preserva o card individual, o Top 10 e a privacidade financeira para agentes/capitães.
- A unidade é composta com marca e código, como “SOS CGR”, a partir das relações de unidade e empresa disponíveis no banco.
- A configuração de campanha mantém contagem por emissor, 1 ponto por emissão válida, mês selecionável, Top 10 com nome/unidade/pontos e valores financeiros reservados ao Performance/Admin.

### Aprovação de vendas

- Quando emissor e promotor são a mesma pessoa, “Venda Própria” sempre fica disponível. O sistema não exige Intercâmbio apenas porque o cadastro do agente aponta para outra unidade.
- A unidade original da venda permanece selecionável junto das demais unidades comerciais relacionadas ao emissor. Intercâmbio aparece como modalidade opcional se houver uma unidade diferente disponível; o rateio de meta continua obrigatório apenas ao escolher Intercâmbio.
- A observação da venda continua visível no detalhamento. Venda própria pode ser atribuída à unidade em que ocorreu, mesmo que o agente esteja vinculado a outra loja.

### Apuração individual

- A saudação “Olá, João” duplicada foi retirada da tela embutida de apuração.
- Competência, período e datas ficam reunidos em um único bloco de controles dentro do detalhamento. O intervalo textual repetido foi removido.

## Validação local

- `npm run build` passou nas verificações de integridade da versão 14.2.5.
- `node --check` passou para a API de campanhas e a visualização individual.
- O ambiente de build não tinha credenciais Supabase/Comercial. Portanto, não foi possível validar login, vínculo, avatar ou consulta com dados reais nem publicar no Preview. Após o upload, valide esses fluxos no deployment Preview.

## Arquivos

- `Portal_14_2_5_GitHub.zip`: fontes do portal, API e assets para GitHub/Preview. Não inclui SQL, credenciais, testes, `dist`, `node_modules` nem o ZIP externo da campanha.
- `CNTACORDO_Campanha_14_2_5.zip`: pacote separado para importação da configuração CNTACORDO no portal. Reimportá-lo restaura a configuração; o carregamento de usuário, avatar e unidade é corrigido pelo pacote do portal.
