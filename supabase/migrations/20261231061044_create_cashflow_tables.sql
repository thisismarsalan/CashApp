-- CashFlow database schema (applied 2026-12-31 to the dedicated Supabase project)
-- Dedicated tables prefixed cashflow_ so the app can share a Supabase project
-- safely with other applications. RLS is enabled with no public policies:
-- only the server-side service-role key can access these tables.

create extension if not exists pgcrypto;

create table if not exists public.cashflow_transactions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('income','expense','savings_deposit','savings_withdrawal')),
  category text not null,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'PKR',
  txn_date date not null,
  description text default '',
  source text not null default 'manual',
  raw_message text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cashflow_transactions_date_idx on public.cashflow_transactions(txn_date desc);
create index if not exists cashflow_transactions_kind_idx on public.cashflow_transactions(kind);

create table if not exists public.cashflow_backups (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'manual',
  note text default '',
  payload jsonb not null,
  storage_path text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.cashflow_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.cashflow_transactions enable row level security;
alter table public.cashflow_backups enable row level security;
alter table public.cashflow_settings enable row level security;

-- Private storage bucket for backup file copies
insert into storage.buckets (id, name, public)
values ('cashflow-backups','cashflow-backups',false)
on conflict (id) do nothing;
