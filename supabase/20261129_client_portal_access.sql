-- Customer read-only portal uses 128-bit random access codes, stored only as SHA256 fingerprints.
CREATE TABLE IF NOT EXISTS public.client_portal_access (
 client_id uuid PRIMARY KEY REFERENCES public.clients(id) ON DELETE CASCADE,
 code_hash text NOT NULL UNIQUE CHECK (code_hash ~ '^[a-f0-9]{64}$'),
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 modified_by_engineer_id uuid REFERENCES public.engineers(id)
);
ALTER TABLE public.client_portal_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.client_portal_access FROM PUBLIC, anon;
GRANT SELECT,INSERT,UPDATE ON TABLE public.client_portal_access TO authenticated;
DROP POLICY IF EXISTS "office manages portal codes" ON public.client_portal_access;
CREATE POLICY "office manages portal codes" ON public.client_portal_access
 FOR ALL TO authenticated
 USING(EXISTS(SELECT 1 FROM public.office_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active))
 WITH CHECK(EXISTS(SELECT 1 FROM public.office_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active));
CREATE TABLE IF NOT EXISTS public.client_portal_login_attempts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 origin_hash text NOT NULL CHECK(length(origin_hash)=64),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS client_portal_login_attempts_origin_recent_idx
 ON public.client_portal_login_attempts(origin_hash,created_at DESC);
ALTER TABLE public.client_portal_login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.client_portal_login_attempts FROM PUBLIC,anon,authenticated;
