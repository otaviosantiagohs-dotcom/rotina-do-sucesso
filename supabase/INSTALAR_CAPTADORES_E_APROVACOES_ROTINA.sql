-- Executar APENAS no SQL Editor do banco Rotina. Não executar no Comercial.
-- Instalação aditiva em uma transação; se qualquer etapa falhar, não confirma alterações.
-- Não executado contra o banco remoto nesta entrega.
BEGIN;
-- etapa_4_4_publicacao_rotina.sql
-- Executar SOMENTE no projeto Rotina (vhlqutmtrsjjhjnfcgke). Não altera cartucho Comercial.

DO $$ BEGIN
 IF to_regprocedure('public.v13_cartucho_v2_perfil()') IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id='f8be96d5-3a50-4ffa-9005-8eb016192de9'::uuid AND username='otaviosantiago' AND role='performance' AND active) THEN RAISE EXCEPTION 'Projeto Rotina não identificado'; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS portal_resultados_v13;
REVOKE ALL ON SCHEMA portal_resultados_v13 FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS portal_resultados_v13.vinculos (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id),
 rotina_unit_id uuid NOT NULL,
 unidade text NOT NULL CHECK (unidade ~ '^[0-9a-f-]{36}\|[0-9a-f-]{36}$'),
 agente text NOT NULL CHECK (length(btrim(agente)) BETWEEN 1 AND 200),
 ativo boolean NOT NULL DEFAULT true,
 aprovado_por uuid NOT NULL REFERENCES public.profiles(user_id),
 aprovado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS portal_resultados_v13.concessoes (
 competencia date NOT NULL CHECK (extract(day FROM competencia)=1),
 unidade text NOT NULL CHECK (unidade ~ '^[0-9a-f-]{36}\|[0-9a-f-]{36}$'),
 agente text NOT NULL CHECK (length(btrim(agente)) BETWEEN 1 AND 200),
 revisao integer NOT NULL CHECK (revisao>0),
 origem_hash text NOT NULL CHECK (origem_hash ~ '^[a-f0-9]{64}$'),
 original jsonb NOT NULL, alteracoes jsonb,
 justificativa text NOT NULL CHECK (length(btrim(justificativa)) BETWEEN 1 AND 4000),
 autor uuid NOT NULL REFERENCES public.profiles(user_id), criado_em timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (competencia,unidade,agente,revisao)
);
ALTER TABLE portal_resultados_v13.vinculos ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_resultados_v13.concessoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA portal_resultados_v13 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.v13_resultados_escopo() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',v.user_id,'unidade',v.unidade,'agente',v.agente)),'[]'::jsonb) FROM portal_resultados_v13.vinculos v JOIN public.profiles p ON p.user_id=v.user_id WHERE p.user_id=auth.uid() AND p.active AND p.role IN ('gerente','colaborador') AND p.unit_id=v.rotina_unit_id AND v.ativo;
$$;
CREATE OR REPLACE FUNCTION public.v13_resultados_concessoes(p_competencia date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF public.v13_cartucho_v2_perfil() IS NULL THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.unidade,a.agente,a.revisao DESC),'[]'::jsonb) FROM portal_resultados_v13.concessoes a WHERE a.competencia=p_competencia);
END $$;
CREATE OR REPLACE FUNCTION public.v13_resultados_concessao_salvar(p_competencia date,p_unidade text,p_agente text,p_revisao integer,p_origem_hash text,p_original jsonb,p_alteracoes jsonb,p_justificativa text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE atual integer; campo text; valor jsonb;
BEGIN
 IF public.v13_cartucho_v2_perfil() IS NULL THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 IF p_competencia IS NULL OR extract(day FROM p_competencia)<>1 OR p_unidade IS NULL OR p_unidade !~ '^[0-9a-f-]{36}\|[0-9a-f-]{36}$' OR p_agente IS NULL OR length(btrim(p_agente)) NOT BETWEEN 1 AND 200 OR p_revisao IS NULL OR p_revisao<0 OR p_origem_hash IS NULL OR p_origem_hash !~ '^[a-f0-9]{64}$' OR p_justificativa IS NULL OR length(btrim(p_justificativa)) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Identificação inválida'; END IF;
 IF jsonb_typeof(p_original) IS DISTINCT FROM 'object' OR NOT (p_original ?& ARRAY['metaProporcional','atingimento','premiacao']) OR p_original - ARRAY['metaProporcional','atingimento','premiacao'] <> '{}'::jsonb THEN RAISE EXCEPTION 'Original inválido'; END IF;
 IF p_alteracoes IS NOT NULL AND (jsonb_typeof(p_alteracoes) IS DISTINCT FROM 'object' OR p_alteracoes='{}'::jsonb OR p_alteracoes - ARRAY['metaProporcional','atingimento','premiacao'] <> '{}'::jsonb) THEN RAISE EXCEPTION 'Alterações inválidas'; END IF;
 FOR campo,valor IN SELECT key,value FROM jsonb_each(p_original) UNION ALL SELECT key,value FROM jsonb_each(coalesce(p_alteracoes,'{}'::jsonb)) LOOP
  IF jsonb_typeof(valor) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Centavos inteiros obrigatórios'; END IF;
  IF (valor::text)::numeric<>trunc((valor::text)::numeric) OR abs((valor::text)::numeric)>9007199254740991 OR (campo='metaProporcional' AND (valor::text)::numeric<0) THEN RAISE EXCEPTION 'Valor inválido'; END IF;
 END LOOP;
 PERFORM pg_advisory_xact_lock(hashtext('portal_resultados_v13:'||p_competencia::text||':'||p_unidade||':'||p_agente)::bigint);
 SELECT coalesce(max(revisao),0) INTO atual FROM portal_resultados_v13.concessoes WHERE competencia=p_competencia AND unidade=p_unidade AND agente=p_agente;
 IF atual<>p_revisao THEN RAISE EXCEPTION 'Concessão alterada; recarregue' USING ERRCODE='40001'; END IF;
 IF p_alteracoes IS NULL AND atual=0 THEN RAISE EXCEPTION 'Não há concessão a revogar'; END IF;
 INSERT INTO portal_resultados_v13.concessoes(competencia,unidade,agente,revisao,origem_hash,original,alteracoes,justificativa,autor) VALUES(p_competencia,p_unidade,p_agente,atual+1,p_origem_hash,p_original,p_alteracoes,btrim(p_justificativa),auth.uid());
 RETURN atual+1;
END $$;
REVOKE ALL ON FUNCTION public.v13_resultados_escopo(),public.v13_resultados_concessoes(date),public.v13_resultados_concessao_salvar(date,text,text,integer,text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v13_resultados_escopo(),public.v13_resultados_concessoes(date),public.v13_resultados_concessao_salvar(date,text,text,integer,text,jsonb,jsonb,text) TO authenticated;
CREATE UNIQUE INDEX IF NOT EXISTS resultados_v13_vinculo_ativo ON portal_resultados_v13.vinculos(unidade,agente) WHERE ativo;
CREATE OR REPLACE FUNCTION public.v13_resultados_vinculos_listar() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF public.v13_cartucho_v2_perfil() IS DISTINCT FROM 'Administrador' THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',p.user_id,'username',p.username,'role',p.role,'unit_id',p.unit_id,'rotina_unit',u.name,'unidade',v.unidade,'agente',v.agente,'ativo',coalesce(v.ativo AND p.unit_id=v.rotina_unit_id,false))), '[]'::jsonb) FROM public.profiles p LEFT JOIN public.units u ON u.id=p.unit_id LEFT JOIN portal_resultados_v13.vinculos v ON v.user_id=p.user_id WHERE p.active AND p.role IN ('gerente','colaborador') AND p.unit_id IS NOT NULL);
END $$;
CREATE OR REPLACE FUNCTION public.v13_resultados_vinculo_salvar(p_user_id uuid,p_unidade text,p_agente text,p_ativo boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid;
BEGIN
 IF public.v13_cartucho_v2_perfil() IS DISTINCT FROM 'Administrador' THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 IF p_ativo IS NULL OR p_user_id IS NULL THEN RAISE EXCEPTION 'Vínculo inválido'; END IF;
 IF NOT p_ativo THEN UPDATE portal_resultados_v13.vinculos SET ativo=false,aprovado_por=auth.uid(),aprovado_em=now() WHERE user_id=p_user_id; RETURN true; END IF;
 SELECT unit_id INTO uid FROM public.profiles WHERE user_id=p_user_id AND active AND role IN ('gerente','colaborador');
 IF uid IS NULL OR p_unidade IS NULL OR p_unidade !~ '^[0-9a-f-]{36}\|[0-9a-f-]{36}$' OR p_agente IS NULL OR length(btrim(p_agente)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Vínculo inválido'; END IF;
 INSERT INTO portal_resultados_v13.vinculos(user_id,rotina_unit_id,unidade,agente,ativo,aprovado_por) VALUES(p_user_id,uid,p_unidade,upper(btrim(p_agente)),true,auth.uid()) ON CONFLICT(user_id) DO UPDATE SET rotina_unit_id=excluded.rotina_unit_id,unidade=excluded.unidade,agente=excluded.agente,ativo=true,aprovado_por=auth.uid(),aprovado_em=now();
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.v13_resultados_vinculos_listar(),public.v13_resultados_vinculo_salvar(uuid,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v13_resultados_vinculos_listar(),public.v13_resultados_vinculo_salvar(uuid,text,text,boolean) TO authenticated;

SELECT to_regprocedure('public.v13_resultados_escopo()') IS NOT NULL AS escopo, to_regprocedure('public.v13_resultados_concessao_salvar(date,text,text,integer,text,jsonb,jsonb,text)') IS NOT NULL AS concessoes;

-- etapa_4_4_politica_financeira_rotina.sql
-- PROPOSTA NÃO APLICADA. Executar somente na Rotina após revisar os acessos.
-- Nenhuma escrita no Comercial. Leitura do servidor apenas, para apuração consistente
-- antes de restringir o resultado ao perfil. Não conceder a authenticated.

DO $$ BEGIN
 IF to_regclass('portal_resultados_v13.vinculos') IS NULL OR to_regprocedure('public.v13_cartucho_v2_perfil()') IS NULL THEN RAISE EXCEPTION 'Estrutura Rotina não identificada'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS portal_resultados_v13.captadores (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sale_unit text NOT NULL CHECK (sale_unit ~ '^[0-9a-f-]{36}\|[0-9a-f-]{36}$'),
 captor_unit text NOT NULL CHECK (captor_unit ~ '^[0-9a-f-]{36}\|[0-9a-f-]{36}$'),
 agent text NOT NULL CHECK (length(btrim(agent)) BETWEEN 1 AND 200),
 starts_on date NOT NULL, ends_on date CHECK (ends_on>=starts_on),
 active boolean NOT NULL DEFAULT true, reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 4000),
 author uuid NOT NULL REFERENCES public.profiles(user_id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS portal_resultados_v13.rateios (
 ticket_id uuid NOT NULL, competencia date NOT NULL CHECK (extract(day FROM competencia)=1),
 revision integer NOT NULL CHECK (revision>0), mode text NOT NULL CHECK (mode IN ('Captação','Regra dos 30 Dias','Rateio Personalizado')),
 parts jsonb NOT NULL CHECK(jsonb_typeof(parts)='array' AND jsonb_array_length(parts)=2),
 active boolean NOT NULL DEFAULT true, reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 4000),
 author uuid NOT NULL REFERENCES public.profiles(user_id), created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(ticket_id,revision)
);
ALTER TABLE portal_resultados_v13.captadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_resultados_v13.rateios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_resultados_v13.captadores,portal_resultados_v13.rateios FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.v13_resultados_politica_servidor(p_competencia date) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('captors',(SELECT coalesce(jsonb_agg(jsonb_build_object('sale_unit',c.sale_unit,'captor_unit',c.captor_unit,'agent',c.agent,'starts_on',c.starts_on,'ends_on',c.ends_on) ORDER BY c.id),'[]'::jsonb) FROM portal_resultados_v13.captadores c WHERE c.active AND c.starts_on < p_competencia+interval '1 month' AND (c.ends_on IS NULL OR c.ends_on>=p_competencia)),
 'splits',(SELECT coalesce(jsonb_agg(jsonb_build_object('ticket_id',s.ticket_id,'mode',s.mode,'parts',s.parts) ORDER BY s.ticket_id),'[]'::jsonb) FROM (SELECT DISTINCT ON(ticket_id) ticket_id,mode,parts,active FROM portal_resultados_v13.rateios WHERE competencia=p_competencia ORDER BY ticket_id,revision DESC) s WHERE s.active));
$$;
REVOKE ALL ON FUNCTION public.v13_resultados_politica_servidor(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v13_resultados_politica_servidor(date) TO service_role;

-- etapa_4_5_captadores_aprovacoes.sql
-- V13: persistir aprovação de vendas e captadores na ROTINA, nunca no Comercial.

DO $$
DECLARE typ oid; typ_sql text; c record; expr text; rank_att smallint;
BEGIN
 IF to_regclass('portal_resultados_v13.vinculos') IS NULL OR to_regclass('portal_resultados_v13.captadores') IS NULL OR to_regclass('portal_resultados_v13.rateios') IS NULL OR to_regprocedure('public.v13_cartucho_v2_perfil()') IS NULL THEN RAISE EXCEPTION 'Execute as migrações anteriores da Rotina primeiro'; END IF;
 SELECT atttypid,attnum,format_type(atttypid,atttypmod) INTO typ,rank_att,typ_sql FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attname='career_rank' AND NOT attisdropped;
 IF typ IS NULL THEN RAISE EXCEPTION 'Coluna career_rank não encontrada'; END IF;
 IF EXISTS(SELECT 1 FROM pg_type WHERE oid=typ AND typtype='e') THEN EXECUTE format('ALTER TYPE %s ADD VALUE IF NOT EXISTS %L',typ_sql,'captador');
 ELSIF typ NOT IN ('text'::regtype,'varchar'::regtype,'bpchar'::regtype) THEN RAISE EXCEPTION 'Tipo de carreira não previsto: %',typ_sql; END IF;
 -- Preserve the original constraints, interpreting only the new rank as Tenente
 -- for their existing rules. Do not widen access or remove unrelated checks.
 FOR c IN SELECT conname,pg_get_expr(conbin,conrelid) AS expression FROM pg_constraint WHERE conrelid='public.profiles'::regclass AND contype='c' AND rank_att=ANY(conkey) AND conname<>'v13_captador_colaborador_check' LOOP
   IF position('captador' in c.expression)=0 THEN
     expr:=regexp_replace(c.expression,'\mcareer_rank\M',format('(CASE WHEN career_rank::text = %L THEN %L::%s ELSE career_rank END)','captador','tenente',typ_sql),'g');
     IF expr=c.expression THEN RAISE EXCEPTION 'Não foi possível adaptar a restrição %',c.conname; END IF;
     EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I',c.conname);
     EXECUTE format('ALTER TABLE public.profiles ADD CONSTRAINT %I CHECK (%s)',c.conname,expr);
   END IF;
 END LOOP;
END $$;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS v13_captador_colaborador_check;
ALTER TABLE public.profiles ADD CONSTRAINT v13_captador_colaborador_check CHECK (career_rank::text<>'captador' OR role::text='colaborador');
ALTER TABLE portal_resultados_v13.rateios DROP CONSTRAINT IF EXISTS rateios_mode_check;
ALTER TABLE portal_resultados_v13.rateios DROP CONSTRAINT IF EXISTS rateios_parts_check;
ALTER TABLE portal_resultados_v13.rateios DROP CONSTRAINT IF EXISTS v13_rateio_modo_partes_check;
ALTER TABLE portal_resultados_v13.rateios ADD CONSTRAINT v13_rateio_modo_partes_check CHECK (
 jsonb_typeof(parts)='array' AND ((mode IN ('Venda Própria','Intercâmbio') AND jsonb_array_length(parts)=1) OR (mode IN ('Captação','Regra dos 30 Dias','Rateio Personalizado') AND jsonb_array_length(parts)=2)));
-- Audit the effective dates of captor assignments based on approved identity links.
CREATE TABLE IF NOT EXISTS portal_resultados_v13.captador_perfil_eventos (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id uuid NOT NULL, unidade text NOT NULL, agente text NOT NULL,
 effective_on date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Belem')::date),
 active boolean NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE portal_resultados_v13.captador_perfil_eventos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_resultados_v13.captador_perfil_eventos FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION portal_resultados_v13.sync_captador_perfil(p_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_unit text; v_agent text; item record; today date:=(now() AT TIME ZONE 'America/Belem')::date;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('v13:captor-profile:'||p_user::text,0));
 SELECT v.unidade,v.agente INTO v_unit,v_agent FROM portal_resultados_v13.vinculos v JOIN public.profiles p ON p.user_id=v.user_id WHERE v.user_id=p_user AND v.ativo AND p.active AND p.unit_id=v.rotina_unit_id AND p.role='colaborador' AND p.career_rank::text='captador';
 FOR item IN SELECT DISTINCT ON (unidade,agente) unidade,agente,active FROM portal_resultados_v13.captador_perfil_eventos WHERE user_id=p_user ORDER BY unidade,agente,effective_on DESC,id DESC LOOP
  IF item.active AND (item.unidade IS DISTINCT FROM v_unit OR item.agente IS DISTINCT FROM v_agent) THEN INSERT INTO portal_resultados_v13.captador_perfil_eventos(user_id,unidade,agente,effective_on,active) VALUES(p_user,item.unidade,item.agente,today,false); END IF;
 END LOOP;
 IF v_unit IS NOT NULL AND v_agent IS NOT NULL AND NOT coalesce((SELECT active FROM portal_resultados_v13.captador_perfil_eventos WHERE user_id=p_user AND unidade=v_unit AND agente=v_agent ORDER BY effective_on DESC,id DESC LIMIT 1),false) THEN
  INSERT INTO portal_resultados_v13.captador_perfil_eventos(user_id,unidade,agente,effective_on,active) VALUES(p_user,v_unit,v_agent,today,true);
 END IF;
END $$;
REVOKE ALL ON FUNCTION portal_resultados_v13.sync_captador_perfil(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION portal_resultados_v13.captador_perfil_trigger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='DELETE' THEN PERFORM portal_resultados_v13.sync_captador_perfil(OLD.user_id); RETURN OLD; END IF;
 PERFORM portal_resultados_v13.sync_captador_perfil(NEW.user_id); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION portal_resultados_v13.captador_perfil_trigger() FROM PUBLIC,anon,authenticated;
-- Prevent a user from granting themselves captor classification via a direct profile edit.
CREATE OR REPLACE FUNCTION portal_resultados_v13.guard_captador_perfil() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.role() IN ('authenticated','anon') AND (NEW.career_rank::text='captador' OR (TG_OP='UPDATE' AND OLD.career_rank::text='captador')) THEN
  IF (TG_OP='INSERT' OR NEW.career_rank IS DISTINCT FROM OLD.career_rank) AND public.v13_cartucho_v2_perfil() IS DISTINCT FROM 'Administrador' THEN RAISE EXCEPTION 'Somente o Administrador pode alterar o perfil Captador' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION portal_resultados_v13.guard_captador_perfil() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS v13_guard_captador ON public.profiles;
CREATE TRIGGER v13_guard_captador BEFORE INSERT OR UPDATE OF career_rank ON public.profiles FOR EACH ROW EXECUTE FUNCTION portal_resultados_v13.guard_captador_perfil();
DROP TRIGGER IF EXISTS v13_sync_captador_profiles ON public.profiles;
CREATE TRIGGER v13_sync_captador_profiles AFTER INSERT OR UPDATE OF career_rank,active,role,unit_id OR DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION portal_resultados_v13.captador_perfil_trigger();
DROP TRIGGER IF EXISTS v13_sync_captador_vinculos ON portal_resultados_v13.vinculos;
CREATE TRIGGER v13_sync_captador_vinculos AFTER INSERT OR UPDATE OR DELETE ON portal_resultados_v13.vinculos FOR EACH ROW EXECUTE FUNCTION portal_resultados_v13.captador_perfil_trigger();
-- Include active and inactive records; a later explicit revision overrides an older interval.
CREATE OR REPLACE FUNCTION public.v13_resultados_politica_servidor(p_competencia date) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 WITH days AS (SELECT DISTINCT ON(user_id,unidade,agente,effective_on) user_id,unidade,agente,effective_on,active,id FROM portal_resultados_v13.captador_perfil_eventos ORDER BY user_id,unidade,agente,effective_on,id DESC),
 intervals AS (SELECT *,lead(effective_on) OVER(PARTITION BY user_id,unidade,agente ORDER BY effective_on)-1 AS ends_on FROM days),
 manual AS (SELECT jsonb_build_object('sale_unit',c.sale_unit,'captor_unit',c.captor_unit,'agent',c.agent,'starts_on',c.starts_on,'ends_on',c.ends_on,'active',c.active,'source','manual','revision',c.id) AS item FROM portal_resultados_v13.captadores c WHERE c.starts_on<p_competencia+interval '1 month' AND (c.ends_on IS NULL OR c.ends_on>=p_competencia)),
 profile AS (SELECT jsonb_build_object('sale_unit',i.unidade,'captor_unit',i.unidade,'agent',i.agente,'starts_on',i.effective_on,'ends_on',i.ends_on,'active',i.active,'source','profile','revision',i.id) AS item FROM intervals i WHERE i.effective_on<p_competencia+interval '1 month' AND (i.ends_on IS NULL OR i.ends_on>=p_competencia)),
 decisions AS (SELECT DISTINCT ON(ticket_id) ticket_id,mode,parts,active,revision,reason,author,created_at FROM portal_resultados_v13.rateios WHERE competencia=p_competencia ORDER BY ticket_id,revision DESC)
 SELECT jsonb_build_object('version',2,'captors',(SELECT coalesce(jsonb_agg(item ORDER BY item->>'source',(item->>'revision')::bigint),'[]'::jsonb) FROM (SELECT item FROM manual UNION ALL SELECT item FROM profile) c),'splits',(SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY ticket_id),'[]'::jsonb) FROM decisions d));
$$;
REVOKE ALL ON FUNCTION public.v13_resultados_politica_servidor(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v13_resultados_politica_servidor(date) TO service_role;
CREATE OR REPLACE FUNCTION public.v13_resultados_captador_servidor(p_sale_unit text,p_captor_unit text,p_agent text,p_starts_on date,p_ends_on date,p_active boolean,p_reason text,p_actor uuid) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE revision bigint;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=p_actor AND active AND role='performance') THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 IF p_sale_unit IS NULL OR p_sale_unit !~ '^[0-9a-f-]{36}\|[0-9a-f-]{36}$' OR p_captor_unit IS NULL OR p_captor_unit !~ '^[0-9a-f-]{36}\|[0-9a-f-]{36}$' OR p_agent IS NULL OR length(btrim(p_agent)) NOT BETWEEN 1 AND 200 OR p_starts_on IS NULL OR p_active IS NULL OR (p_ends_on IS NOT NULL AND p_ends_on<p_starts_on) OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Captador inválido'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('v13:captor:'||p_sale_unit||':'||upper(btrim(p_agent)),0));
 INSERT INTO portal_resultados_v13.captadores(sale_unit,captor_unit,agent,starts_on,ends_on,active,reason,author) VALUES(p_sale_unit,p_captor_unit,upper(btrim(p_agent)),p_starts_on,p_ends_on,p_active,btrim(p_reason),p_actor) RETURNING id INTO revision;
 RETURN revision;
END $$;
REVOKE ALL ON FUNCTION public.v13_resultados_captador_servidor(text,text,text,date,date,boolean,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v13_resultados_captador_servidor(text,text,text,date,date,boolean,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.v13_resultados_decisao_servidor(p_ticket uuid,p_competencia date,p_revision integer,p_mode text,p_parts jsonb,p_active boolean,p_reason text,p_actor uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE revision integer; item jsonb; total integer:=0; bp integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=p_actor AND active AND role='performance') THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 IF p_ticket IS NULL OR p_competencia IS NULL OR extract(day FROM p_competencia)<>1 OR p_revision IS NULL OR p_revision<0 OR p_mode IS NULL OR p_mode NOT IN ('Venda Própria','Captação','Regra dos 30 Dias','Rateio Personalizado','Intercâmbio') OR jsonb_typeof(p_parts) IS DISTINCT FROM 'array' OR p_active IS NULL OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Decisão inválida'; END IF;
 IF jsonb_array_length(p_parts)<>(CASE WHEN p_mode IN ('Venda Própria','Intercâmbio') THEN 1 ELSE 2 END) THEN RAISE EXCEPTION 'Participantes inválidos'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_parts) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR coalesce(item->>'unit','') !~ '^[0-9a-f-]{36}\|[0-9a-f-]{36}$' OR length(btrim(coalesce(item->>'agent',''))) NOT BETWEEN 1 AND 200 OR coalesce(item->>'bps','') !~ '^[0-9]{1,5}$' THEN RAISE EXCEPTION 'Parcela inválida'; END IF;
  bp:=(item->>'bps')::integer; IF bp>10000 THEN RAISE EXCEPTION 'Percentual inválido'; END IF; total:=total+bp;
 END LOOP;
 IF total<=0 OR total>10000 OR (p_mode IN ('Venda Própria','Intercâmbio') AND total<>10000) OR (p_mode='Intercâmbio' AND coalesce(p_parts->0->>'homeGoalBps','') NOT IN ('0','5000','10000')) OR (p_mode='Captação' AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_parts) p WHERE (p->>'bps')::integer<>1500)) OR (p_mode='Regra dos 30 Dias' AND (SELECT array_agg((p->>'bps')::integer ORDER BY (p->>'bps')::integer) FROM jsonb_array_elements(p_parts) p)<>ARRAY[500,2500]) THEN RAISE EXCEPTION 'Percentual inválido'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('v13:decision:'||p_ticket::text,0));
 SELECT coalesce(max(r.revision),0) INTO revision FROM portal_resultados_v13.rateios r WHERE r.ticket_id=p_ticket;
 IF revision<>p_revision THEN RAISE EXCEPTION 'Decisão mudou, recarregue' USING ERRCODE='40001'; END IF;
 INSERT INTO portal_resultados_v13.rateios(ticket_id,competencia,revision,mode,parts,active,reason,author) VALUES(p_ticket,p_competencia,revision+1,p_mode,p_parts,p_active,btrim(p_reason),p_actor);
 RETURN revision+1;
END $$;
REVOKE ALL ON FUNCTION public.v13_resultados_decisao_servidor(uuid,date,integer,text,jsonb,boolean,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v13_resultados_decisao_servidor(uuid,date,integer,text,jsonb,boolean,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.v13_resultados_vinculos_listar() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF public.v13_cartucho_v2_perfil() IS DISTINCT FROM 'Administrador' THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',p.user_id,'username',p.username,'role',p.role,'career_rank',p.career_rank,'unit_id',p.unit_id,'rotina_unit',u.name,'unidade',v.unidade,'agente',v.agente,'ativo',coalesce(v.ativo AND p.unit_id=v.rotina_unit_id,false))), '[]'::jsonb) FROM public.profiles p LEFT JOIN public.units u ON u.id=p.unit_id LEFT JOIN portal_resultados_v13.vinculos v ON v.user_id=p.user_id WHERE p.active AND p.role IN ('gerente','colaborador') AND p.unit_id IS NOT NULL);
END $$;
-- Refresh captor assignments already recorded on valid profiles, if any.
DO $$ DECLARE p record; BEGIN FOR p IN SELECT user_id FROM public.profiles WHERE career_rank::text='captador' LOOP PERFORM portal_resultados_v13.sync_captador_perfil(p.user_id); END LOOP; END $$;
COMMIT;
NOTIFY pgrst,'reload schema';
