V13.4.12 — atualização incremental sobre V13.4.11
1. No banco Rotina (não Comercial), execute supabase/AVATAR_OTAVIO_V13_4_12.sql. Requer tabelas de gamificação existentes e usuário ativo otaviosantiago. Não altera avatar equipado.
2. No GitHub, substitua src/index.html e package.json e adicione public-assets/assets/avatars/player-otavio.webp, preservando caminhos. Aguarde build Vercel.
3. Acompanhar Resultados: botão Consultar vendas excluídas mostra registros CA, RC e CANCELADO dos filtros atuais, sem alterar cálculos.
4. Arsenal: Player Otávio fica disponível para a conta premiada, com escolha persistida pelo RPC existente. Logo centralizada e ampliada.
Validação: sintaxe dos scripts inline verificada com node --check. Banco remoto, build completo e navegador não verificados nesta sessão. Não publicar sobre versão anterior à 13.4.11 sem aplicar as atualizações intermediárias.
