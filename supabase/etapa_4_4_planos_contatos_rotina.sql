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
