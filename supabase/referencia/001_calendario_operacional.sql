-- ROTINA DE SUCESSO — CALENDÁRIO OPERACIONAL V1.7
-- PROPOSTA DE MIGRAÇÃO. REVISAR EM HOMOLOGAÇÃO ANTES DE PRODUÇÃO.
-- Dependências já existentes (V10.4): public.profiles(user_id UUID,role,active,unit_id),
-- public.units(id UUID), public.performers(user_id UUID,active),
-- public.performer_units(performer_user_id UUID,unit_id UUID).
-- Não altera dados ou objetos antigos. Não concede escrita direta de tabelas ao navegador.

begin;
create extension if not exists pgcrypto;
create schema if not exists private;

create table if not exists public.rds_cal_shifts (
  performer_user_id uuid not null references public.performers(user_id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  enabled boolean not null default false,
  starts_at time not null default '09:00',
  ends_at time not null default '17:00',
  break_starts_at time,
  break_ends_at time,
  updated_at timestamptz not null default now(),
  primary key (performer_user_id, weekday),
  constraint cal_shift_order check (starts_at < ends_at),
  constraint cal_shift_break check (
    (break_starts_at is null and break_ends_at is null)
    or (break_starts_at is not null and break_ends_at is not null
       and starts_at <= break_starts_at and break_starts_at < break_ends_at and break_ends_at <= ends_at)
  )
);

create table if not exists public.rds_cal_blocks (
  id uuid primary key default gen_random_uuid(),
  performer_user_id uuid not null references public.performers(user_id),
  on_date date not null,
  starts_at time not null,
  reason text,
  created_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  unique (performer_user_id,on_date,starts_at)
);

create table if not exists public.rds_cal_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('meeting','commercial')),
  status text not null check (status in ('pending','scheduled','rejected','done','notdone','canceled')),
  unit_id uuid not null references public.units(id),
  agent_user_id uuid references public.profiles(user_id),
  performer_user_id uuid references public.performers(user_id),
  team_event boolean not null default false,
  title text not null check (length(btrim(title)) between 1 and 180),
  on_date date not null,
  starts_at time not null,
  duration_minutes integer not null default 30 check (duration_minutes in (30,60,90,120,150,180)),
  shared_notes text not null default '',
  internal_notes text not null default '',
  execution_notes text not null default '',
  rejection_reason text,
  created_by uuid not null references public.profiles(user_id),
  reviewed_by uuid references public.profiles(user_id),
  reviewed_at timestamptz,
  completed_by uuid references public.profiles(user_id),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cal_meeting_performer check (kind <> 'meeting' or performer_user_id is not null),
  constraint cal_meeting_agent check (kind <> 'meeting' or agent_user_id is not null),
  constraint cal_team_only_commercial check (not team_event or kind = 'commercial'),
  constraint cal_team_not_agent check (not team_event or agent_user_id is null)
);
create index if not exists rds_cal_ev_by_date on public.rds_cal_events(on_date,starts_at);
create index if not exists rds_cal_ev_by_unit on public.rds_cal_events(unit_id,on_date);
create index if not exists rds_cal_ev_by_performer on public.rds_cal_events(performer_user_id,on_date);
create index if not exists rds_cal_ev_by_agent on public.rds_cal_events(agent_user_id,on_date);

create table if not exists public.rds_cal_actions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.rds_cal_events(id),
  unit_id uuid not null references public.units(id),
  assignee_user_id uuid not null references public.profiles(user_id),
  description text not null check (length(btrim(description)) between 1 and 1000),
  due_on date not null,
  state text not null default 'pending' check (state in ('pending','doing','done')),
  result_notes text not null default '',
  created_by uuid not null references public.profiles(user_id),
  completed_by uuid references public.profiles(user_id),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rds_cal_actions_unit on public.rds_cal_actions(unit_id,due_on);
create index if not exists rds_cal_actions_assignee on public.rds_cal_actions(assignee_user_id,due_on);

create table if not exists public.rds_cal_audit (
  id bigint generated always as identity primary key,
  object_type text not null,
  object_id uuid not null,
  operation text not null,
  unit_id uuid,
  actor_user_id uuid,
  before_data jsonb,
  after_data jsonb,
  recorded_at timestamptz not null default now()
);
create index if not exists rds_cal_audit_unit on public.rds_cal_audit(unit_id,recorded_at desc);

-- Helpers: fixar privilégios em servidor, sem confiar em parâmetros de perfil do browser.
create or replace function private.rds_cal_active() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.active is true);
$$;
create or replace function private.rds_cal_performer() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.performers f join public.profiles p on p.user_id=f.user_id
               where f.user_id=auth.uid() and f.active is true and p.active is true);
$$;
create or replace function private.rds_cal_admin() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 -- Preserve a regra da V10.4: o usuário Performance conserva acesso gerencial,
 -- mesmo quando também exerce a função adicional de Performer.
 select exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.active is true
                and p.role='performance');
$$;
create or replace function private.rds_cal_captain(p_unit uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.active is true
               and p.role='gerente' and p.unit_id=p_unit);
$$;
create or replace function private.rds_cal_in_unit(p_unit uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.active is true
               and p.unit_id=p_unit and p.role in ('gerente','colaborador'));
$$;
create or replace function private.rds_cal_performer_unit(p_unit uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select private.rds_cal_performer() and exists(
    select 1 from public.performer_units pu
    where pu.performer_user_id=auth.uid() and pu.unit_id=p_unit);
$$;

alter table public.rds_cal_events enable row level security;
alter table public.rds_cal_actions enable row level security;
alter table public.rds_cal_shifts enable row level security;
alter table public.rds_cal_blocks enable row level security;
alter table public.rds_cal_audit enable row level security;

-- Ler eventos: própria reunião, performer responsável, capitão da própria loja e admin.
drop policy if exists rds_cal_events_read on public.rds_cal_events;
create policy rds_cal_events_read on public.rds_cal_events for select to authenticated using (
 private.rds_cal_active() and
 (private.rds_cal_admin() or agent_user_id=auth.uid() or performer_user_id=auth.uid()
    or private.rds_cal_captain(unit_id))
);
drop policy if exists rds_cal_actions_read on public.rds_cal_actions;
create policy rds_cal_actions_read on public.rds_cal_actions for select to authenticated using (
 private.rds_cal_active() and (private.rds_cal_admin() or assignee_user_id=auth.uid()
   or private.rds_cal_captain(unit_id)
   or exists(select 1 from public.rds_cal_events e where e.id=event_id and e.performer_user_id=auth.uid()))
);
-- A disponibilidade pode ser consultada por usuários ativos; não contém motivo sensível.
drop policy if exists rds_cal_shifts_read on public.rds_cal_shifts;
create policy rds_cal_shifts_read on public.rds_cal_shifts for select to authenticated using (private.rds_cal_active());
drop policy if exists rds_cal_blocks_read on public.rds_cal_blocks;
create policy rds_cal_blocks_read on public.rds_cal_blocks for select to authenticated using (private.rds_cal_active());
drop policy if exists rds_cal_audit_read on public.rds_cal_audit;
create policy rds_cal_audit_read on public.rds_cal_audit for select to authenticated using (
 private.rds_cal_active() and (private.rds_cal_admin() or private.rds_cal_captain(unit_id)
    or (object_type='event' and exists(select 1 from public.rds_cal_events e where e.id=object_id and e.performer_user_id=auth.uid())))
);

-- Sem políticas de INSERT/UPDATE/DELETE: todo WRITE deve usar RPC controlada.
revoke all on public.rds_cal_events,public.rds_cal_actions,public.rds_cal_shifts,public.rds_cal_blocks,public.rds_cal_audit from anon,authenticated;
-- SELECT por coluna: RLS não protege notas internas!
grant select(id,kind,status,unit_id,agent_user_id,performer_user_id,team_event,title,on_date,starts_at,
 duration_minutes,shared_notes,rejection_reason,created_by,reviewed_by,reviewed_at,completed_by,completed_at,created_at,updated_at)
 on public.rds_cal_events to authenticated;
grant select on public.rds_cal_actions,public.rds_cal_shifts to authenticated;
grant select(id,performer_user_id,on_date,starts_at,created_at) on public.rds_cal_blocks to authenticated;
-- NUNCA liberar SELECT direto no audit: before_data/after_data podem conter notas internas.

create or replace function private.rds_cal_valid_slot(p_perf uuid,p_date date,p_time time,p_duration int,p_exclude uuid default null)
returns boolean language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s public.rds_cal_shifts%rowtype; t timestamp; fin timestamp; b1 timestamp; b2 timestamp;
begin
 if p_duration not in (30,60,90,120,150,180) then return false; end if;
 select * into s from public.rds_cal_shifts where performer_user_id=p_perf and weekday=extract(dow from p_date)::int and enabled is true;
 if not found then return false; end if;
 t:=p_date+p_time; fin:=t+make_interval(mins=>p_duration);
 if t < p_date+s.starts_at or fin > p_date+s.ends_at then return false; end if;
 if s.break_starts_at is not null then
   b1:=p_date+s.break_starts_at; b2:=p_date+s.break_ends_at;
   if t < b2 and fin > b1 then return false; end if;
 end if;
 -- Blocos de 30 minutos começando no início REAL da jornada.
 if mod((extract(epoch from (p_time-s.starts_at))/60)::integer,30)<>0 then return false; end if;
 if exists(select 1 from public.rds_cal_blocks b where b.performer_user_id=p_perf and b.on_date=p_date
     and (p_date+b.starts_at) < fin and (p_date+b.starts_at)+interval '30 minutes' > t) then return false; end if;
 if exists(select 1 from public.rds_cal_events e where e.performer_user_id=p_perf and e.on_date=p_date
     and e.status in ('scheduled','done') and e.id is distinct from p_exclude
     and (e.on_date+e.starts_at) < fin
     and (e.on_date+e.starts_at)+make_interval(mins=>e.duration_minutes) > t) then return false; end if;
 return true;
end; $$;

create or replace function public.rds_cal_request_meeting(p_performer uuid,p_date date,p_time time,p_title text default 'Solicitação de reunião de Performance',p_note text default '')
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare my_unit uuid; nid uuid;
begin
 if not private.rds_cal_active() then raise exception 'Usuário inativo'; end if;
 select unit_id into my_unit from public.profiles where user_id=auth.uid() and role in ('colaborador','gerente');
 if my_unit is null then raise exception 'Solicitação reservada a agente/capitão com unidade'; end if;
 if not exists(select 1 from public.performers where user_id=p_performer and active is true) then raise exception 'Performer inválido'; end if;
 if not exists(select 1 from public.performer_units where performer_user_id=p_performer and unit_id=my_unit) then raise exception 'Performer não atende esta unidade'; end if;
 if not private.rds_cal_valid_slot(p_performer,p_date,p_time,30) then raise exception 'Horário não disponível'; end if;
 if p_date < (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Data passada'; end if;
 insert into public.rds_cal_events(kind,status,unit_id,agent_user_id,performer_user_id,title,on_date,starts_at,duration_minutes,shared_notes,created_by)
 values('meeting','pending',my_unit,auth.uid(),p_performer,coalesce(nullif(btrim(p_title),''),'Solicitação de reunião de Performance'),p_date,p_time,30,coalesce(p_note,''),auth.uid()) returning id into nid;
 return nid;
end; $$;

create or replace function public.rds_cal_review_meeting(p_event_id uuid,p_approve boolean,p_reason text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rds_cal_events%rowtype;
begin
 if not private.rds_cal_performer() then raise exception 'Apenas performer pode responder'; end if;
 select * into e from public.rds_cal_events where id=p_event_id for update;
 if not found or e.kind<>'meeting' or e.status<>'pending' or e.performer_user_id<>auth.uid() then raise exception 'Solicitação não autorizada'; end if;
 -- Serializa respostas para o mesmo performer/dia: protege contra aprovação simultânea.
 perform pg_advisory_xact_lock(hashtext(e.performer_user_id::text||e.on_date::text));
 if p_approve and not private.rds_cal_valid_slot(e.performer_user_id,e.on_date,e.starts_at,e.duration_minutes,e.id) then
    raise exception 'Horário ocupado, bloqueado ou fora da jornada';
 end if;
 if not p_approve and nullif(btrim(coalesce(p_reason,'')),'') is null then raise exception 'Informe o motivo da recusa'; end if;
 update public.rds_cal_events set status=case when p_approve then 'scheduled' else 'rejected' end,
     rejection_reason=case when p_approve then null else p_reason end,
     reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() where id=e.id;
end; $$;

create or replace function public.rds_cal_create_event(p_kind text,p_unit uuid,p_agent uuid,p_performer uuid,p_date date,p_time time,p_duration int,p_title text,p_shared_note text default '',p_internal_note text default '',p_team boolean default false)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare nid uuid;
begin
 if not private.rds_cal_active() then raise exception 'Usuário inativo'; end if;
 if not (private.rds_cal_admin() or private.rds_cal_performer_unit(p_unit)) then raise exception 'Criação de evento reservada à Gerência e Performance'; end if;
 if p_kind not in ('meeting','commercial') then raise exception 'Tipo inválido'; end if;
 if p_kind='meeting' and (p_performer is null or p_agent is null or p_team) then raise exception 'Reunião requer performer e participante'; end if;
 if p_kind='commercial' and (p_team and p_agent is not null) then raise exception 'Equipe e agente são mutuamente exclusivos'; end if;
 if p_agent is not null and not exists(select 1 from public.profiles where user_id=p_agent and unit_id=p_unit and active is true) then raise exception 'Agente fora da loja selecionada'; end if;
 if p_performer is not null and not exists(select 1 from public.performers where user_id=p_performer and active is true) then raise exception 'Performer inativo'; end if;
 if p_kind='meeting' then
    if private.rds_cal_performer() and not private.rds_cal_admin() and p_performer<>auth.uid() then raise exception 'Performer só agenda a própria agenda'; end if;
    perform pg_advisory_xact_lock(hashtext(p_performer::text||p_date::text));
    if not private.rds_cal_valid_slot(p_performer,p_date,p_time,p_duration) then raise exception 'Horário indisponível'; end if;
 end if;
 insert into public.rds_cal_events(kind,status,unit_id,agent_user_id,performer_user_id,team_event,title,on_date,starts_at,duration_minutes,shared_notes,internal_notes,created_by)
 values(p_kind,'scheduled',p_unit,p_agent,p_performer,coalesce(p_team,false),p_title,p_date,p_time,p_duration,coalesce(p_shared_note,''),coalesce(p_internal_note,''),auth.uid()) returning id into nid;
 return nid;
end; $$;

create or replace function public.rds_cal_record_event(p_event_id uuid,p_result text,p_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rds_cal_events%rowtype;
begin
 select * into e from public.rds_cal_events where id=p_event_id for update;
 if not found or e.status<>'scheduled' then raise exception 'Compromisso não está agendado'; end if;
 if not (private.rds_cal_admin() or (private.rds_cal_performer() and e.performer_user_id=auth.uid()) or (e.kind='commercial' and private.rds_cal_captain(e.unit_id))) then raise exception 'Sem permissão'; end if;
 if p_result not in ('done','notdone') then raise exception 'Resultado inválido'; end if;
 update public.rds_cal_events set status=p_result,execution_notes=coalesce(p_note,''),completed_by=auth.uid(),completed_at=now(),updated_at=now() where id=e.id;
end; $$;

create or replace function public.rds_cal_program_action(p_unit uuid,p_assignee uuid,p_description text,p_due date,p_event uuid default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare nid uuid;
begin
 if not (private.rds_cal_admin() or private.rds_cal_performer_unit(p_unit)) then raise exception 'Apenas Gerência/Performance podem programar ações'; end if;
 if p_event is not null and not exists(select 1 from public.rds_cal_events where id=p_event and unit_id=p_unit) then raise exception 'Evento de origem não pertence à loja'; end if;
 if not exists(select 1 from public.profiles where user_id=p_assignee and active is true and (unit_id=p_unit or user_id=auth.uid())) then raise exception 'Responsável inválido para a unidade'; end if;
 insert into public.rds_cal_actions(event_id,unit_id,assignee_user_id,description,due_on,created_by)
 values(p_event,p_unit,p_assignee,p_description,p_due,auth.uid()) returning id into nid;
 return nid;
end; $$;

create or replace function public.rds_cal_complete_action(p_action uuid,p_note text default '')
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.rds_cal_actions%rowtype;
begin
 select * into a from public.rds_cal_actions where id=p_action for update;
 if not found then raise exception 'Ação não encontrada'; end if;
 if not (private.rds_cal_admin() or private.rds_cal_captain(a.unit_id) or a.assignee_user_id=auth.uid()) then raise exception 'Sem permissão'; end if;
 update public.rds_cal_actions set state='done',result_notes=coalesce(p_note,''),completed_by=auth.uid(),completed_at=now(),updated_at=now() where id=a.id;
end; $$;

create or replace function public.rds_cal_save_shift(p_weekday int,p_enabled boolean,p_start time,p_end time,p_break_start time default null,p_break_end time default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not private.rds_cal_performer() then raise exception 'Jornada reservada a performer'; end if;
 if p_weekday not between 0 and 6 or p_start>=p_end or
   ((p_break_start is null)<>(p_break_end is null)) or
   (p_break_start is not null and not (p_start<=p_break_start and p_break_start<p_break_end and p_break_end<=p_end))
 then raise exception 'Jornada inválida'; end if;
 -- Não permitir alteração retroativa que invalide agendamentos confirmados futuros.
 if exists(select 1 from public.rds_cal_events e where e.performer_user_id=auth.uid() and e.status='scheduled'
      and e.on_date >= (now() at time zone 'America/Sao_Paulo')::date and extract(dow from e.on_date)::int=p_weekday
      and (not p_enabled or e.starts_at < p_start or (e.on_date+e.starts_at)+make_interval(mins=>e.duration_minutes)>e.on_date+p_end
         or (p_break_start is not null and (e.on_date+e.starts_at)<e.on_date+p_break_end
             and (e.on_date+e.starts_at)+make_interval(mins=>e.duration_minutes)>e.on_date+p_break_start))) then
    raise exception 'Existem agendamentos confirmados incompatíveis com essa jornada';
 end if;
 insert into public.rds_cal_shifts(performer_user_id,weekday,enabled,starts_at,ends_at,break_starts_at,break_ends_at)
 values(auth.uid(),p_weekday,p_enabled,p_start,p_end,p_break_start,p_break_end)
 on conflict(performer_user_id,weekday) do update set enabled=excluded.enabled,starts_at=excluded.starts_at,ends_at=excluded.ends_at,
   break_starts_at=excluded.break_starts_at,break_ends_at=excluded.break_ends_at,updated_at=now();
end; $$;

create or replace function public.rds_cal_toggle_block(p_date date,p_time time,p_block boolean,p_reason text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not private.rds_cal_performer() then raise exception 'Bloqueio reservado a performer'; end if;
 if p_block then
   if not private.rds_cal_valid_slot(auth.uid(),p_date,p_time,30) then raise exception 'Horário ocupado, bloqueado ou fora da jornada'; end if;
   insert into public.rds_cal_blocks(performer_user_id,on_date,starts_at,reason,created_by)
   values(auth.uid(),p_date,p_time,p_reason,auth.uid()) on conflict(performer_user_id,on_date,starts_at) do nothing;
 else
   delete from public.rds_cal_blocks where performer_user_id=auth.uid() and on_date=p_date and starts_at=p_time;
 end if;
end; $$;

create or replace function private.rds_cal_audit_changes()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare before_j jsonb; after_j jsonb; obj_id uuid; unit uuid;
begin
 if tg_op='INSERT' then before_j:=null;after_j:=to_jsonb(new);obj_id:=new.id;unit:=new.unit_id;
 elsif tg_op='UPDATE' then before_j:=to_jsonb(old);after_j:=to_jsonb(new);obj_id:=new.id;unit:=new.unit_id;
 else before_j:=to_jsonb(old);after_j:=null;obj_id:=old.id;unit:=old.unit_id;end if;
 insert into public.rds_cal_audit(object_type,object_id,operation,unit_id,actor_user_id,before_data,after_data)
 values(case when tg_table_name='rds_cal_events' then 'event' else 'action' end,obj_id,tg_op,unit,auth.uid(),before_j,after_j);
 return coalesce(new,old);
end; $$;
drop trigger if exists trg_rds_cal_events_audit on public.rds_cal_events;
create trigger trg_rds_cal_events_audit after insert or update or delete on public.rds_cal_events
for each row execute function private.rds_cal_audit_changes();
drop trigger if exists trg_rds_cal_actions_audit on public.rds_cal_actions;
create trigger trg_rds_cal_actions_audit after insert or update or delete on public.rds_cal_actions
for each row execute function private.rds_cal_audit_changes();

-- Garantir mínimo privilégio. Execução RPC apenas para autenticados.
revoke all on function public.rds_cal_request_meeting(uuid,date,time,text,text) from public,anon;
revoke all on function public.rds_cal_review_meeting(uuid,boolean,text) from public,anon;
revoke all on function public.rds_cal_create_event(text,uuid,uuid,uuid,date,time,integer,text,text,text,boolean) from public,anon;
revoke all on function public.rds_cal_record_event(uuid,text,text) from public,anon;
revoke all on function public.rds_cal_program_action(uuid,uuid,text,date,uuid) from public,anon;
revoke all on function public.rds_cal_complete_action(uuid,text) from public,anon;
revoke all on function public.rds_cal_save_shift(integer,boolean,time,time,time,time) from public,anon;
revoke all on function public.rds_cal_toggle_block(date,time,boolean,text) from public,anon;
grant execute on function public.rds_cal_request_meeting(uuid,date,time,text,text),public.rds_cal_review_meeting(uuid,boolean,text),
 public.rds_cal_create_event(text,uuid,uuid,uuid,date,time,integer,text,text,text,boolean),public.rds_cal_record_event(uuid,text,text),
 public.rds_cal_program_action(uuid,uuid,text,date,uuid),public.rds_cal_complete_action(uuid,text),
 public.rds_cal_save_shift(integer,boolean,time,time,time,time),public.rds_cal_toggle_block(date,time,boolean,text) to authenticated;

-- Detalhes reservados: performer vinculado, ou admin. Nunca enviar nota interna a agentes.
create or replace function public.rds_cal_event_details(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare e public.rds_cal_events%rowtype; can_private boolean;
begin
 select * into e from public.rds_cal_events where id=p_event;
 if not found then raise exception 'Não encontrado'; end if;
 if not private.rds_cal_active() or not (private.rds_cal_admin() or e.performer_user_id=auth.uid()
      or e.agent_user_id=auth.uid() or private.rds_cal_captain(e.unit_id)) then raise exception 'Sem permissão'; end if;
 can_private := private.rds_cal_admin() or e.performer_user_id=auth.uid();
 return jsonb_build_object('id',e.id,'kind',e.kind,'status',e.status,'unit_id',e.unit_id,
  'agent_user_id',e.agent_user_id,'performer_user_id',e.performer_user_id,
  'title',e.title,'on_date',e.on_date,'starts_at',e.starts_at,'duration_minutes',e.duration_minutes,
  'shared_notes',e.shared_notes,'internal_notes',case when can_private then e.internal_notes else null end,
  'execution_notes',case when can_private or private.rds_cal_captain(e.unit_id) then e.execution_notes else null end,
  'rejection_reason',e.rejection_reason,'created_by',e.created_by,'reviewed_by',e.reviewed_by);
end; $$;
revoke all on function public.rds_cal_event_details(uuid) from public,anon;
grant execute on function public.rds_cal_event_details(uuid) to authenticated;
-- Histórico auditável: consultar em RPC de projeção sem payload JSONB sensível.
-- Aplicação cliente deve usar esta função para notas internas, e não SELECT * nas tabelas.

-- Lista segura de Performers da unidade; agente nunca escolhe uma carteira externa.
create or replace function public.rds_cal_available_performers(p_unit uuid)
returns table(user_id uuid,display_name text)
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_role text; v_unit uuid;
begin
 select p.role,p.unit_id into v_role,v_unit from public.profiles p where p.user_id=auth.uid() and p.active=true;
 if not found then raise exception 'Usuário inativo'; end if;
 if v_role <> 'performance' and p_unit is distinct from v_unit then raise exception 'Loja fora da sua permissão'; end if;
 return query
 select pf.user_id,concat_ws(' ',p.first_name,p.last_name)
 from public.performer_units pu
 join public.performers pf on pf.user_id=pu.performer_user_id and pf.active=true
 join public.profiles p on p.user_id=pf.user_id and p.active=true
 where pu.unit_id=p_unit
 order by p.first_name,p.last_name;
end; $$;
revoke all on function public.rds_cal_available_performers(uuid) from public,anon;
grant execute on function public.rds_cal_available_performers(uuid) to authenticated;

commit;
