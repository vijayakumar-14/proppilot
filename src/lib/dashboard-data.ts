import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseConfig } from '@/lib/supabase/env';
import { getEffectivePlan } from '@/lib/subscriptions';
import type {
  JournalEntry,
  PayoutRecord,
  PlanTier,
  Profile,
  PropFirmConfig,
  Subscription,
  TradingAccount,
} from '@/types/database';

export interface DashboardBootstrapData {
  userId: string;
  email: string;
  profile: Profile | null;
  subscription: Subscription | null;
  effectivePlan: PlanTier;
  accounts: TradingAccount[];
  entries: JournalEntry[];
  payouts: PayoutRecord[];
  firms: PropFirmConfig[];
}

export async function getDashboardContext(): Promise<DashboardBootstrapData> {
  if (!getSupabaseConfig().isConfigured) {
    redirect('/login?error=supabase_not_configured');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [
    { data: profileData },
    { data: subData },
    { data: accountsData },
    { data: entriesData },
    { data: payoutsData },
    { data: firmsData },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('trading_accounts')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('journal_entries')
      .select('*')
      .eq('user_id', user.id)
      .order('traded_at', { ascending: false }),
    supabase
      .from('payout_records')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase.from('prop_firm_configs').select('*').order('name', { ascending: true }),
  ]);

  const subscription = (subData as Subscription | null) ?? null;

  return {
    userId: user.id,
    email: user.email ?? '',
    profile: (profileData as Profile | null) ?? null,
    subscription,
    effectivePlan: getEffectivePlan(subscription),
    accounts: (accountsData as TradingAccount[] | null) ?? [],
    entries: (entriesData as JournalEntry[] | null) ?? [],
    payouts: (payoutsData as PayoutRecord[] | null) ?? [],
    firms: (firmsData as PropFirmConfig[] | null) ?? [],
  };
}
