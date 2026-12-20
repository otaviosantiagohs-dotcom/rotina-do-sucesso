# Portal Unificado do Agente — versão 14.1.11

## Correções do Modo Reunião

- No contexto de loja, o destaque de valor agora se chama **Saldo para alcançar a meta da loja** e deixa de dizer “próxima faixa de premiação”.
- No contexto do agente, a próxima faixa é calculada a partir da base de atingimento e da meta, mesmo que existam pendências que deixem a premiação parcial.
- Quando não existir uma faixa superior na configuração vigente, a tela informa o motivo, como o limite de 30% sem CRM validado ou o alcance da faixa máxima.
- Mantida a projeção em reais: base de atingimento acumulada ÷ dias transcorridos × dias do mês.

## Publicação

Envie os arquivos de `Portal_14_1_11_GitHub.zip` ao GitHub e publique no Vercel Preview. Se ainda não executou a migração de campanhas, use `V14_1_7_CAMPANHAS_ROTINA.sql` no Supabase **Rotina de Sucesso** (não no Comercial); o SQL continua separado do ZIP.
