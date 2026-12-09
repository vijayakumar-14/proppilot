-- PropPilot SaaS Complete PostgreSQL Schema, Triggers, RLS & Seed Data
-- Run this inside the Supabase SQL Editor (Project -> SQL Editor -> New Query)

-- Extensions
create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  role text not null default 'user' check (role in ('user', 'admin')),
  default_currency text not null default 'USD' check (default_currency in ('USD', 'INR', 'EUR', 'GBP')),
  default_risk_pct numeric(6,3) not null default 1.000 check (default_risk_pct > 0 and default_risk_pct <= 25),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. SUBSCRIPTIONS
-- ============================================================================
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro', 'premium')),
  status text not null default 'active' check (status in ('active', 'pending_verification', 'expired')),
  amount_inr integer not null default 0,
  upi_utr text,
  valid_until timestamptz,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 3. TRADING ACCOUNTS
-- ============================================================================
create table if not exists public.trading_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  firm_name text not null,
  is_demo boolean not null default false,
  account_size numeric(14,2) not null check (account_size > 0),
  initial_balance numeric(14,2) not null check (initial_balance > 0),
  current_balance numeric(14,2) not null,
  current_equity numeric(14,2) not null,
  daily_start_balance numeric(14,2) not null,
  high_water_mark numeric(14,2) not null default 0,
  profit_target_pct numeric(6,2) not null default 10.00 check (profit_target_pct >= 0),
  daily_drawdown_pct numeric(6,2) not null default 5.00 check (daily_drawdown_pct > 0),
  max_drawdown_pct numeric(6,2) not null default 10.00 check (max_drawdown_pct > 0),
  drawdown_type text not null default 'static' check (drawdown_type in ('static', 'trailing')),
  trailing_mode text not null default 'eod' check (trailing_mode in ('eod', 'intraday')),
  consistency_pct numeric(6,2) not null default 30.00 check (consistency_pct > 0 and consistency_pct <= 100),
  min_trading_days integer not null default 5 check (min_trading_days >= 0),
  profit_split_pct numeric(6,2) not null default 80.00 check (profit_split_pct > 0 and profit_split_pct <= 100),
  payout_conditions text not null default 'Meet profit target, complete minimum trading days, stay within drawdown and consistency limits.',
  challenge_stage text not null default 'Phase 1',
  platform text,
  broker_server text,
  account_number text,
  connection_type text not null default 'manual' check (connection_type in ('manual', 'statement_import', 'broker_sync')),
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

-- Idempotent migration for existing trading_accounts tables
alter table public.trading_accounts add column if not exists challenge_stage text not null default 'Phase 1';
alter table public.trading_accounts add column if not exists platform text;
alter table public.trading_accounts add column if not exists broker_server text;
alter table public.trading_accounts add column if not exists account_number text;
alter table public.trading_accounts add column if not exists connection_type text not null default 'manual';
alter table public.trading_accounts add column if not exists last_synced_at timestamptz;

-- ============================================================================
-- 4. PROP FIRM CONFIGS (DIRECTORY)
-- ============================================================================
create table if not exists public.prop_firm_configs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  challenge_prices jsonb not null default '{}'::jsonb,
  account_sizes jsonb not null default '[]'::jsonb,
  profit_targets text not null,
  daily_drawdown numeric(6,2) not null,
  max_drawdown numeric(6,2) not null,
  drawdown_type text not null check (drawdown_type in ('static', 'trailing')),
  consistency_requirements text not null,
  payout_schedule text not null,
  platforms text[] not null default '{}',
  last_verified date not null default current_date,
  updated_by uuid references auth.users(id) on delete set null
);

-- ============================================================================
-- 5. JOURNAL ENTRIES
-- ============================================================================
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  instrument text not null,
  direction text not null check (direction in ('BUY', 'SELL')),
  lot_size numeric(12,4) not null check (lot_size > 0),
  entry_price numeric(18,6) not null check (entry_price > 0),
  stop_loss numeric(18,6) not null check (stop_loss > 0),
  take_profit numeric(18,6),
  exit_price numeric(18,6) not null check (exit_price > 0),
  pnl numeric(14,2) not null,
  rr_ratio numeric(10,2),
  strategy text,
  notes text,
  emotional_state text not null default 'Calm' check (emotional_state in ('Calm', 'Confident', 'FOMO', 'Revenge', 'Hesitant')),
  screenshot_url text,
  screenshot_path text,
  traded_at timestamptz not null default now()
);

-- ============================================================================
-- 6. PAYOUT RECORDS
-- ============================================================================
create table if not exists public.payout_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  total_profit numeric(14,2) not null,
  profit_split_pct numeric(6,2) not null check (profit_split_pct > 0 and profit_split_pct <= 100),
  trader_payout_usd numeric(14,2) not null,
  firm_share_usd numeric(14,2) not null,
  usd_to_inr_rate numeric(10,4) not null check (usd_to_inr_rate > 0),
  trader_payout_inr numeric(14,2) not null,
  status text not null default 'estimated' check (status in ('estimated', 'eligible', 'withdrawn')),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 7. UPI PAYMENTS
-- ============================================================================
create table if not exists public.upi_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text not null,
  plan text not null check (plan in ('pro', 'premium')),
  amount_inr integer not null check (amount_inr in (399, 699)),
  payee_upi_id text not null default 'maathesh10022008@okaxis',
  utr_number text not null unique check (char_length(utr_number) = 12 and utr_number ~ '^[0-9]{12}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- Indexes for query performance
create index if not exists idx_trading_accounts_user on public.trading_accounts(user_id);
create index if not exists idx_journal_entries_user_date on public.journal_entries(user_id, traded_at desc);
create index if not exists idx_journal_entries_account on public.journal_entries(account_id, traded_at desc);
create index if not exists idx_payout_records_user on public.payout_records(user_id, created_at desc);
create index if not exists idx_upi_payments_status on public.upi_payments(status, submitted_at desc);

-- ============================================================================
-- HELPER FUNCTIONS & TRIGGERS
-- ============================================================================

-- Admin check without RLS recursion
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- Active effective plan check
create or replace function public.get_effective_plan(target_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when s.plan in ('pro', 'premium')
      and s.status = 'active'
      and (s.valid_until is null or s.valid_until > now())
    then s.plan
    else 'free'
  end
  from public.subscriptions s
  where s.user_id = target_user_id;
$$;

-- Auto-create profile and free subscription on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role, default_currency, default_risk_pct)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'display_name', split_part(coalesce(new.email, ''), '@', 1)),
    'user',
    'USD',
    1.000
  )
  on conflict (id) do nothing;

  insert into public.subscriptions (user_id, plan, status, amount_inr)
  values (new.id, 'free', 'active', 0)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Prevent non-admin users from escalating role in profiles
create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only administrators can change user roles.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_escalation on public.profiles;
create trigger trg_prevent_role_escalation
  before update on public.profiles
  for each row execute procedure public.prevent_role_escalation();

-- Enforce trading account limits per subscription tier
-- Free: up to 1 real account + 1 demo account
-- Pro: up to 5 real accounts + 2 demo accounts
-- Premium: unlimited
create or replace function public.enforce_trading_account_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_plan text;
  real_count integer;
  demo_count integer;
begin
  user_plan := coalesce(public.get_effective_plan(new.user_id), 'free');
  select count(*) into real_count from public.trading_accounts where user_id = new.user_id and coalesce(is_demo, false) = false;
  select count(*) into demo_count from public.trading_accounts where user_id = new.user_id and coalesce(is_demo, false) = true;

  if coalesce(new.is_demo, false) = true then
    if user_plan = 'free' and demo_count >= 1 then
      raise exception 'Free plan allows up to 1 demo account. Delete the existing demo account or upgrade.';
    elsif user_plan = 'pro' and demo_count >= 2 then
      raise exception 'Pro plan allows up to 2 demo accounts.';
    end if;
  else
    if user_plan = 'free' and real_count >= 1 then
      raise exception 'Free plan allows up to 1 real trading account. Upgrade to Pro or Premium to add more.';
    elsif user_plan = 'pro' and real_count >= 5 then
      raise exception 'Pro plan allows up to 5 real trading accounts. Upgrade to Premium for unlimited accounts.';
    end if;
  end if;

  if new.high_water_mark is null or new.high_water_mark = 0 then
    new.high_water_mark := greatest(new.initial_balance, new.current_balance, new.current_equity);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_trading_account_limit on public.trading_accounts;
create trigger trg_enforce_trading_account_limit
  before insert on public.trading_accounts
  for each row execute procedure public.enforce_trading_account_limit();

-- Enforce monthly journal entry limit for Free tier (15 entries/month)
create or replace function public.enforce_journal_entry_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_plan text;
  month_count integer;
begin
  user_plan := coalesce(public.get_effective_plan(new.user_id), 'free');
  if user_plan = 'free' then
    select count(*) into month_count
    from public.journal_entries
    where user_id = new.user_id
      and date_trunc('month', traded_at) = date_trunc('month', now());

    if month_count >= 15 then
      raise exception 'Free plan is limited to 15 journal entries per month. Upgrade to Pro for unlimited entries.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_journal_entry_limit on public.journal_entries;
create trigger trg_enforce_journal_entry_limit
  before insert on public.journal_entries
  for each row execute procedure public.enforce_journal_entry_limit();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.trading_accounts enable row level security;
alter table public.prop_firm_configs enable row level security;
alter table public.journal_entries enable row level security;
alter table public.payout_records enable row level security;
alter table public.upi_payments enable row level security;

-- PROFILES policies
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- SUBSCRIPTIONS policies
create policy "Users can view own subscription"
  on public.subscriptions for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Admins can update subscriptions"
  on public.subscriptions for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Users can mark own subscription pending on UTR submit"
  on public.subscriptions for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and status = 'pending_verification'
    and plan = (select s.plan from public.subscriptions s where s.user_id = auth.uid())
  );

-- TRADING ACCOUNTS policies
create policy "Users can view own trading accounts"
  on public.trading_accounts for select
  using (auth.uid() = user_id);

create policy "Users can insert own trading accounts"
  on public.trading_accounts for insert
  with check (auth.uid() = user_id);

create policy "Users can update own trading accounts"
  on public.trading_accounts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own trading accounts"
  on public.trading_accounts for delete
  using (auth.uid() = user_id);

-- PROP FIRM CONFIGS policies (public read, admin write)
create policy "Anyone can view prop firm configs"
  on public.prop_firm_configs for select
  using (true);

create policy "Admins can insert prop firm configs"
  on public.prop_firm_configs for insert
  with check (public.is_admin());

create policy "Admins can update prop firm configs"
  on public.prop_firm_configs for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete prop firm configs"
  on public.prop_firm_configs for delete
  using (public.is_admin());

-- JOURNAL ENTRIES policies
create policy "Users can view own journal entries"
  on public.journal_entries for select
  using (auth.uid() = user_id);

create policy "Users can insert own journal entries"
  on public.journal_entries for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.trading_accounts ta
      where ta.id = account_id and ta.user_id = auth.uid()
    )
  );

create policy "Users can update own journal entries"
  on public.journal_entries for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own journal entries"
  on public.journal_entries for delete
  using (auth.uid() = user_id);

-- PAYOUT RECORDS policies
create policy "Users can view own payout records"
  on public.payout_records for select
  using (auth.uid() = user_id);

create policy "Users can insert own payout records"
  on public.payout_records for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.trading_accounts ta
      where ta.id = account_id and ta.user_id = auth.uid()
    )
  );

create policy "Users can update own payout records"
  on public.payout_records for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own payout records"
  on public.payout_records for delete
  using (auth.uid() = user_id);

-- UPI PAYMENTS policies
create policy "Users can view own upi payments and admins view all"
  on public.upi_payments for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Users can submit own upi payments"
  on public.upi_payments for insert
  with check (
    auth.uid() = user_id
    and status = 'pending'
    and payee_upi_id = 'maathesh10022008@okaxis'
  );

create policy "Admins can review upi payments"
  on public.upi_payments for update
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- STORAGE BUCKET & POLICIES (journal-screenshots)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'journal-screenshots',
  'journal-screenshots',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

create policy "Users can upload own journal screenshots"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'journal-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can read own journal screenshots"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'journal-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete own journal screenshots"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'journal-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- SEED DATA: 5 VERIFIED PROP FIRMS
-- ============================================================================
insert into public.prop_firm_configs (
  name,
  challenge_prices,
  account_sizes,
  profit_targets,
  daily_drawdown,
  max_drawdown,
  drawdown_type,
  consistency_requirements,
  payout_schedule,
  platforms,
  last_verified
) values
(
  'FTMO',
  '{"10000": 155, "25000": 250, "50000": 345, "100000": 540, "200000": 1080}'::jsonb,
  '[10000, 25000, 50000, 100000, 200000]'::jsonb,
  'Phase 1: 10% | Phase 2: 5%',
  5.00,
  10.00,
  'static',
  'No strict percentage cap on funded phase; 4 minimum trading days per phase.',
  '14-day payouts (on-demand after 14 days), 80% split scaling up to 90%.',
  array['MT4', 'MT5', 'cTrader'],
  '2026-12-01'
),
(
  'FundingPips',
  '{"5000": 32, "10000": 60, "25000": 139, "50000": 239, "100000": 399}'::jsonb,
  '[5000, 10000, 25000, 50000, 100000]'::jsonb,
  'Phase 1: 8% | Phase 2: 5%',
  5.00,
  10.00,
  'static',
  'No consistency rule on 2-step evaluation; 30% rule applies on Zero/1-step tiers.',
  'Weekly (Tuesday) or Bi-weekly payouts, 80% up to 100% split.',
  array['MT5', 'cTrader', 'Match-Trader'],
  '2026-12-01'
),
(
  'The5ers',
  '{"5000": 39, "10000": 78, "20000": 165, "60000": 300, "100000": 495}'::jsonb,
  '[5000, 10000, 20000, 60000, 100000]'::jsonb,
  'High Stakes Phase 1: 8% | Phase 2: 5%',
  5.00,
  10.00,
  'static',
  'No formal consistency cap on High Stakes; minimum 3 profitable days.',
  'Every 14 days from first trade, 80% up to 100% profit split.',
  array['MT5'],
  '2026-12-01'
),
(
  'FundedNext',
  '{"6000": 59, "15000": 119, "25000": 199, "50000": 299, "100000": 549}'::jsonb,
  '[6000, 15000, 25000, 50000, 100000]'::jsonb,
  'Stellar 2-Step: 8% / 5% | 1-Step: 10%',
  5.00,
  10.00,
  'static',
  '15% profit share during challenge phase; minimum 5 trading days.',
  'Bi-weekly first payout, then on-demand/weekly, 80% up to 95% split.',
  array['MT4', 'MT5', 'cTrader', 'Match-Trader'],
  '2026-12-01'
),
(
  'Alpha Capital',
  '{"5000": 49, "10000": 97, "25000": 197, "50000": 297, "100000": 497, "200000": 997}'::jsonb,
  '[5000, 10000, 25000, 50000, 100000, 200000]'::jsonb,
  'Pro 2-Step: 8% / 5% | One: 10%',
  5.00,
  10.00,
  'trailing',
  '40% best-day consistency rule on Alpha One & Pro funded accounts.',
  'Bi-weekly payouts (14 calendar days), 80% profit split.',
  array['MT5', 'cTrader'],
  '2026-12-01'
)
on conflict (name) do update set
  challenge_prices = excluded.challenge_prices,
  account_sizes = excluded.account_sizes,
  profit_targets = excluded.profit_targets,
  daily_drawdown = excluded.daily_drawdown,
  max_drawdown = excluded.max_drawdown,
  drawdown_type = excluded.drawdown_type,
  consistency_requirements = excluded.consistency_requirements,
  payout_schedule = excluded.payout_schedule,
  platforms = excluded.platforms,
  last_verified = excluded.last_verified;
