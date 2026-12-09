import { z } from 'zod';

export const tradingAccountSchema = z.object({
  name: z.string().trim().min(2, 'Account name is required').max(80),
  firm_name: z.string().trim().min(2, 'Prop firm name is required').max(80),
  is_demo: z.boolean().optional().default(false),
  account_size: z.coerce.number().positive('Account size must be positive'),
  initial_balance: z.coerce.number().positive('Initial balance must be positive'),
  current_balance: z.coerce.number().positive('Current balance must be positive'),
  current_equity: z.coerce.number().positive('Current equity must be positive'),
  daily_start_balance: z.coerce.number().positive('Daily start balance must be positive'),
  profit_target_pct: z.coerce.number().min(0).max(100),
  daily_drawdown_pct: z.coerce.number().positive().max(50),
  max_drawdown_pct: z.coerce.number().positive().max(100),
  drawdown_type: z.enum(['static', 'trailing']),
  trailing_mode: z.enum(['eod', 'intraday']).default('eod'),
  consistency_pct: z.coerce.number().positive().max(100),
  min_trading_days: z.coerce.number().int().min(0).max(365),
  profit_split_pct: z.coerce.number().positive().max(100),
  payout_conditions: z.string().trim().min(3).max(500),
  challenge_stage: z.string().trim().max(40).optional(),
  platform: z.string().trim().max(30).nullable().optional(),
  broker_server: z.string().trim().max(100).nullable().optional(),
  account_number: z.string().trim().max(60).nullable().optional(),
  connection_type: z.enum(['manual', 'statement_import', 'broker_sync']).optional().default('manual'),
});

export const importedTradeItemSchema = z.object({
  instrument: z.string().trim().min(1).max(20),
  direction: z.enum(['BUY', 'SELL']),
  lotSize: z.coerce.number().positive(),
  entryPrice: z.coerce.number().positive(),
  stopLoss: z.coerce.number().positive(),
  takeProfit: z.coerce.number().positive().nullable().optional(),
  exitPrice: z.coerce.number().positive(),
  pnl: z.coerce.number(),
  rrRatio: z.coerce.number().nullable().optional(),
  tradedAt: z.string().optional(),
});

export const createAccountRequestSchema = tradingAccountSchema.extend({
  metaapi_account_id: z.string().trim().max(120).optional(),
  metaapi_token: z.string().trim().max(1000).optional(),
  imported_trades: z.array(importedTradeItemSchema).max(500).optional(),
});

export const accountSyncSchema = z.object({
  account_id: z.string().uuid(),
  current_balance: z.coerce.number().positive().optional(),
  current_equity: z.coerce.number().positive().optional(),
  daily_start_balance: z.coerce.number().positive().optional(),
  metaapi_account_id: z.string().trim().max(120).optional(),
  metaapi_token: z.string().trim().max(1000).optional(),
});

export const journalEntrySchema = z.object({
  account_id: z.string().uuid('Select a valid trading account'),
  instrument: z.string().trim().min(2).max(20).transform((v) => v.toUpperCase()),
  direction: z.enum(['BUY', 'SELL']),
  lot_size: z.coerce.number().positive('Lot size must be positive'),
  entry_price: z.coerce.number().positive('Entry price must be positive'),
  stop_loss: z.coerce.number().positive('Stop loss must be positive'),
  take_profit: z.coerce.number().positive().nullable().optional(),
  exit_price: z.coerce.number().positive('Exit price must be positive'),
  pnl: z.coerce.number(),
  rr_ratio: z.coerce.number().nullable().optional(),
  strategy: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  emotional_state: z.enum(['Calm', 'Confident', 'FOMO', 'Revenge', 'Hesitant']),
  screenshot_url: z.string().nullable().optional(),
  screenshot_path: z.string().nullable().optional(),
  traded_at: z.string().optional(),
});

export const payoutRecordSchema = z.object({
  account_id: z.string().uuid(),
  total_profit: z.coerce.number().min(0),
  profit_split_pct: z.coerce.number().positive().max(100),
  trader_payout_usd: z.coerce.number().min(0),
  firm_share_usd: z.coerce.number().min(0),
  usd_to_inr_rate: z.coerce.number().positive(),
  trader_payout_inr: z.coerce.number().min(0),
  status: z.enum(['estimated', 'eligible', 'withdrawn']),
});

export const upiSubmissionSchema = z.object({
  plan: z.enum(['pro', 'premium']),
  utr_number: z
    .string()
    .trim()
    .regex(/^[0-9]{12}$/, 'UTR must be a valid 12-digit numeric UPI reference ID'),
});

export const adminUpiReviewSchema = z.object({
  payment_id: z.string().uuid(),
  action: z.enum(['approve', 'reject']),
});

export const propFirmConfigSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(80),
  challenge_prices: z.record(z.string(), z.coerce.number().positive()),
  account_sizes: z.array(z.coerce.number().positive()).min(1),
  profit_targets: z.string().trim().min(2).max(200),
  daily_drawdown: z.coerce.number().positive().max(50),
  max_drawdown: z.coerce.number().positive().max(100),
  drawdown_type: z.enum(['static', 'trailing']),
  consistency_requirements: z.string().trim().min(2).max(400),
  payout_schedule: z.string().trim().min(2).max(300),
  platforms: z.array(z.string().trim().min(1)).min(1),
  last_verified: z.string().optional(),
});

export const profileUpdateSchema = z.object({
  display_name: z.string().trim().min(1).max(80),
  default_currency: z.enum(['USD', 'INR', 'EUR', 'GBP']),
  default_risk_pct: z.coerce.number().positive().max(25),
});

export const aiAssistantSchema = z.object({
  message: z.string().trim().min(2, 'Enter a question').max(2000),
  accountId: z.string().uuid().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(12)
    .optional(),
});
