-- Supabase COMERCIAL. Somente leitura. Sem nomes, telefones ou datas individuais.
-- Preserva o motor V13; não usa funções de apuração antigas.
WITH amostra AS MATERIALIZED (
 SELECT id, raw_payload FROM public.tickets WHERE raw_payload IS NOT NULL
 ORDER BY issue_date DESC NULLS LAST, id LIMIT 1000
), componentes AS (
 SELECT a.id, i.item->>'codigo' AS codigo, i.item->>'valor' AS valor
 FROM amostra a
 CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(a.raw_payload->'valores') WHEN 'array' THEN a.raw_payload->'valores' WHEN 'object' THEN jsonb_build_array(a.raw_payload->'valores') ELSE '[]'::jsonb END) g(grupo)
 CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(g.grupo->'item') WHEN 'array' THEN g.grupo->'item' WHEN 'object' THEN jsonb_build_array(g.grupo->'item') ELSE '[]'::jsonb END) i(item)
), pax AS (
 SELECT a.id, p.obj FROM amostra a CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(a.raw_payload->'pax_normalizado') WHEN 'object' THEN jsonb_build_array(a.raw_payload->'pax_normalizado') WHEN 'array' THEN a.raw_payload->'pax_normalizado' ELSE '[]'::jsonb END) p(obj)
), chaves_pax AS (
 SELECT p.id,k.key,k.value FROM pax p CROSS JOIN LATERAL jsonb_each(CASE jsonb_typeof(p.obj) WHEN 'object' THEN p.obj ELSE '{}'::jsonb END) k
), resultado AS (
 SELECT 'amostra'::text AS grupo,'total'::text AS campo,count(*) AS vendas,count(*) AS preenchidos FROM amostra
 UNION ALL
 SELECT 'componente',codigo,count(DISTINCT id),count(DISTINCT id) FILTER (WHERE nullif(btrim(valor),'') IS NOT NULL AND valor ~ '^-?[0-9]+([.,][0-9]+)?$') FROM componentes WHERE codigo IS NOT NULL GROUP BY codigo
 UNION ALL
 SELECT 'raiz','over_ag',count(*) FILTER (WHERE raw_payload ? 'over_ag'),count(*) FILTER (WHERE nullif(btrim(raw_payload->>'over_ag'),'') IS NOT NULL) FROM amostra
 UNION ALL
 SELECT 'raiz','cta_du_rav',count(*) FILTER (WHERE raw_payload ? 'cta_du_rav'),count(*) FILTER (WHERE nullif(btrim(raw_payload->>'cta_du_rav'),'') IS NOT NULL) FROM amostra
 UNION ALL
 SELECT 'pax',key,count(DISTINCT id),count(DISTINCT id) FILTER (WHERE value <> 'null'::jsonb AND value <> '""'::jsonb) FROM chaves_pax GROUP BY key
 UNION ALL
 SELECT 'contatos','vendas_com_cliente',count(DISTINCT c.ticket_id),count(DISTINCT c.ticket_id) FILTER (WHERE nullif(btrim(c.client_uid),'') IS NOT NULL) FROM portal_integracao.contatos_venda_v13 c JOIN amostra a ON a.id=c.ticket_id
 UNION ALL
 SELECT 'contatos','telefone',count(DISTINCT c.ticket_id),count(DISTINCT c.ticket_id) FILTER (WHERE nullif(btrim(c.client_phone),'') IS NOT NULL) FROM portal_integracao.contatos_venda_v13 c JOIN amostra a ON a.id=c.ticket_id
 UNION ALL
 SELECT 'contatos','email',count(DISTINCT c.ticket_id),count(DISTINCT c.ticket_id) FILTER (WHERE nullif(btrim(c.client_email),'') IS NOT NULL) FROM portal_integracao.contatos_venda_v13 c JOIN amostra a ON a.id=c.ticket_id
)
SELECT * FROM resultado ORDER BY grupo,campo;
