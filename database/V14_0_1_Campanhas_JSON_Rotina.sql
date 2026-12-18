-- V14.0.1 · Campanhas JSON (banco Rotina de Sucesso)
-- Aplicar somente no projeto Supabase da Rotina. Não executar no banco Comercial.
create table if not exists public.rds_campaign_json_configs (
  code text primary key,
  name text not null,
  cycle text not null,
  start_month date not null,
  end_month date not null,
  visible boolean not null default true,
  config jsonb not null,
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  constraint rds_campaign_json_code_ck check (code ~ '^[A-Za-z0-9_-]{3,80}$'),
  constraint rds_campaign_json_dates_ck check (end_month >= start_month),
  constraint rds_campaign_json_object_ck check (jsonb_typeof(config) = 'object')
);

alter table public.rds_campaign_json_configs enable row level security;
revoke all on table public.rds_campaign_json_configs from anon, authenticated;

create or replace function public.rds_campaign_json_list(p_include_hidden boolean default false)
returns table(code text, name text, cycle text, start_month date, end_month date, visible boolean, config jsonb)
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare v_role text;
begin
  select p.role into v_role from public.profiles p where p.user_id = auth.uid() and p.active = true;
  if auth.uid() is null or v_role is null then raise exception 'unauthorized'; end if;
  if p_include_hidden and v_role <> 'performance' then raise exception 'forbidden'; end if;
  return query select c.code,c.name,c.cycle,c.start_month,c.end_month,c.visible,c.config
    from public.rds_campaign_json_configs c
    where c.visible or (p_include_hidden and v_role = 'performance')
    order by c.start_month desc,c.name asc;
end;
$$;

create or replace function public.rds_campaign_json_save(p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare v_role text; v_code text; v_name text; v_cycle text; v_start date; v_end date;
begin
  select p.role into v_role from public.profiles p where p.user_id = auth.uid() and p.active = true;
  if auth.uid() is null or v_role <> 'performance' then raise exception 'forbidden'; end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object'
     or octet_length(p_config::text) > 262144
     or p_config->>'schema' <> 'rotina-sucesso.campaign.v1'
     or jsonb_typeof(p_config->'metric') <> 'object' then raise exception 'invalid_campaign_json'; end if;
  v_code := p_config->>'code'; v_name := btrim(p_config->>'name'); v_cycle := p_config->>'cycle';
  if v_code is null or v_code !~ '^[A-Za-z0-9_-]{3,80}$' or v_name is null or length(v_name) < 2 or length(v_name) > 120 or v_cycle is null or length(v_cycle) > 40 then raise exception 'invalid_campaign_metadata'; end if;
  begin v_start := (p_config->>'start_month')::date; v_end := (p_config->>'end_month')::date;
  exception when others then raise exception 'invalid_campaign_dates'; end;
  if v_end < v_start or v_end - v_start > 370 then raise exception 'invalid_campaign_dates'; end if;
  insert into public.rds_campaign_json_configs(code,name,cycle,start_month,end_month,visible,config,updated_by,updated_at)
  values(v_code,v_name,v_cycle,v_start,v_end,true,p_config,auth.uid(),now())
  on conflict(code) do update set name=excluded.name,cycle=excluded.cycle,start_month=excluded.start_month,end_month=excluded.end_month,visible=true,config=excluded.config,updated_by=excluded.updated_by,updated_at=now();
  return jsonb_build_object('ok',true,'code',v_code);
end;
$$;

create or replace function public.rds_campaign_json_set_visibility(p_code text,p_visible boolean)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare v_role text; v_count integer;
begin
  select p.role into v_role from public.profiles p where p.user_id = auth.uid() and p.active = true;
  if auth.uid() is null or v_role <> 'performance' then raise exception 'forbidden'; end if;
  update public.rds_campaign_json_configs set visible=coalesce(p_visible,false),updated_by=auth.uid(),updated_at=now() where code=p_code;
  get diagnostics v_count = row_count;
  if v_count <> 1 then raise exception 'campaign_not_found'; end if;
  return jsonb_build_object('ok',true,'code',p_code,'visible',p_visible);
end;
$$;

revoke all on function public.rds_campaign_json_list(boolean) from public, anon;
revoke all on function public.rds_campaign_json_save(jsonb) from public, anon;
revoke all on function public.rds_campaign_json_set_visibility(text,boolean) from public, anon;
grant execute on function public.rds_campaign_json_list(boolean) to authenticated;
grant execute on function public.rds_campaign_json_save(jsonb) to authenticated;
grant execute on function public.rds_campaign_json_set_visibility(text,boolean) to authenticated;
