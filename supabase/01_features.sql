-- Run after 00_initialize.sql on a new independent project.
begin;

-- 20261122214851_client_supervision_percentage_and_automatic_deductions.sql
-- AE-Finance supervision fees. Applied to Supabase as migration 20261122214851.
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS supervision_percent numeric(5,2) NOT NULL DEFAULT 0;
ALTER TABLE public.clients DROP CONSTRAINT IF EXISTS clients_supervision_percent_check;
ALTER TABLE public.clients ADD CONSTRAINT clients_supervision_percent_check CHECK (supervision_percent BETWEEN 0 AND 100);
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS supervision_source_deposit_id uuid;
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_supervision_source_deposit_id_fkey;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_supervision_source_deposit_id_fkey FOREIGN KEY(supervision_source_deposit_id) REFERENCES public.transactions(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS transactions_supervision_source_deposit_unique ON public.transactions(supervision_source_deposit_id) WHERE supervision_source_deposit_id IS NOT NULL;
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_supervision_source_type_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_supervision_source_type_check CHECK (supervision_source_deposit_id IS NULL OR transaction_type='supervision');
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_transaction_type_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_transaction_type_check CHECK (transaction_type IN ('expense','deposit','supervision'));
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transaction_fields_valid;
ALTER TABLE public.transactions ADD CONSTRAINT transaction_fields_valid CHECK (
  (transaction_type='expense' AND expense_category_id IS NOT NULL AND expense_kind IS NOT NULL AND payment_method IS NULL AND received_by_engineer_id IS NULL)
  OR (transaction_type='deposit' AND expense_category_id IS NULL AND expense_kind IS NULL AND payment_method IS NOT NULL AND received_by_engineer_id IS NOT NULL AND supervision_source_deposit_id IS NULL)
  OR (transaction_type='supervision' AND expense_category_id IS NULL AND expense_kind IS NULL AND payment_method IS NULL AND received_by_engineer_id IS NULL)
);
CREATE SCHEMA IF NOT EXISTS ae_internal;
REVOKE ALL ON SCHEMA ae_internal FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION ae_internal.reconcile_supervision(p_source_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  dep public.transactions%ROWTYPE;
  rate numeric;
  charge numeric(14,2);
  caption text;
BEGIN
  SELECT * INTO dep FROM public.transactions WHERE id=p_source_id;
  IF dep.id IS NULL THEN RETURN; END IF;
  IF dep.transaction_type <> 'deposit' OR dep.deleted_at IS NOT NULL THEN
    UPDATE public.transactions
      SET deleted_at = now()
      WHERE supervision_source_deposit_id = p_source_id AND deleted_at IS NULL;
    RETURN;
  END IF;
  SELECT c.supervision_percent INTO rate FROM public.clients c WHERE c.id=dep.client_id;
  charge := round(dep.amount * coalesce(rate,0) / 100, 2);
  IF charge <= 0 THEN
    UPDATE public.transactions
      SET deleted_at = now()
      WHERE supervision_source_deposit_id = p_source_id AND deleted_at IS NULL;
    RETURN;
  END IF;
  caption := 'نسبة إشراف تلقائية (' || rate::text || '%)';
  INSERT INTO public.transactions(
    id, client_id, transaction_type, amount, transaction_date,
    description, notes, expense_category_id, expense_kind, payment_method,
    received_by_engineer_id, recorded_by_engineer_id, modified_by_engineer_id,
    supervision_source_deposit_id, idempotency_key, deleted_at
  )
  VALUES (
    gen_random_uuid(), dep.client_id, 'supervision', charge, dep.transaction_date,
    caption, 'تم حسابها تلقائيًا بناءً على إيداع العميل',
    NULL,NULL,NULL,NULL,
    dep.recorded_by_engineer_id, dep.modified_by_engineer_id,
    dep.id, 'supervision:' || dep.id::text, NULL
  )
  ON CONFLICT (idempotency_key) DO UPDATE
  SET client_id=excluded.client_id,
      amount=excluded.amount,
      transaction_date=excluded.transaction_date,
      description=excluded.description,
      deleted_at=NULL,
      modified_by_engineer_id=excluded.modified_by_engineer_id
  WHERE (
    public.transactions.client_id,
    public.transactions.amount,
    public.transactions.transaction_date,
    public.transactions.description,
    public.transactions.deleted_at
  ) IS DISTINCT FROM (
    excluded.client_id,
    excluded.amount,
    excluded.transaction_date,
    excluded.description,
    excluded.deleted_at
  );
END
$function$;

CREATE OR REPLACE FUNCTION ae_internal.on_deposit_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.transaction_type = 'deposit' OR (TG_OP = 'UPDATE' AND OLD.transaction_type = 'deposit') THEN
     PERFORM ae_internal.reconcile_supervision(NEW.id);
  END IF;
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION ae_internal.on_client_supervision_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE deposit_id uuid;
BEGIN
  IF NEW.supervision_percent IS DISTINCT FROM OLD.supervision_percent THEN
     FOR deposit_id IN
       SELECT id FROM public.transactions
       WHERE client_id=NEW.id AND transaction_type='deposit'
     LOOP
       PERFORM ae_internal.reconcile_supervision(deposit_id);
     END LOOP;
  END IF;
  RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION ae_internal.reconcile_supervision(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION ae_internal.on_deposit_changed() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION ae_internal.on_client_supervision_changed() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS trg_supervision_from_deposit ON public.transactions;
DROP TRIGGER IF EXISTS trg_supervision_on_client_update ON public.clients;
CREATE TRIGGER trg_supervision_from_deposit AFTER INSERT OR UPDATE OF client_id, transaction_type, amount, transaction_date, deleted_at ON public.transactions FOR EACH ROW EXECUTE FUNCTION ae_internal.on_deposit_changed();
CREATE TRIGGER trg_supervision_on_client_update AFTER UPDATE OF supervision_percent ON public.clients FOR EACH ROW EXECUTE FUNCTION ae_internal.on_client_supervision_changed();


-- 2026112222_supervision_expenses_manual_collection.sql
-- Replace deposit-linked automatic collection with manual supervision collection.
-- Applied to Supabase project AE Finance (erc). Reversible in audit history;
-- manual supervision payments and original expense/deposit rows remain untouched.

DROP TRIGGER IF EXISTS trg_supervision_from_deposit ON public.transactions;
DROP TRIGGER IF EXISTS trg_supervision_on_client_update ON public.clients;

DROP FUNCTION IF EXISTS ae_internal.on_deposit_changed();
DROP FUNCTION IF EXISTS ae_internal.on_client_supervision_changed();
DROP FUNCTION IF EXISTS ae_internal.reconcile_supervision(uuid);

-- Only the old auto-generated collections get soft deleted. Their records remain
-- in the audit trail, and the original source deposits are not modified.
UPDATE public.transactions
SET deleted_at=now()
WHERE transaction_type='supervision'
  AND supervision_source_deposit_id IS NOT NULL
  AND deleted_at IS NULL;

COMMENT ON COLUMN public.clients.supervision_percent IS
  'Rate applied to expenses, for amount due only. Collection happens exclusively through manually created supervision transactions.';
COMMENT ON COLUMN public.transactions.supervision_source_deposit_id IS
  'Legacy deposit linkage retained on voided automatic supervision rows for audit/history.';


-- 20261123_public_office_logo.sql
-- 2026-11-23: make the office logo readable on the login screen without login.
-- Only authenticated active office members may replace the public image.
-- The bucket must contain branding only; private finance data stays in separate buckets.
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('ae-office-brand','ae-office-brand',TRUE,3145728,ARRAY['image/png','image/jpeg','image/webp']::text[])
ON CONFLICT(id) DO UPDATE
SET public=EXCLUDED.public,
    file_size_limit=EXCLUDED.file_size_limit,
    allowed_mime_types=EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "ae_office_brand_logo_write" ON storage.objects;
CREATE POLICY "ae_office_brand_logo_write"
ON storage.objects FOR ALL TO authenticated
USING (
  bucket_id='ae-office-brand' AND name='office-logo'
  AND EXISTS (
    SELECT 1 FROM public.office_members member
    WHERE member.user_id=(SELECT auth.uid()) AND member.active
  )
)
WITH CHECK (
  bucket_id='ae-office-brand' AND name='office-logo'
  AND EXISTS (
    SELECT 1 FROM public.office_members member
    WHERE member.user_id=(SELECT auth.uid()) AND member.active
  )
);


-- 20261129_cleaning_expense_only.sql
-- AE-Finance: expense-only cleaning category.
-- This category remains valid for all financial transactions and expense reports,
-- but is excluded from the project completion denominator and editor.
ALTER TABLE public.expense_categories
  ADD COLUMN IF NOT EXISTS counts_toward_progress boolean NOT NULL DEFAULT true;
INSERT INTO public.expense_categories(name,sort_order,active,counts_toward_progress)
VALUES('نضافة',(SELECT coalesce(max(sort_order),0)+1 FROM public.expense_categories),true,false)
ON CONFLICT (name) DO UPDATE SET active=true,counts_toward_progress=false;
COMMENT ON COLUMN public.expense_categories.counts_toward_progress IS
  'Whether category participates in per-client project completion plans. False for cleaning.';


-- 20261129_client_project_progress.sql
-- AE-Finance: per-client weighted project completion tracking.
-- Applied to Supabase as migration client_project_progress_weighted_categories.
-- Excluding a category changes completion math only; financial transactions are not changed.
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS progress_items jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.clients
  DROP CONSTRAINT IF EXISTS clients_progress_items_object_check;
ALTER TABLE public.clients
  ADD CONSTRAINT clients_progress_items_object_check
  CHECK (jsonb_typeof(progress_items) = 'object' AND octet_length(progress_items::text) <= 65536);
COMMENT ON COLUMN public.clients.progress_items IS
  'Per-project category progress: UUID -> {weight,status}. Excluded categories are omitted from both numerator and denominator.';


-- 20261129_client_project_estimated_budget.sql
-- Planning-only estimated total project budget per client.
-- This field never changes deposits, expenses, supervision or cash balances.
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS estimated_project_budget numeric(16,2);
ALTER TABLE public.clients
  DROP CONSTRAINT IF EXISTS clients_estimated_project_budget_check;
ALTER TABLE public.clients
  ADD CONSTRAINT clients_estimated_project_budget_check
  CHECK (estimated_project_budget IS NULL OR
    (estimated_project_budget >= 0 AND estimated_project_budget <= 100000000000));
COMMENT ON COLUMN public.clients.estimated_project_budget IS
  'Planning-only total project budget used to calculate estimated monetary shares per category; not an accounting transaction.';


-- 20261129_client_portal_access.sql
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


-- 20261129_restrict_client_portal_access.sql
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


-- 20261129_retrievable_encrypted_client_codes.sql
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

commit;
