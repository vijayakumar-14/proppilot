'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, Save, User } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { CurrencyCode } from '@/lib/finance/types';
import { PLAN_DEFINITIONS } from '@/lib/subscriptions';
import { profileUpdateSchema } from '@/lib/validation/schemas';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { PlanTier, Profile, Subscription } from '@/types/database';

export function SettingsView({
  userId,
  email,
  profile,
  subscription,
  effectivePlan,
}: {
  userId: string;
  email: string;
  profile: Profile | null;
  subscription: Subscription | null;
  effectivePlan: PlanTier;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(
    profile?.default_currency ?? 'USD'
  );
  const [defaultRiskPct, setDefaultRiskPct] = useState(
    String(profile?.default_risk_pct ?? 1.0)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    const parsed = profileUpdateSchema.safeParse({
      display_name: displayName,
      default_currency: defaultCurrency,
      default_risk_pct: Number(defaultRiskPct),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid profile settings');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: upErr } = await supabase
        .from('profiles')
        .update(parsed.data)
        .eq('id', userId);
      if (upErr) {
        setError(upErr.message);
        return;
      }
      setSaved(true);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Trader Profile &amp; Preferences</h1>
        <p className="text-xs text-[#A1A1AA]">
          Configure default risk parameters and view your active subscription status.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-4 w-4 text-[#10B981]" /> Account Settings
          </CardTitle>
          <CardDescription>Signed in as {email}</CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <Alert variant="danger" className="mb-4">
              {error}
            </Alert>
          )}
          {saved && (
            <Alert variant="emerald" className="mb-4">
              Profile preferences saved to PostgreSQL.
            </Alert>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sDisplayName">Display Name</Label>
              <Input
                id="sDisplayName"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Default Account Currency</Label>
                <Select
                  value={defaultCurrency}
                  onValueChange={(v) => setDefaultCurrency(v as CurrencyCode)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="INR">INR (₹)</SelectItem>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="GBP">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sRisk">Default Risk Per Trade (%)</Label>
                <Input
                  id="sRisk"
                  type="number"
                  step="0.1"
                  required
                  value={defaultRiskPct}
                  onChange={(e) => setDefaultRiskPct(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" /> Save Preferences
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Subscription Tier</CardTitle>
              <CardDescription>{PLAN_DEFINITIONS[effectivePlan].tagline}</CardDescription>
            </div>
            <Badge variant="emerald" className="uppercase font-mono">
              {effectivePlan}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs">
          <div className="space-y-1 text-[#A1A1AA]">
            <p>
              Status:{' '}
              <span className="font-mono text-[#FAFAFA] uppercase">
                {subscription?.status ?? 'active'}
              </span>
            </p>
            {subscription?.valid_until && (
              <p>
                Valid until:{' '}
                <span className="font-mono text-[#FAFAFA]">
                  {new Date(subscription.valid_until).toLocaleDateString()}
                </span>
              </p>
            )}
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/billing">Manage / Upgrade via Direct UPI</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
