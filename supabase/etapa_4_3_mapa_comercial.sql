-- Somente leitura. Uma única saída CSV, sem clientes, senhas ou valores financeiros.
SELECT 'empresa' AS tipo, id::text AS id, NULL::text AS empresa_id, NULL::text AS loja_id, name AS nome, NULL::text AS codigo FROM public.companies WHERE is_active
UNION ALL SELECT 'loja', id::text, company_id::text, NULL, name, abbreviation FROM public.branches WHERE is_active
UNION ALL SELECT 'agente', id::text, company_id::text, branch_id::text, full_name, wintour_name FROM public.profiles WHERE is_actived AND is_seller
ORDER BY tipo, nome, id;
