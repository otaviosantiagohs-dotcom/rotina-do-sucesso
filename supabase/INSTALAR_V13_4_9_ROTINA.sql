-- V13.4.9 — CORREÇÃO do instalador. Substitui integralmente o SQL anterior.
-- Executar exclusivamente no Supabase Rotina: vhlqutmtrsjjhjnfcgke.
-- A instalação cria dependências de Arena/Escudos e do editor de cartucho
-- se ausentes. Não remove dados nem altera o projeto Comercial.
-- Uma única transação; estados existentes preservados por ON CONFLICT e IF NOT EXISTS.
BEGIN;
DO $guard$
DECLARE obj text;
BEGIN
 IF to_regclass('public.profiles') IS NULL THEN
   RAISE EXCEPTION 'Projeto Rotina não identificado: falta public.profiles. Confirme o projeto Supabase.';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id='f8be96d5-3a50-4ffa-9005-8eb016192de9'::uuid AND username='otaviosantiago' AND role='performance' AND active) THEN
   RAISE EXCEPTION 'Projeto Rotina não identificado: usuário ADM de referência não encontrado. Confirme o projeto.';
 END IF;
 IF to_regprocedure('public.v13_cartucho_v2_perfil()') IS NULL THEN
   RAISE EXCEPTION 'Rotina identificada, mas falta a função de autenticação public.v13_cartucho_v2_perfil(). Envie esta mensagem para corrigirmos a dependência.';
 END IF;
 FOREACH obj IN ARRAY ARRAY['public.units','public.performers','public.performer_units','storage.buckets','storage.objects'] LOOP
   IF to_regclass(obj) IS NULL THEN
     RAISE EXCEPTION 'Rotina identificada, mas falta a tabela base %.',obj;
   END IF;
 END LOOP;
END $guard$;
CREATE SCHEMA IF NOT EXISTS portal_resultados_v13;
REVOKE ALL ON SCHEMA portal_resultados_v13 FROM PUBLIC,anon,authenticated;

create extension if not exists pgcrypto;
create schema if not exists private;

create table if not exists public.rds_arena_access (
  access_level text primary key check (access_level in ('aspirante','tenente','capitao','performance')),
  allowed boolean not null default false,
  changed_by uuid references public.profiles(user_id),
  updated_at timestamptz not null default now()
);
insert into public.rds_arena_access(access_level,allowed) values
 ('aspirante',false),('tenente',false),('capitao',false),('performance',true)
on conflict (access_level) do nothing;

create table if not exists public.rds_game_avatars (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 1 and 90),
 asset_path text not null,
 is_default boolean not null default false,
 enabled boolean not null default true,
 created_by uuid references public.profiles(user_id),
 created_at timestamptz not null default now(),
 unique(asset_path)
);
create table if not exists public.rds_game_awards (
 id uuid primary key default gen_random_uuid(),
 avatar_id uuid not null references public.rds_game_avatars(id),
 user_id uuid not null references public.profiles(user_id),
 granted_by uuid not null references public.profiles(user_id),
 reason text not null check(length(btrim(reason)) between 2 and 300),
 created_at timestamptz not null default now(),
 unique (avatar_id,user_id)
);
create table if not exists public.rds_game_equipped (
 user_id uuid primary key references public.profiles(user_id),
 avatar_id uuid not null references public.rds_game_avatars(id),
 updated_at timestamptz not null default now()
);
create table if not exists public.rds_game_shields (
 unit_id uuid primary key references public.units(id),
 asset_path text not null,
 updated_by uuid not null references public.profiles(user_id),
 updated_at timestamptz not null default now()
);
create table if not exists public.rds_game_audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null references public.profiles(user_id),
 action text not null,
 subject_user_id uuid,
 unit_id uuid,
 avatar_id uuid,
 context jsonb not null default '{}'::jsonb,
 at timestamptz not null default now()
);

create or replace function private.rds_game_admin() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(public.v13_cartucho_v2_perfil()='Administrador',false);
$$;
create or replace function private.rds_game_active() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.active is true);
$$;
create or replace function private.rds_game_unit_performer(p_unit uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.performers pf join public.performer_units pu on pu.performer_user_id=pf.user_id
 join public.profiles p on p.user_id=pf.user_id
 where pf.user_id=auth.uid() and pf.active is true and p.active is true and pu.unit_id=p_unit);
$$;

create or replace function public.rds_arena_can_access() returns boolean
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare x text;
begin
 if public.v13_cartucho_v2_perfil()='Administrador' then return true; end if;
 select case when role='performance' then 'performance' when role='gerente' then 'capitao'
 when career_rank='aspirante' then 'aspirante' else 'tenente' end into x
 from public.profiles where user_id=auth.uid() and active=true;
 if x is null then return false; end if;
 return coalesce((select allowed from public.rds_arena_access where access_level=x),false);
end; $$;
create or replace function public.rds_arena_set_access(p_level text,p_allowed boolean) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not private.rds_game_admin() then raise exception 'Acesso reservado ao Administrador'; end if;
 if p_level not in ('aspirante','tenente','capitao','performance') then raise exception 'Nível inválido'; end if;
 insert into public.rds_arena_access(access_level,allowed,changed_by,updated_at)
 values(p_level,p_allowed,auth.uid(),now())
 on conflict(access_level) do update set allowed=excluded.allowed,changed_by=excluded.changed_by,updated_at=now();
 insert into public.rds_game_audit(actor_id,action,context) values(auth.uid(),'arena_access',jsonb_build_object('level',p_level,'allowed',p_allowed));
end; $$;

create or replace function public.rds_game_create_avatar(p_name text,p_path text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare out_id uuid;
begin
 if not private.rds_game_admin() then raise exception 'Somente Performance pode publicar novos avatares'; end if;
 if p_path !~ '^avatars/[a-zA-Z0-9_/-]+\.(png|jpg|jpeg|webp)$' then raise exception 'Caminho inválido'; end if;
 insert into public.rds_game_avatars(name,asset_path,created_by) values(p_name,p_path,auth.uid()) returning id into out_id;
 insert into public.rds_game_audit(actor_id,action,avatar_id) values(auth.uid(),'create_avatar',out_id);
 return out_id;
end; $$;
create or replace function public.rds_game_grant_avatar(p_user uuid,p_avatar uuid,p_reason text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare target_unit uuid;
begin
 if not private.rds_game_active() then raise exception 'Usuário inativo'; end if;
 select unit_id into target_unit from public.profiles where user_id=p_user and active=true;
 if target_unit is null then raise exception 'Agente sem unidade ativa'; end if;
 if not (private.rds_game_admin() or private.rds_game_unit_performer(target_unit)) then raise exception 'Sem permissão para a unidade'; end if;
 if not exists(select 1 from public.rds_game_avatars where id=p_avatar and enabled=true and is_default=false) then raise exception 'Avatar exclusivo inválido'; end if;
 insert into public.rds_game_awards(avatar_id,user_id,granted_by,reason)
 values(p_avatar,p_user,auth.uid(),p_reason) on conflict(avatar_id,user_id) do nothing;
 insert into public.rds_game_audit(actor_id,action,subject_user_id,unit_id,avatar_id,context)
 values(auth.uid(),'grant_avatar',p_user,target_unit,p_avatar,jsonb_build_object('reason',p_reason));
end; $$;
create or replace function public.rds_game_equip(p_avatar uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not private.rds_game_active() then raise exception 'Usuário inativo'; end if;
 if not exists(select 1 from public.rds_game_avatars a where a.id=p_avatar and a.enabled=true and
      (a.is_default or exists(select 1 from public.rds_game_awards w where w.avatar_id=a.id and w.user_id=auth.uid()))) then
   raise exception 'Avatar não desbloqueado';
 end if;
 insert into public.rds_game_equipped(user_id,avatar_id,updated_at) values(auth.uid(),p_avatar,now())
 on conflict(user_id) do update set avatar_id=excluded.avatar_id,updated_at=now();
 insert into public.rds_game_audit(actor_id,action,avatar_id) values(auth.uid(),'equip_avatar',p_avatar);
end; $$;
create or replace function public.rds_game_set_shield(p_unit uuid,p_path text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if public.v13_cartucho_v2_perfil() IS DISTINCT FROM 'Administrador' and not private.rds_game_unit_performer(p_unit) then raise exception 'Escudo: acesso reservado ao Administrador ou Performer vinculado'; end if;
 if p_path is not null and p_path !~ ('^shields/'||p_unit::text||'/[a-zA-Z0-9_/-]+\.(png|jpg|jpeg|webp)$') then raise exception 'Caminho do escudo inválido'; end if;
 if p_path is null or p_path='' then
   delete from public.rds_game_shields where unit_id=p_unit;
 else
   insert into public.rds_game_shields(unit_id,asset_path,updated_by) values(p_unit,p_path,auth.uid())
   on conflict(unit_id) do update set asset_path=excluded.asset_path,updated_by=excluded.updated_by,updated_at=now();
 end if;
 insert into public.rds_game_audit(actor_id,action,unit_id,context)
 values(auth.uid(),'set_shield',p_unit,jsonb_build_object('restored',p_path is null));
end; $$;

-- O catálogo pode ser visto pelos usuários ativos; concessões pessoais não são públicas.
alter table public.rds_arena_access enable row level security;
alter table public.rds_game_avatars enable row level security;
alter table public.rds_game_awards enable row level security;
alter table public.rds_game_equipped enable row level security;
alter table public.rds_game_shields enable row level security;
alter table public.rds_game_audit enable row level security;

drop policy if exists rds_arena_read_admin on public.rds_arena_access;
create policy rds_arena_read_admin on public.rds_arena_access for select to authenticated using(private.rds_game_admin());
drop policy if exists rds_game_catalog_read on public.rds_game_avatars;
create policy rds_game_catalog_read on public.rds_game_avatars for select to authenticated using(private.rds_game_active());
drop policy if exists rds_game_awards_read on public.rds_game_awards;
create policy rds_game_awards_read on public.rds_game_awards for select to authenticated using(private.rds_game_active() and
 (user_id=auth.uid() or private.rds_game_admin() or exists(select 1 from public.profiles p where p.user_id=rds_game_awards.user_id and private.rds_game_unit_performer(p.unit_id))));
drop policy if exists rds_game_equipped_read on public.rds_game_equipped;
create policy rds_game_equipped_read on public.rds_game_equipped for select to authenticated using(private.rds_game_active());
drop policy if exists rds_game_shields_read on public.rds_game_shields;
create policy rds_game_shields_read on public.rds_game_shields for select to authenticated using(private.rds_game_active());

revoke all on public.rds_arena_access,public.rds_game_avatars,public.rds_game_awards,public.rds_game_equipped,public.rds_game_shields,public.rds_game_audit from anon,authenticated;
grant select on public.rds_arena_access,public.rds_game_avatars,public.rds_game_awards,public.rds_game_equipped,public.rds_game_shields to authenticated;
revoke all on function public.rds_arena_can_access(), public.rds_arena_set_access(text,boolean), public.rds_game_create_avatar(text,text),public.rds_game_grant_avatar(uuid,uuid,text),public.rds_game_equip(uuid),public.rds_game_set_shield(uuid,text) from public,anon;
grant execute on function public.rds_arena_can_access(), public.rds_arena_set_access(text,boolean), public.rds_game_create_avatar(text,text),public.rds_game_grant_avatar(uuid,uuid,text),public.rds_game_equip(uuid),public.rds_game_set_shield(uuid,text) to authenticated;

-- Storage: arquivos binários, protegendo escrita pela identidade autenticada.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('rds-game-assets','rds-game-assets',true,2097152,array['image/png','image/jpeg','image/webp'])
on conflict(id) do nothing;
drop policy if exists rds_game_storage_upload on storage.objects;
create policy rds_game_storage_upload on storage.objects for insert to authenticated
 with check(bucket_id='rds-game-assets' and (
 (private.rds_game_admin() and (storage.foldername(name))[1] in ('avatars','shields'))
 or ((storage.foldername(name))[1]='shields' and exists(
   select 1 from public.units u where u.id::text=(storage.foldername(name))[2]
     and private.rds_game_unit_performer(u.id)
 ))
));
-- Não disponibilizar update/delete de arquivos aos usuários: novas versões recebem novo caminho.

-- Avatares iniciais: SVGs estáticos versionados no GitHub, não enviados para Storage.
insert into public.rds_game_avatars(id,name,asset_path,is_default) values
 ('00000000-0000-4000-8000-000000000001','Sombra','assets/avatars/sombra.svg',true),
 ('00000000-0000-4000-8000-000000000002','Falcão','assets/avatars/falcao.svg',true),
 ('00000000-0000-4000-8000-000000000003','Nexus','assets/avatars/nexus.svg',true),
 ('00000000-0000-4000-8000-000000000004','Espectro','assets/avatars/espectro.svg',true),
 ('00000000-0000-4000-8000-000000000005','Vetor','assets/avatars/vetor.svg',true),
 ('00000000-0000-4000-8000-000000000006','Blaze','assets/avatars/blaze.svg',true),
 ('00000000-0000-4000-8000-000000000007','Atlas','assets/avatars/atlas.svg',true),
 ('00000000-0000-4000-8000-000000000008','Código','assets/avatars/codigo.svg',true)
on conflict(id) do nothing;

CREATE TABLE IF NOT EXISTS portal_resultados_v13.cartucho_editor (
 competencia date NOT NULL CHECK(extract(day from competencia)=1),
 revision integer NOT NULL CHECK(revision>0),
 agents jsonb NOT NULL CHECK(jsonb_typeof(agents)='array'),
 targets jsonb NOT NULL CHECK(jsonb_typeof(targets)='array'),
 actor uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(competencia,revision)
);
ALTER TABLE portal_resultados_v13.cartucho_editor ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_resultados_v13.cartucho_editor FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.v13_cartucho_editor_ler(p_competencia date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT jsonb_build_object('revision',revision,'agents',agents,'targets',targets)
 FROM portal_resultados_v13.cartucho_editor WHERE competencia=p_competencia ORDER BY revision DESC LIMIT 1),jsonb_build_object('revision',0));
$$;
REVOKE ALL ON FUNCTION public.v13_cartucho_editor_ler(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v13_cartucho_editor_ler(date) TO service_role;
CREATE OR REPLACE FUNCTION public.v13_cartucho_editor_salvar(p_competencia date,p_revision integer,p_agents jsonb,p_targets jsonb,p_actor uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=p_actor AND active AND role='performance') THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 IF p_competencia IS NULL OR extract(day from p_competencia)<>1 OR p_competencia<'2026-06-01' OR p_revision IS NULL OR p_revision<0 OR jsonb_typeof(p_agents) IS DISTINCT FROM 'array' OR jsonb_typeof(p_targets) IS DISTINCT FROM 'array' OR jsonb_array_length(p_agents)>10000 OR jsonb_array_length(p_targets)>1000 THEN RAISE EXCEPTION 'Cartucho inválido'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('cartucho-portal:'||p_competencia::text,0));
 SELECT coalesce(max(revision),0) INTO v FROM portal_resultados_v13.cartucho_editor WHERE competencia=p_competencia;
 IF v<>p_revision THEN RAISE EXCEPTION 'Revisão alterada' USING ERRCODE='40001'; END IF;
 INSERT INTO portal_resultados_v13.cartucho_editor(competencia,revision,agents,targets,actor) VALUES(p_competencia,v+1,p_agents,p_targets,p_actor);
 RETURN v+1;
END $$;
REVOKE ALL ON FUNCTION public.v13_cartucho_editor_salvar(date,integer,jsonb,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v13_cartucho_editor_salvar(date,integer,jsonb,jsonb,uuid) TO service_role;


COMMIT;
NOTIFY pgrst,'reload schema';
SELECT
 'V13.4.9 — atualização instalada' AS resultado,
 to_regclass('portal_resultados_v13.cartucho_editor') IS NOT NULL AS cartucho,
 to_regprocedure('public.v13_cartucho_editor_salvar(date,integer,jsonb,jsonb,uuid)') IS NOT NULL AS salvar_cartucho,
 to_regclass('public.rds_arena_access') IS NOT NULL AS arena,
 to_regclass('public.rds_game_shields') IS NOT NULL AS escudos,
 to_regclass('portal_resultados_v13.vinculos') IS NOT NULL AS vinculos_anteriores;
