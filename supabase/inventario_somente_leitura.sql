-- Executar separadamente nos dois projetos. Não altera registros.
select table_schema, table_name, column_name, data_type, is_nullable
from information_schema.columns where table_schema not in ('pg_catalog','information_schema','auth','storage','vault','extensions','realtime','pgsodium','supabase_migrations') and table_schema not like 'pg_%' order by 1,2,ordinal_position;
select schemaname, tablename, policyname, roles, cmd, qual, with_check from pg_policies where schemaname='public' order by tablename,policyname;
select n.nspname as schema, c.relname as tabela, c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') order by 2;
select routine_schema,routine_name,data_type from information_schema.routines where routine_schema='public' order by 2;
