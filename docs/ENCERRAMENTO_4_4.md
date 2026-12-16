# Etapa 4.4 — conferência e entrega local

## Decisão de escopo
A planilha de premiação oficial de novembro **não** é requisito de validação do motor: pode conter concessões manuais. O cartucho financeiro é lido exclusivamente do Comercial, por competência, sem transferir para a Rotina. As bases permanecem separadas. Nenhuma nova migração SQL ou publicação intermediária autorizada.

## Evidência local e com os arquivos reais
- Comercial: 2.049 vendas, 7.191 componentes, 1.962 elegíveis e 87 fora da elegibilidade. A base de R$ 1.361.175,37 e a meta de R$ 952.823,51 são idênticas à auditoria ao vivo anterior.
- Cartucho: 106 linhas, 48 metas de lojas (R$ 1.215.000,00), CRM 49 sim/57 não. Não substituir os dados do cartucho por exceções de um fechamento manual. 104 Tenentes e 2 Aspirantes cadastrados; não inferir datas de promoção. Meta proporcional por dias corridos permanece simulação. Percentuais incompletos ou acima de 100% não são redistribuídos.
- Prévia automática: 1.878 próprias com correspondência exata no cartucho; 56 captações pelas regras confirmadas para novembro; 2 exceções 26526/26527 (Lyara/Samylle); 26 vendas em 13 grupos sem modalidade determinada. Meta atribuída R$ 941.015,92 e pendente R$ 11.807,59, soma R$ 952.823,51. Pendências não são convertidas em prêmio.
- Over Plus: 296 CNTACORDO, R$ 6.577,14 de over_emissor, igual a 1% da tarifa arredondado por venda; creditado ao emissor correspondente ao cartucho da unidade; zero divergência neste snapshot. Não aplicar aos demais fornecedores.
- Prévia gerencial: rota API com autenticação de gestor, leitura Comercial read-only na mesma transação, cartucho e vendas na mesma competência. Tela com filtros, tabelas ordenáveis e XLSX da prévia. Não usa registros simulados. Regras especiais de novembro não são herdadas.
- 49 testes automatizados locais, build e sintaxe do módulo HTML aprovados. A API nova não foi executada em ambiente publicado nem testada visualmente com sessão real nesta execução. Não declarar homologação de produção.

## Bloqueios da conclusão integral
A entrega NÃO é uma versão definitiva publicável. Ainda falta implementar e validar o fluxo de parametrização de rateios pendentes e concessões persistentes (não usar ajuste somente no navegador), escopos de acesso individual/capitão/performer de acordo com vínculos autorizados, conectar os painéis originais e exportações completas/contatos, validar a interface em sessão real e a publicação. A ausência da planilha oficial não é bloqueio. Nenhuma nova ação de coleta é necessária para novembro. O acesso à publicação não foi recuperado e não foi feito deploy. Não publicar pacote parcial como definitivo.

## Reprodução offline (não necessária ao usuário)
`node scripts/reconcile-4-4.cjs snapshot.json cartucho_anterior.json cartucho_final.json`
`node scripts/review-4-4.cjs snapshot.json cartucho_final.json`
`npm test && npm run build`

Os snapshots reais, credenciais e relatórios com dados individuais não são incluídos no ZIP de código. O histórico anterior fica preservado em ESTADO_4_4.md; afirmações antigas sobre necessidade da planilha oficial foram superadas.
