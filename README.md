# Portal Unificado do Agente — V13.9.5

**Pacote para homologação · 18/12/2026**

## Publicação

1. Envie o conteúdo de `02_Portal_13_9_4_GitHub.zip` para a raiz da branch de homologação.
2. Preserve as variáveis existentes; o Vercel executa `npm run build`.
3. Aplique `V13_9_5_Campanhas_JSON_Rotina.sql` no Supabase da Rotina antes de usar a importação/ocultação de campanhas JSON. Não execute no banco Comercial. Mantenha também as migrações Rotina anteriores que já estavam aplicadas.
4. Promova para `main` somente depois da homologação.

## Ajustes desta versão

- A faixa atual de premiação aparece no Modo Reunião do agente.
- A tela de reunião do agente informa atingimento da meta, base atual, meta e margem; a tela de loja destaca a base de atingimento da meta sem chamar a mesma base de produção líquida.
- A margem de loja é calculada com os dados de lucro líquido e tarifa disponíveis. A análise usa 25% como referência e informa se o resultado está acima ou abaixo dela.
- Os destaques de reunião mudam conforme margem, atingimento, vendas, comparação e Over Plus. O botão de gatilho gera perguntas ligadas aos dados disponíveis. O gerador combina sete dimensões com 12 opções cada, permitindo mais de 35 milhões de combinações teóricas; as perguntas usam o resultado real e não afirmam ganhos que não foram calculados.
- A missão individual propõe uma venda adicional e apresenta uma estimativa baseada na média de premiação observada. A missão da loja calcula a base de atingimento diária necessária conforme o saldo e os dias restantes.
- O seletor de mês de comissão mantém projeções pela competência completa, independentemente do intervalo de visualização.
- Administrador/Performer podem importar e ocultar configurações de campanha JSON; a configuração é persistida por funções protegidas no banco Rotina. O JSON da campanha de exemplo é entregue separadamente e não faz parte do ZIP da ferramenta.
- Ao clicar em Vincular, o sistema tenta associar automaticamente um usuário existente com nome compatível e correspondência única. Sem correspondência única, oferece busca manual alfabética; o cadastro rápido permite escolher Tenente, Aspirante ou Captador.
- Preserva as regras de captação, emissor, intercâmbio e classificação de vendas já existentes.

## Publicação

1. Envie o conteúdo de `02_Portal_13_9_5_GitHub.zip` para a raiz da branch de homologação.
2. Preserve as variáveis existentes; o Vercel executa `npm run build`.
3. Antes de importar/ocultar campanhas JSON, aplique `V13_9_5_Campanhas_JSON_Rotina.sql` no Supabase da Rotina. Não execute essa migração no banco Comercial.
4. Mantenha as migrações da Rotina já aplicadas. Promova para `main` depois da homologação.

## Verificação

A versão atualiza o README, adiciona uma migração SQL para persistir campanhas JSON e mantém o vínculo automático por correspondência exata compatível; o cadastro rápido permite escolher a patente. O build local foi executado. Sem as variáveis de integração, o build local mantém o login bloqueado; o build de publicação precisa usar as variáveis já configuradas no Vercel. A consulta aos bancos reais e a gravação de vínculos/decisões devem ser confirmadas na homologação; a migração deve ser aplicada na homologação antes de usar as novas funções JSON; nenhum banco foi alterado por esta entrega.
