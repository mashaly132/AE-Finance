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
