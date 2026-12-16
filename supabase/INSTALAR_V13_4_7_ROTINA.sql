-- V13.4.6: instalar exclusivamente no projeto Rotina, nunca no Comercial.
-- Executa as estruturas existentes de vinculos/captadores/aprovacoes e as de calendario/contatos.
-- Verificacao de identidade do banco antes das alteracoes. Blocos transacionais; schema cache atualizado.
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

-- Executar exclusivamente no Banco Rotina. Instalação aditiva de calendário seguida da integração de contatos.
-- ROTINA DE SUCESSO — CALENDÁRIO OPERACIONAL V1.7
-- PROPOSTA DE MIGRAÇÃO. REVISAR EM HOMOLOGAÇÃO ANTES DE PRODUÇÃO.
-- Dependências já existentes (V10.4): public.profiles(user_id UUID,role,active,unit_id),
-- public.units(id UUID), public.performers(user_id UUID,active),
-- public.performer_units(performer_user_id UUID,unit_id UUID).
-- Não altera dados ou objetos antigos. Não concede escrita direta de tabelas ao navegador.

begin;
DO $$ BEGIN IF to_regclass('public.profiles') IS NULL OR to_regclass('public.units') IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE username='otaviosantiago' AND role='performance' AND active) THEN RAISE EXCEPTION 'Banco Rotina não identificado. Nenhuma alteração executada.'; END IF; END $$;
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

-- Proposta de migração aditiva da Rotina. Testar em banco isolado antes de aplicar.
-- Não contém vendas, credenciais ou dados de clientes. A fonte de contatos é Comercial.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE username='otaviosantiago' AND role='performance' AND active)
 OR to_regprocedure('public.v13_cartucho_v2_perfil()') IS NULL
 OR to_regprocedure('public.rds_cal_program_action(uuid,uuid,text,date,uuid)') IS NULL
 OR to_regprocedure('public.rds_cal_complete_action(uuid,text)') IS NULL
 OR to_regclass('public.rds_cal_actions') IS NULL THEN RAISE EXCEPTION 'Dependências da Rotina/Calendário não verificadas. Nenhuma alteração executada.'; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS portal_contact_v13;
REVOKE ALL ON SCHEMA portal_contact_v13 FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS portal_contact_v13.plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL,
 creator uuid NOT NULL REFERENCES public.profiles(user_id),
 action_id uuid NOT NULL UNIQUE REFERENCES public.rds_cal_actions(id),
 assignee uuid NOT NULL REFERENCES public.profiles(user_id),
 unit_id uuid NOT NULL REFERENCES public.units(id),
 title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 180),
 due_on date NOT NULL,
 filters jsonb NOT NULL CHECK (jsonb_typeof(filters)='object'),
 contacts jsonb NOT NULL CHECK (jsonb_typeof(contacts)='array'),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(creator,request_id)
);
ALTER TABLE portal_contact_v13.plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_contact_v13.plans FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.v13_contact_plan_create(p_request uuid,p_title text,p_due date,p_unit uuid,p_assignee uuid,p_filters jsonb,p_contacts jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; pid uuid; item jsonb;
BEGIN
 IF public.v13_cartucho_v2_perfil() IS NULL THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 1 AND 180 OR p_due IS NULL OR p_unit IS NULL OR p_assignee IS NULL OR jsonb_typeof(p_filters) IS DISTINCT FROM 'object' OR jsonb_typeof(p_contacts) IS DISTINCT FROM 'array' OR jsonb_array_length(p_contacts)=0 THEN RAISE EXCEPTION 'Plano inválido'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id=p_assignee AND unit_id=p_unit AND active AND role='colaborador') THEN RAISE EXCEPTION 'Responsável inválido'; END IF;
 -- Idempotência: repetir uma confirmação não cria compromissos duplicados.
 PERFORM pg_advisory_xact_lock(hashtext(auth.uid()::text||':'||p_request::text)::bigint);
 SELECT id INTO pid FROM portal_contact_v13.plans WHERE creator=auth.uid() AND request_id=p_request;
 IF FOUND THEN RETURN pid; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_contacts) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR NOT(item ?& ARRAY['clientId','saleId','name','birth','phone','email','route','date','agent','unit','unitLabel']) OR item-ARRAY['clientId','saleId','name','birth','phone','email','route','date','agent','unit','unitLabel'] <> '{}'::jsonb OR coalesce(item->>'clientId','')='' OR coalesce(item->>'name','')='' THEN RAISE EXCEPTION 'Contato inválido'; END IF;
 END LOOP;
 IF (SELECT count(DISTINCT x->>'clientId') FROM jsonb_array_elements(p_contacts) x)<>jsonb_array_length(p_contacts) THEN RAISE EXCEPTION 'Clientes duplicados'; END IF;
 -- Registro e snapshot na MESMA transação. Não persistir lista sem ação de calendário.
 aid:=public.rds_cal_program_action(p_unit,p_assignee,'Plano de ação: '||btrim(p_title)||' ('||jsonb_array_length(p_contacts)||' contatos)',p_due,NULL);
 INSERT INTO portal_contact_v13.plans(request_id,creator,action_id,assignee,unit_id,title,due_on,filters,contacts) VALUES(p_request,auth.uid(),aid,p_assignee,p_unit,btrim(p_title),p_due,p_filters,p_contacts) RETURNING id INTO pid;
 RETURN pid;
END $$;
CREATE OR REPLACE FUNCTION public.v13_contact_plans_list() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'actionDate',p.due_on,'unit',p.filters->>'unit','sourceAgentNames',p.filters->'sourceAgents','agentId',p.assignee,'agentName',concat_ws(' ',u.first_name,u.last_name),'responsibleUnitId',p.unit_id,'unitLabel',z.name,'status',a.state,'count',jsonb_array_length(p.contacts),'performerId',p.creator) ORDER BY p.due_on,p.id),'[]'::jsonb)
 FROM portal_contact_v13.plans p JOIN public.rds_cal_actions a ON a.id=p.action_id JOIN public.profiles u ON u.user_id=p.assignee JOIN public.units z ON z.id=p.unit_id
 WHERE EXISTS (SELECT 1 FROM public.profiles me WHERE me.user_id=auth.uid() AND me.active AND (p.assignee=me.user_id AND p.unit_id=me.unit_id OR (p.creator=me.user_id AND public.v13_cartucho_v2_perfil() IS NOT NULL) OR public.v13_cartucho_v2_perfil()='Administrador'));
$$;
CREATE OR REPLACE FUNCTION public.v13_contact_plan_detail(p_id uuid,p_offset integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE summary jsonb; data jsonb;
BEGIN
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'Página inválida'; END IF;
 SELECT x INTO summary FROM jsonb_array_elements(public.v13_contact_plans_list()) x WHERE x->>'id'=p_id::text;
 IF summary IS NULL THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(x ORDER BY n),'[]'::jsonb) INTO data FROM portal_contact_v13.plans p CROSS JOIN LATERAL jsonb_array_elements(p.contacts) WITH ORDINALITY t(x,n) WHERE p.id=p_id AND n>p_offset AND n<=p_offset+500;
 RETURN jsonb_build_object('plan',summary,'rows',data,'next',CASE WHEN p_offset+jsonb_array_length(data)<(summary->>'count')::integer THEN p_offset+jsonb_array_length(data) ELSE NULL END);
END $$;
CREATE OR REPLACE FUNCTION public.v13_contact_plan_done(p_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid;
BEGIN
 SELECT p.action_id INTO aid FROM portal_contact_v13.plans p JOIN public.profiles me ON me.user_id=auth.uid() AND me.active WHERE p.id=p_id AND (p.assignee=me.user_id AND p.unit_id=me.unit_id OR p.creator=me.user_id AND public.v13_cartucho_v2_perfil() IS NOT NULL OR public.v13_cartucho_v2_perfil()='Administrador');
 IF aid IS NULL THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 PERFORM public.rds_cal_complete_action(aid,'Plano de contatos realizado'); RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.v13_contact_plan_create(uuid,text,date,uuid,uuid,jsonb,jsonb),public.v13_contact_plans_list(),public.v13_contact_plan_detail(uuid,integer),public.v13_contact_plan_done(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.v13_contact_plan_create(uuid,text,date,uuid,uuid,jsonb,jsonb),public.v13_contact_plans_list(),public.v13_contact_plan_detail(uuid,integer),public.v13_contact_plan_done(uuid) TO authenticated;
COMMIT;

NOTIFY pgrst, 'reload schema';

BEGIN;
CREATE OR REPLACE FUNCTION public.rds_cal_update_event(p_event_id uuid,p_title text,p_date date,p_time time,p_shared_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e public.rds_cal_events%rowtype;
BEGIN
 SELECT * INTO e FROM public.rds_cal_events WHERE id=p_event_id FOR UPDATE;
 IF NOT FOUND OR e.status NOT IN ('pending','scheduled') OR NOT private.rds_cal_active() OR NOT (private.rds_cal_admin() OR (private.rds_cal_performer_unit(e.unit_id) AND e.performer_user_id=auth.uid())) THEN RAISE EXCEPTION 'Compromisso não disponível para edição' USING ERRCODE='42501'; END IF;
 IF p_date IS NULL OR p_time IS NULL OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 1 AND 180 THEN RAISE EXCEPTION 'Dados do compromisso inválidos'; END IF;
 IF e.kind='meeting' THEN
  PERFORM pg_advisory_xact_lock(hashtext(e.performer_user_id::text||p_date::text));
  IF NOT private.rds_cal_valid_slot(e.performer_user_id,p_date,p_time,e.duration_minutes,e.id) THEN RAISE EXCEPTION 'Horário ocupado, bloqueado ou fora da jornada'; END IF;
 END IF;
 UPDATE public.rds_cal_events SET title=btrim(p_title),on_date=p_date,starts_at=p_time,shared_notes=coalesce(p_shared_note,''),updated_at=now() WHERE id=e.id;
END $$;
CREATE OR REPLACE FUNCTION public.rds_cal_cancel_event(p_event_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e public.rds_cal_events%rowtype;
BEGIN
 SELECT * INTO e FROM public.rds_cal_events WHERE id=p_event_id FOR UPDATE;
 IF NOT FOUND OR e.status NOT IN ('pending','scheduled') OR NOT private.rds_cal_active() OR NOT (private.rds_cal_admin() OR (private.rds_cal_performer_unit(e.unit_id) AND e.performer_user_id=auth.uid())) THEN RAISE EXCEPTION 'Compromisso não disponível para cancelamento' USING ERRCODE='42501'; END IF;
 UPDATE public.rds_cal_events SET status='canceled',updated_at=now() WHERE id=e.id;
END $$;
REVOKE ALL ON FUNCTION public.rds_cal_update_event(uuid,text,date,time,text),public.rds_cal_cancel_event(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rds_cal_update_event(uuid,text,date,time,text),public.rds_cal_cancel_event(uuid) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
