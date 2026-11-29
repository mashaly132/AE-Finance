-- Upgrade client codes from hash-only to encrypted, retrievable office display.
-- Existing code hashes and enabled status stay unchanged. Legacy entries have NULL encrypted_code
-- until the engineer supplies the old code or rotates it from the office interface.
ALTER TABLE public.client_portal_access
 ADD COLUMN IF NOT EXISTS encrypted_code text;
ALTER TABLE public.client_portal_access
 DROP CONSTRAINT IF EXISTS client_portal_access_encrypted_code_length;
ALTER TABLE public.client_portal_access
 ADD CONSTRAINT client_portal_access_encrypted_code_length
 CHECK (encrypted_code IS NULL OR length(encrypted_code) BETWEEN 50 AND 256);
COMMENT ON COLUMN public.client_portal_access.encrypted_code IS
 'AES-256-GCM sealed customer code; access only through authenticated client-portal-admin Edge Function. Legacy hash-only records are NULL.';
REVOKE ALL ON TABLE public.client_portal_access FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.client_portal_access TO service_role;
