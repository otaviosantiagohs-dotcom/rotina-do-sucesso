-- CONSULTA ÚNICA, somente leitura. Não execute funções comerciais.
-- Exportar como CSV (um resultado). Não contém dados de clientes, senhas ou vendas.
SELECT n.nspname AS esquema, p.proname AS funcao,
       pg_get_function_identity_arguments(p.oid) AS argumentos,
       pg_get_function_result(p.oid) AS retorno,
       p.prosecdef AS security_definer,
       has_function_privilege('portal_comercial',p.oid,'EXECUTE') AS usuario_pode_executar,
       pg_get_functiondef(p.oid) AS definicao
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prokind='f'
AND (p.proname LIKE 'apuracao_%' OR p.proname LIKE 'get_apuracao_%'
 OR p.proname IN ('ticket_net_profit','agent_commission_tier','get_agent_monthly_results','get_commercial_unit_details','get_supplier_analysis','get_seller_tickets','get_loja_meta_mensal'))
ORDER BY p.proname, argumentos;
