# Portal Unificado do Agente — versão 14.1.5

## Ajustes do Modo Reunião

- Removido o seletor manual de cenário positivo/negativo. A leitura de atenção continua sendo definida automaticamente pelos dados da competência.
- A tela agora começa pelo atingimento da meta da loja ou do agente: percentual, base atual, meta, projeção de fechamento e saldo até a meta. A premiação não ocupa o destaque principal.
- No contexto de loja, o bloco de premiação deixa de substituir o atingimento da meta. No contexto do agente, faixa atual, próxima faixa, premiação parcial e saldo para avançar ficam em um bloco secundário.
- Mantidos os controles de competência, a missão calculada para o restante do mês, os insights e o registro de Próxima Ação.
- Mantida a abertura do Modo Reunião sobreposta ao portal.

## Aplicar

Substitua os arquivos do repositório pelo conteúdo de `Portal_14_1_5_GitHub.zip`, faça commit e confira o deploy **Preview** no Vercel. O ZIP não contém `dist`, APK, credenciais, `.env` nem SQL. Não é necessário executar SQL para estes ajustes de apresentação.
