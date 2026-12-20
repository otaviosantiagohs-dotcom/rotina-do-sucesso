# Portal Unificado do Agente — versão 14.1.10

## Correção do build

- Corrigida a validação de build que exigia o SQL de campanhas dentro do repositório. O SQL continua separado do ZIP, como deve ser para envio ao GitHub.
- As checagens do build validam os arquivos da aplicação e a integração de campanhas sem depender do arquivo SQL estar no repositório.
- Mantida a projeção de fechamento em reais, calculada com a base de atingimento de meta ÷ dias transcorridos × dias do mês.

## Publicação

Envie os arquivos de `Portal_14_1_10_GitHub.zip` ao GitHub e publique no Vercel Preview. Se ainda não executou a migração da gestão de campanhas, execute `V14_1_7_CAMPANHAS_ROTINA.sql` no Supabase **Rotina de Sucesso**, não no Comercial.
