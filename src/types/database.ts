import type { CurrencyCode, DrawdownType, EmotionalState, TradeDirection, TrailingMode } from '@/lib/finance/types';

export type UserRole = 'user' | 'admin';
export type PlanTier = 'free' | 'pro' | 'premium';
export type SubscriptionStatus = 'active' | 'pending_verification' | 'expired';
export type PayoutStatus = 'estimated' | 'eligible' | 'withdrawn';
export type UpiPaymentStatus = 'pending' | 'approved' | 'rejected';

export interface Profile {
  id: string;
  email: string;
  display_name: string | null;
  role: UserRole;
  default_currency: CurrencyCode;
  default_risk_pct: number;
  created_at: string;
}

export interface Subscription {
  user_id: string;
  plan: PlanTier;
  status: SubscriptionStatus;
  amount_inr: number;
  upi_utr: string | null;
  valid_until: string | null;
  updated_at: string;
}

export type ConnectionType = 'manual' | 'statement_import' | 'broker_sync';
export type ChallengeStage = 'Phase 1' | 'Phase 2' | 'Instant Funded' | 'Custom';

export interface TradingAccount {
  id: string;
  user_id: string;
  name: string;
  firm_name: string;
  is_demo: boolean;
  account_size: number;
  initial_balance: number;
  current_balance: number;
  current_equity: number;
  daily_start_balance: number;
  high_water_mark: number;
  profit_target_pct: number;
  daily_drawdown_pct: number;
  max_drawdown_pct: number;
  drawdown_type: DrawdownType;
  trailing_mode: TrailingMode;
  consistency_pct: number;
  min_trading_days: number;
  profit_split_pct: number;
  payout_conditions: string;
  challenge_stage?: string | null;
  platform?: string | null;
  broker_server?: string | null;
  account_number?: string | null;
  connection_type?: ConnectionType | null;
  last_synced_at?: string | null;
  created_at: string;
}

export interface PropFirmConfig {
  id: string;
  name: string;
  challenge_prices: Record<string, number>;
  account_sizes: number[];
  profit_targets: string;
  daily_drawdown: number;
  max_drawdown: number;
  drawdown_type: DrawdownType;
  consistency_requirements: string;
  payout_schedule: string;
  platforms: string[];
  last_verified: string;
  updated_by: string | null;
}

export interface JournalEntry {
  id: string;
  user_id: string;
  account_id: string;
  instrument: string;
  direction: TradeDirection;
  lot_size: number;
  entry_price: number;
  stop_loss: number;
  take_profit: number | null;
  exit_price: number;
  pnl: number;
  rr_ratio: number | null;
  strategy: string | null;
  notes: string | null;
  emotional_state: EmotionalState;
  screenshot_url: string | null;
  screenshot_path: string | null;
  traded_at: string;
}

export interface PayoutRecord {
  id: string;
  user_id: string;
  account_id: string;
  total_profit: number;
  profit_split_pct: number;
  trader_payout_usd: number;
  firm_share_usd: number;
  usd_to_inr_rate: number;
  trader_payout_inr: number;
  status: PayoutStatus;
  created_at: string;
}

export interface UpiPayment {
  id: string;
  user_id: string;
  user_email: string;
  plan: 'pro' | 'premium';
  amount_inr: number;
  payee_upi_id: string;
  utr_number: string;
  status: UpiPaymentStatus;
  submitted_at: string;
  reviewed_at: string | null;
}
