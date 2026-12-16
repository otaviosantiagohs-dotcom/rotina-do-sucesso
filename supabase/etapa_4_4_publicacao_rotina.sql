-- Executar SOMENTE no projeto Rotina (vhlqutmtrsjjhjnfcgke). Não altera cartucho Comercial.
BEGIN;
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
COMMIT;
SELECT to_regprocedure('public.v13_resultados_escopo()') IS NOT NULL AS escopo, to_regprocedure('public.v13_resultados_concessao_salvar(date,text,text,integer,text,jsonb,jsonb,text)') IS NOT NULL AS concessoes;
