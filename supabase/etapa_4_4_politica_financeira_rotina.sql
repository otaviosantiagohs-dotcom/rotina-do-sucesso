-- PROPOSTA NÃO APLICADA. Executar somente na Rotina após revisar os acessos.
-- Nenhuma escrita no Comercial. Leitura do servidor apenas, para apuração consistente
-- antes de restringir o resultado ao perfil. Não conceder a authenticated.
BEGIN;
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
COMMIT;
