'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bot, Loader2, Lock, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { hasPremiumFeatures } from '@/lib/subscriptions';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { PlanTier, TradingAccount } from '@/types/database';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const QUICK_PROMPTS = [
  'Analyze my journal entries for emotional mistakes like FOMO or Revenge trading.',
  'Calculate a safe daily risk limit per trade based on my remaining daily drawdown.',
  'Explain how Trailing EOD vs. Static drawdown affects my current account buffer.',
  'Review my consistency score and tell me what is blocking payout eligibility.',
];

export function AiAssistantView({
  accounts,
  effectivePlan,
}: {
  accounts: TradingAccount[];
  effectivePlan: PlanTier;
}) {
  const premiumUnlocked = hasPremiumFeatures(effectivePlan);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id ?? '');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || !premiumUnlocked) return;

    setError(null);
    const nextHistory = [...messages, { role: 'user' as const, content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          accountId: selectedAccountId || undefined,
          history: messages.slice(-8),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'AI assistant error');
        return;
      }

      setMessages([...nextHistory, { role: 'assistant', content: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI assistant');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <Bot className="h-5 w-5 text-[#10B981]" /> AI Risk Co-Pilot
          </h1>
          <p className="text-xs text-[#A1A1AA]">
            Powered by Google Gemini • Reads your live PostgreSQL accounts and trade journal.
          </p>
        </div>

        {accounts.length > 0 && (
          <div className="w-64">
            <Select value={selectedAccountId} onValueChange={setSelectedAccountId}>
              <SelectTrigger>
                <SelectValue placeholder="Focus account" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.is_demo ? '[DEMO] ' : ''}
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <Alert variant="default" className="flex items-start gap-2.5">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
        <span>
          <strong>Risk Guardrail Active:</strong> PropPilot AI audits drawdown rules, sizing
          discipline, and journal behavior. It strictly refuses market predictions, buy/sell signals,
          or guaranteed profit claims.
        </span>
      </Alert>

      {!premiumUnlocked ? (
        <Card className="border-[#1F1F23] bg-[#121215]">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center space-y-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#1F1F23] bg-[#09090B] text-[#10B981]">
              <Lock className="h-6 w-6" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h2 className="text-base font-semibold">Premium Plan Required (₹699/month)</h2>
              <p className="text-xs text-[#A1A1AA]">
                Upgrade via Direct UPI to unlock Gemini AI journal diagnostics, behavioral leak
                detection, and personalized safe daily risk budgets.
              </p>
            </div>
            <Button asChild>
              <Link href="/dashboard/billing">Upgrade to Premium via UPI</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="flex flex-col border-[#1F1F23] bg-[#121215]">
          <CardHeader className="border-b border-[#1F1F23]">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#10B981]" /> Institutional Risk Analyst
                </CardTitle>
                <CardDescription>Ask about your drawdown buffers, journal streaks, or prop rules</CardDescription>
              </div>
              <Badge variant="emerald">PREMIUM ACTIVE</Badge>
            </div>
          </CardHeader>

          <CardContent className="pt-4 space-y-4">
            {messages.length === 0 && (
              <div className="grid gap-2 sm:grid-cols-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3 text-left text-xs text-[#D4D4D8] hover:border-[#10B981]/50 hover:text-[#FAFAFA] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-[420px] min-h-[220px] overflow-y-auto space-y-3 rounded-lg border border-[#1F1F23] bg-[#09090B] p-4">
              {messages.length === 0 ? (
                <p className="text-center text-xs text-[#71717A] py-16">
                  Select a quick diagnostic prompt above or type your risk question below.
                </p>
              ) : (
                messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={
                      msg.role === 'user'
                        ? 'ml-auto max-w-[85%] rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#FAFAFA]'
                        : 'mr-auto max-w-[90%] rounded-lg border border-[#1F1F23] bg-[#121215] px-3.5 py-2.5 text-xs text-[#E4E4E7] whitespace-pre-wrap leading-relaxed'
                    }
                  >
                    <p className="mb-1 font-mono text-[10px] uppercase text-[#A1A1AA]">
                      {msg.role === 'user' ? 'You' : 'PropPilot AI'}
                    </p>
                    {msg.content}
                  </div>
                ))
              )}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
                  Analyzing account compliance and PostgreSQL journal entries...
                </div>
              )}
            </div>

            {error && <Alert variant="danger">{error}</Alert>}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex gap-2"
            >
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about your drawdown model, emotional patterns, or safe daily risk..."
                disabled={loading}
              />
              <Button type="submit" disabled={loading || !input.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
