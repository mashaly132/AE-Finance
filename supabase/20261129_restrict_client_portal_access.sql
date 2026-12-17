-- Harden customer portal access controls.
-- Authenticated office users may only SELECT, INSERT and UPDATE code fingerprints.
-- Client visitors (anon) have no table access; all reads are scoped by the Edge Function.
REVOKE ALL ON TABLE public.client_portal_access FROM authenticated;
GRANT SELECT,INSERT,UPDATE ON TABLE public.client_portal_access TO authenticated;
REVOKE ALL ON TABLE public.client_portal_login_attempts FROM authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.client_portal_access TO service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.client_portal_login_attempts TO service_role;
REVOKE ALL ON SEQUENCE public.client_portal_login_attempts_id_seq FROM PUBLIC,anon,authenticated;
GRANT USAGE,SELECT ON SEQUENCE public.client_portal_login_attempts_id_seq TO service_role;
