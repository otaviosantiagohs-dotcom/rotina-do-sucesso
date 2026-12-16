-- Somente leitura. Uma única saída CSV.
SELECT 'empresa' AS tipo, id::text AS id, NULL::text AS empresa_id, NULL::text AS loja_id, name AS nome, NULL::text AS codigo FROM public.companies WHERE active
UNION ALL SELECT 'loja', id::text, company_id::text, NULL, name, short_code FROM public.units WHERE active
UNION ALL SELECT 'agente', user_id::text, company_id::text, unit_id::text, concat_ws(' ',first_name,last_name), username FROM public.profiles WHERE active
ORDER BY tipo, nome, id;
