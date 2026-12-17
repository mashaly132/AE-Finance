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
