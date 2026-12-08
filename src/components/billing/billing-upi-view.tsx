'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  PAYEE_UPI_ID,
  PLAN_DEFINITIONS,
  getUpiDeepLink,
} from '@/lib/subscriptions';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PlanTier, Subscription, UpiPayment } from '@/types/database';

export function BillingUpiView({
  subscription,
  effectivePlan,
  payments,
}: {
  subscription: Subscription | null;
  effectivePlan: PlanTier;
  payments: UpiPayment[];
}) {
  const router = useRouter();
  const [selectedPlan, setSelectedPlan] = useState<'pro' | 'premium'>('pro');
  const [utr, setUtr] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const deepLink = getUpiDeepLink(selectedPlan);
  const selectedDef = PLAN_DEFINITIONS[selectedPlan];

  async function handleCopyUpi() {
    await navigator.clipboard.writeText(PAYEE_UPI_ID);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleSubmitUtr(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!/^[0-9]{12}$/.test(utr.trim())) {
      setError('Enter an exact 12-digit numeric UTR / UPI Reference ID.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/upi/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: selectedPlan,
          utr_number: utr.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to submit UTR');
        return;
      }

      setSuccess(
        `UTR ${utr.trim()} submitted for ${selectedDef.name} (₹${selectedDef.priceInr}). Your plan will activate once verified in the Admin Desk.`
      );
      setUtr('');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Subscription &amp; Direct UPI</h1>
          <p className="text-xs text-[#A1A1AA]">
            Zero payment-gateway fees. Pay directly via UPI ID{' '}
            <code className="font-mono text-[#10B981]">{PAYEE_UPI_ID}</code> and submit your 12-digit UTR.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="emerald" className="uppercase font-mono">
            Active: {effectivePlan}
          </Badge>
          {subscription?.valid_until && effectivePlan !== 'free' && (
            <Badge variant="muted" className="font-mono">
              Valid until {new Date(subscription.valid_until).toLocaleDateString()}
            </Badge>
          )}
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        {(['free', 'pro', 'premium'] as const).map((tier) => {
          const def = PLAN_DEFINITIONS[tier];
          const isCurrent = effectivePlan === tier;
          const isSelected = selectedPlan === tier;

          return (
            <Card
              key={tier}
              className={
                isSelected
                  ? 'border-[#10B981] bg-[#121215]'
                  : 'border-[#1F1F23] bg-[#121215]'
              }
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{def.name}</CardTitle>
                  {isCurrent && <Badge variant="emerald">Current Plan</Badge>}
                </div>
                <CardDescription>{def.tagline}</CardDescription>
                <div className="pt-2 flex items-baseline gap-1 font-mono">
                  <span className="text-3xl font-bold tabular-nums">₹{def.priceInr}</span>
                  <span className="text-xs text-[#A1A1AA]">/month</span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-xs text-[#D4D4D8]">
                  {def.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {tier !== 'free' && (
                  <Button
                    className="w-full"
                    variant={isSelected ? 'default' : 'outline'}
                    onClick={() => setSelectedPlan(tier)}
                  >
                    {isSelected ? `Selected: ${def.name} (₹${def.priceInr})` : `Select ${def.name}`}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Direct UPI Checkout + UTR Verification Form */}
      <Card className="border-[#10B981]/30 bg-[#121215]">
        <CardHeader className="border-b border-[#1F1F23]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <QrCode className="h-4 w-4 text-[#10B981]" />
                Direct UPI Payment — {selectedDef.name} (₹{selectedDef.priceInr}/month)
              </CardTitle>
              <CardDescription>
                Scan QR on desktop or tap Pay via UPI App on mobile (GPay, PhonePe, Paytm, BHIM)
              </CardDescription>
            </div>
            <Badge variant="emerald" className="font-mono">
              {PAYEE_UPI_ID}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="pt-6 grid gap-6 lg:grid-cols-12 items-start">
          {/* QR & Deep Link */}
          <div className="lg:col-span-5 flex flex-col items-center rounded-xl border border-[#1F1F23] bg-[#09090B] p-5 text-center space-y-4">
            <div className="rounded-xl bg-white p-3">
              <QRCodeSVG value={deepLink} size={172} level="M" />
            </div>

            <div className="space-y-1">
              <p className="font-mono text-sm font-semibold text-[#FAFAFA]">
                Pay ₹{selectedDef.priceInr} to PropPilot
              </p>
              <p className="font-mono text-xs text-[#A1A1AA]">{PAYEE_UPI_ID}</p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 w-full">
              <Button asChild className="flex-1 min-w-[160px]">
                <a href={deepLink}>
                  <Smartphone className="h-4 w-4" /> Pay via UPI App
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
              <Button type="button" variant="outline" onClick={handleCopyUpi}>
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[#10B981]" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" /> Copy UPI ID
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* 12-Digit UTR Submission */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-4 space-y-2 text-xs text-[#A1A1AA]">
              <p className="font-semibold text-[#FAFAFA] flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                How Instant Manual UPI Verification Works
              </p>
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  Complete your ₹{selectedDef.priceInr} payment to{' '}
                  <code className="text-[#10B981]">{PAYEE_UPI_ID}</code> via any UPI app.
                </li>
                <li>
                  Copy the <strong>12-digit UTR / UPI Transaction Reference ID</strong> from your
                  payment receipt.
                </li>
                <li>
                  Submit the UTR below. Our admin desk verifies and activates your{' '}
                  <strong>{selectedDef.name}</strong> tier for 30 days.
                </li>
              </ol>
            </div>

            {error && <Alert variant="danger">{error}</Alert>}
            {success && <Alert variant="emerald">{success}</Alert>}

            <form onSubmit={handleSubmitUtr} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="utrInput">12-Digit UTR / UPI Transaction Reference ID</Label>
                <Input
                  id="utrInput"
                  required
                  maxLength={12}
                  pattern="[0-9]{12}"
                  value={utr}
                  onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="e.g. 432198765432"
                  className="font-mono text-base tracking-widest"
                />
              </div>

              <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Submitting UTR...
                  </>
                ) : (
                  `Submit UTR for ${selectedDef.name} (₹${selectedDef.priceInr})`
                )}
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>

      {/* User's UPI Payment History */}
      <Card>
        <CardHeader>
          <CardTitle>Your UPI Payment Submissions</CardTitle>
          <CardDescription>Status updates automatically when reviewed by Admin</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {payments.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#A1A1AA]">
              No UPI UTR submissions recorded yet.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F1F23] text-[11px] uppercase text-[#A1A1AA]">
                <tr>
                  <th className="py-2 pr-3">Submitted</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">UTR Reference</th>
                  <th className="py-2 pr-3">Payee UPI</th>
                  <th className="py-2 pr-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F1F23]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono text-[#A1A1AA]">
                      {new Date(p.submitted_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 uppercase font-mono">{p.plan}</td>
                    <td className="py-2.5 pr-3 font-mono">₹{p.amount_inr}</td>
                    <td className="py-2.5 pr-3 font-mono">{p.utr_number}</td>
                    <td className="py-2.5 pr-3 font-mono text-[#A1A1AA]">{p.payee_upi_id}</td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={
                          p.status === 'approved'
                            ? 'emerald'
                            : p.status === 'rejected'
                              ? 'danger'
                              : 'amber'
                        }
                        className="uppercase"
                      >
                        {p.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
