-- V13 | ETAPA 4.3.1 | executar SOMENTE no Supabase Comercial.
-- Cria projeções restritas para o usuário técnico. Não modifica vendas ou regras financeiras.
-- As views usam os privilégios do proprietário (não do consumidor); o servidor deve
-- autenticar e limitar cada consulta por empresa/loja/agente antes de expor dados.
BEGIN;
CREATE SCHEMA IF NOT EXISTS portal_integracao;
REVOKE ALL ON SCHEMA portal_integracao FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA portal_integracao TO portal_comercial;

CREATE OR REPLACE VIEW portal_integracao.componentes_venda_v13
WITH (security_barrier=true) AS
SELECT t.id AS ticket_id, t.company_id, t.branch_id, t.issue_date,
       v.codigo, v.valor
FROM public.tickets t
CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(t.raw_payload->'valores')
 WHEN 'array' THEN t.raw_payload->'valores' WHEN 'object' THEN jsonb_build_array(t.raw_payload->'valores') ELSE '[]'::jsonb END) g(grupo)
CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(g.grupo->'item')
 WHEN 'array' THEN g.grupo->'item' WHEN 'object' THEN jsonb_build_array(g.grupo->'item') ELSE '[]'::jsonb END) i(item)
CROSS JOIN LATERAL (SELECT i.item->>'codigo' AS codigo, i.item->>'valor' AS valor) v
WHERE v.codigo IN ('taxa_du','taxa_cartao_du','comissao_ag','comissao_mp');

CREATE OR REPLACE VIEW portal_integracao.classificacao_venda_v13
WITH (security_barrier=true) AS
SELECT t.id AS ticket_id, t.company_id, t.branch_id, t.issue_date,
 NULLIF(btrim(t.raw_payload->>'codigo_produto'),'') AS codigo_produto,
 NULLIF(btrim(t.raw_payload->>'grupo_produto'),'') AS grupo_produto,
 NULLIF(btrim(t.raw_payload->>'motivo_viagem'),'') AS motivo_viagem
FROM public.tickets t;

-- Histórico por venda, não por cliente agregado: o portal aplicará escopo,
-- seleção de período e deduplicação antes de determinar a última compra.
CREATE OR REPLACE VIEW portal_integracao.contatos_venda_v13
WITH (security_barrier=true) AS
SELECT v.ticket_id, v.company_id, v.branch_id, v.client_uid,
 v.client_name, v.client_phone, v.client_email, v.sale_date,
 v.seller_name, v.branch_name, v.company_name,
 t.rota_resumida, t.status_code
FROM public.vw_client_sales v
JOIN public.tickets t ON t.id=v.ticket_id
 AND t.company_id=v.company_id AND t.branch_id=v.branch_id;

REVOKE ALL ON portal_integracao.componentes_venda_v13, portal_integracao.classificacao_venda_v13, portal_integracao.contatos_venda_v13 FROM PUBLIC, anon, authenticated, portal_comercial;
GRANT SELECT ON portal_integracao.componentes_venda_v13, portal_integracao.classificacao_venda_v13, portal_integracao.contatos_venda_v13 TO portal_comercial;
COMMIT;

-- Diagnóstico de chaves de nascimento/over em amostra de 1000 vendas recentes.
-- Retorna somente caminhos de chaves JSON e contagem, nunca valores pessoais.
WITH RECURSIVE amostra AS (
 SELECT id, raw_payload FROM public.tickets WHERE raw_payload IS NOT NULL ORDER BY issue_date DESC NULLS LAST, id LIMIT 1000
), arvore AS (
 SELECT id, ARRAY[]::text[] AS caminho, raw_payload AS valor, 0 AS profundidade FROM amostra
 UNION ALL
 SELECT a.id, a.caminho || k.chave, k.valor, a.profundidade+1
 FROM arvore a CROSS JOIN LATERAL (
 SELECT key AS chave, value AS valor FROM jsonb_each(CASE WHEN jsonb_typeof(a.valor)='object' THEN a.valor ELSE '{}'::jsonb END)
 UNION ALL
 SELECT '[]', value FROM jsonb_array_elements(CASE WHEN jsonb_typeof(a.valor)='array' THEN a.valor ELSE '[]'::jsonb END)
 ) k WHERE a.profundidade < 8
)
SELECT array_to_string(caminho,'.') AS caminho_json, count(DISTINCT id) AS vendas_na_amostra
FROM arvore WHERE caminho[array_length(caminho,1)] ~* '(nasc|birth|anivers|over|rav)'
GROUP BY caminho ORDER BY caminho_json;
