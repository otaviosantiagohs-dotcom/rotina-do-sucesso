-- Executar exclusivamente no Supabase Comercial, como proprietário de tickets.
-- Não altera vendas, fórmulas existentes ou políticas RLS.
BEGIN;
CREATE SCHEMA IF NOT EXISTS portal_integracao;
REVOKE ALL ON SCHEMA portal_integracao FROM PUBLIC;
CREATE VIEW portal_integracao.componentes_venda_v13 WITH (security_barrier=true) AS
SELECT t.id AS ticket_id, t.company_id, t.branch_id, t.issue_date,
       v.codigo, v.valor
FROM public.tickets t
CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(t.raw_payload->'valores')
 WHEN 'array' THEN t.raw_payload->'valores' WHEN 'object' THEN jsonb_build_array(t.raw_payload->'valores') ELSE '[]'::jsonb END) g(grupo)
CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(g.grupo->'item')
 WHEN 'array' THEN g.grupo->'item' WHEN 'object' THEN jsonb_build_array(g.grupo->'item') ELSE '[]'::jsonb END) i(item)
CROSS JOIN LATERAL (SELECT i.item->>'codigo' AS codigo, i.item->>'valor' AS valor) v
WHERE v.codigo IN ('taxa_du','taxa_cartao_du','comissao_ag','comissao_mp');
REVOKE ALL ON portal_integracao.componentes_venda_v13 FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA portal_integracao TO portal_comercial;
GRANT SELECT ON portal_integracao.componentes_venda_v13 TO portal_comercial;
COMMIT;
