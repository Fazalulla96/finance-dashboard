-- Ledger dashboard - Supabase / PostgreSQL schema
-- Database: postgres
-- Schema: public
--
-- Run this with either:
--   1. Supabase Dashboard > Database > SQL Editor, or
--   2. DBeaver connected to the Supabase PostgreSQL database.
--      Use the direct Supabase connection for DDL when possible; the transaction
--      pooler can work but is less convenient for schema changes.
--
-- This script is intended for a fresh Supabase project. It creates:
--   public.transactions
--   public.user_settings
--   supporting indexes, updated_at triggers, Row Level Security, and policies
--   that allow authenticated users to access only their own rows.
--
-- The app should use the anon/public key with Supabase Auth. Never put the
-- service_role key in the browser. RLS is the security boundary.
--
-- If this fails because auth.users is not visible from your DBeaver connection,
-- run the same script in the Supabase SQL Editor or connect with the Supabase
-- postgres/admin role. Do not remove the foreign key to auth.users.

begin;

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  occurred_on date not null,
  amount numeric(14,2) not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category text not null,
  category_name text not null,
  note text not null default '',
  source_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transactions_user_source_unique unique (user_id, source_id)
);

-- For normal inserts, leave source_id NULL. Migration imports can set it to
-- the old transaction id so a repeated import can be skipped.

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  currency text not null default 'INR'
    check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  budget numeric(14,2) not null default 0 check (budget >= 0),
  goal jsonb,
  categories jsonb not null default '[]'::jsonb
    check (jsonb_typeof(categories) = 'array'),
  income_seeded boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint user_settings_goal_object
    check (goal is null or jsonb_typeof(goal) = 'object')
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, occurred_on desc);

create index if not exists transactions_user_type_idx
  on public.transactions (user_id, type);

create index if not exists transactions_user_created_idx
  on public.transactions (user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists transactions_set_updated_at on public.transactions;
create trigger transactions_set_updated_at
before update on public.transactions
for each row
execute function public.set_updated_at();

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
before update on public.user_settings
for each row
execute function public.set_updated_at();

alter table public.transactions enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists transactions_select_own on public.transactions;
create policy transactions_select_own
on public.transactions
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists transactions_insert_own on public.transactions;
create policy transactions_insert_own
on public.transactions
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists transactions_update_own on public.transactions;
create policy transactions_update_own
on public.transactions
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists transactions_delete_own on public.transactions;
create policy transactions_delete_own
on public.transactions
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists user_settings_select_own on public.user_settings;
create policy user_settings_select_own
on public.user_settings
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists user_settings_insert_own on public.user_settings;
create policy user_settings_insert_own
on public.user_settings
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists user_settings_update_own on public.user_settings;
create policy user_settings_update_own
on public.user_settings
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists user_settings_delete_own on public.user_settings;
create policy user_settings_delete_own
on public.user_settings
for delete
to authenticated
using ((select auth.uid()) = user_id);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;

revoke all on public.transactions from anon;
revoke all on public.user_settings from anon;

commit;