-- AE Finance: initialize a NEW, empty Supabase project only.
-- Do not run against an existing office database.
begin;
-- AE Finance v1.0 - Supabase PostgreSQL schema
-- Apply in Supabase SQL Editor. This schema is a starter; configure production Auth/RLS
-- before exposing the project to real customer financial data.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.engineers (
  id uuid primary key default gen_random_uuid(),
  display_name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  project_name text,
  phone text,
  address text,
  notes text,
  active boolean not null default true,
  created_by uuid references public.engineers(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id),
  transaction_type text not null check (transaction_type in ('expense','deposit')),
  amount numeric(14,2) not null check (amount > 0),
  transaction_date date not null default current_date,
  description text not null,
  notes text,
  expense_category_id uuid references public.expense_categories(id),
  expense_kind text check (expense_kind in ('materials','labor')),
  payment_method text check (payment_method in ('cash','instapay','vodafone_cash')),
  received_by_engineer_id uuid references public.engineers(id),
  recorded_by_engineer_id uuid not null references public.engineers(id),
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint transaction_fields_valid check (
    (transaction_type = 'expense' and expense_category_id is not null and expense_kind is not null
      and payment_method is null and received_by_engineer_id is null)
    or
    (transaction_type = 'deposit' and expense_category_id is null and expense_kind is null
      and payment_method is not null and received_by_engineer_id is not null)
  )
);

create table if not exists public.app_settings (
  setting_key text primary key,
  setting_value jsonb not null,
  updated_by uuid references public.engineers(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  engineer_id uuid references public.engineers(id),
  action text not null,
  entity_table text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_client_date
  on public.transactions(client_id, transaction_date desc) where deleted_at is null;
create index if not exists idx_transactions_category
  on public.transactions(expense_category_id) where deleted_at is null;
create index if not exists idx_transactions_recorder
  on public.transactions(recorded_by_engineer_id);

-- Add engineers after provisioning your office account.

insert into public.expense_categories(name, sort_order) values
 ('التكسير والتعديلات المعمارية',1), ('المحارة',2), ('تأسيس سباكة',3), ('تأسيس كهرباء',4),
 ('العزل',5), ('الأرضيات والسيراميك',6), ('الجبسون بورد',7), ('النقاشة',8),
 ('النجارة',9), ('الألوميتال',10), ('الزجاج',11), ('الرخام',12), ('الأثاث',13),
 ('التكييف',14), ('الإشراف والمصروفات النثرية',15), ('تأسيس تكييفات',16), ('تشطيب سباكة',17), ('تشطيب كهرباء',18), ('تجاليد وديكورات',19)
on conflict (name) do nothing;

insert into public.app_settings(setting_key, setting_value) values
 ('brand_logo_path', jsonb_build_object('path','branding/ae_logo.png')),
 ('offline_mode', '{"enabled":true}'::jsonb),
 ('settings_editable_by_all_engineers', '{"enabled":true}'::jsonb)
on conflict (setting_key) do nothing;

-- View: balances are derived from non-deleted transactions, never manually typed.
create or replace view public.client_account_summary as
select
  c.id as client_id,
  c.name as client_name,
  coalesce(sum(t.amount) filter (where t.transaction_type = 'deposit' and t.deleted_at is null),0) as total_deposits,
  coalesce(sum(t.amount) filter (where t.transaction_type = 'expense' and t.deleted_at is null),0) as total_expenses,
  coalesce(sum(t.amount) filter (where t.transaction_type = 'deposit' and t.deleted_at is null),0)
    - coalesce(sum(t.amount) filter (where t.transaction_type = 'expense' and t.deleted_at is null),0) as balance
from public.clients c
left join public.transactions t on t.client_id = c.id
group by c.id, c.name;

-- Create a private Storage bucket for replaceable brand assets.
insert into storage.buckets(id, name, public)
values ('ae-branding', 'ae-branding', false)
on conflict (id) do nothing;

-- IMPORTANT SECURITY TODO:
-- Configure Supabase Auth and Row Level Security policies before production.
-- Engineer name selection in the UI is attribution, NOT authentication.
-- Do not ship a service-role key in the mobile app.


create table public.office_members (user_id uuid primary key references auth.users(id) on delete cascade, active boolean not null default true);
alter table public.office_members enable row level security;
revoke all on public.office_members from public, anon, authenticated;
grant select on public.office_members to authenticated;
create policy "read own membership" on public.office_members for select to authenticated using (user_id=(select auth.uid()));

-- AE Finance v1.0 - الجزء التاني: الأمان + المراجعة (Audit)
-- شغّله في Supabase SQL Editor *بعد* schema.sql. آمن لو اتشغل أكتر من مرة.

-- 1) أعمدة إضافية لتسجيل "مين المهندس اللي عدّل"
alter table public.clients      add column if not exists modified_by_engineer_id uuid references public.engineers(id);
alter table public.transactions add column if not exists modified_by_engineer_id uuid references public.engineers(id);
alter table public.audit_logs   add column if not exists actor_user uuid;

-- 2) updated_at بيتغير فقط لو البيانات فعلاً اتغيرت
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  if (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
    new.updated_at := now();
  end if;
  return new;
end $$;

drop trigger if exists trg_clients_updated on public.clients;
create trigger trg_clients_updated before update on public.clients
  for each row execute function public.set_updated_at();
drop trigger if exists trg_transactions_updated on public.transactions;
create trigger trg_transactions_updated before update on public.transactions
  for each row execute function public.set_updated_at();

-- 3) Audit: كل إضافة/تعديل/حذف بيتسجل (before/after + المستخدم)
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  j_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  j_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
begin
  insert into public.audit_logs(action, entity_table, entity_id, before_data, after_data, actor_user,
                                engineer_id)
  values (
    tg_op, tg_table_name,
    nullif(coalesce(j_new->>'id', j_old->>'id'), '')::uuid,
    j_old, j_new, auth.uid(),
    nullif(coalesce(j_new->>'modified_by_engineer_id', j_new->>'updated_by', ''), '')::uuid
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- أي UPDATE ما غيّرش حاجة ما يتسجلش (مهم لأن التطبيق بيعمل upsert تلقائي)
do $$
declare t text;
begin
  foreach t in array array['clients','transactions','app_settings','engineers','expense_categories'] loop
    execute format('drop trigger if exists trg_audit_%1$s on public.%1$s', t);
    execute format(
      'create trigger trg_audit_ins_del_%1$s after insert or delete on public.%1$s
         for each row execute function public.audit_row()', t);
    execute format(
      'create trigger trg_audit_upd_%1$s after update on public.%1$s
         for each row when (old.* is distinct from new.*) execute function public.audit_row()', t);
  end loop;
end $$;

-- 4) Row Level Security: ممنوع على أي حد من غير تسجيل دخول
do $$
declare t text;
begin
  foreach t in array array['engineers','clients','expense_categories','transactions','app_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "authenticated full access" on public.%I', t);
    execute format(
      'create policy "office member access" on public.%I for all to authenticated using (exists (select 1 from public.office_members m where m.user_id=(select auth.uid()) and m.active)) with check (exists (select 1 from public.office_members m where m.user_id=(select auth.uid()) and m.active))', t);
  end loop;
end $$;

alter table public.audit_logs enable row level security;
drop policy if exists "authenticated read audit" on public.audit_logs;
create policy "office member read audit" on public.audit_logs for select to authenticated using (exists (select 1 from public.office_members m where m.user_id=(select auth.uid()) and m.active));
-- (مفيش policy للكتابة: الـ trigger بس هو اللي بيكتب)

alter view public.client_account_summary set (security_invoker = true);

-- 5) تخزين اللوجو (bucket خاص)
drop policy if exists "ae_branding_authenticated" on storage.objects;
create policy "ae_branding_authenticated" on storage.objects for all to authenticated
  using (bucket_id = 'ae-branding' and exists (select 1 from public.office_members m where m.user_id=(select auth.uid()) and m.active)) with check (bucket_id = 'ae-branding' and exists (select 1 from public.office_members m where m.user_id=(select auth.uid()) and m.active));


revoke all on public.clients,public.transactions,public.engineers,public.expense_categories,public.app_settings,public.audit_logs,public.client_account_summary from public,anon,authenticated;
grant select,insert,update,delete on public.clients,public.transactions,public.engineers,public.expense_categories,public.app_settings to authenticated;
grant select on public.audit_logs,public.client_account_summary to authenticated;
revoke all on function public.audit_row() from public,anon,authenticated;

commit;
