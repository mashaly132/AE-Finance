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
