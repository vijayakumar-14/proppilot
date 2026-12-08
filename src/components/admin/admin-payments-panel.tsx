'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { UpiPayment } from '@/types/database';

export function AdminPaymentsPanel({ initialPayments }: { initialPayments: UpiPayment[] }) {
  const router = useRouter();
  const [payments, setPayments] = useState<UpiPayment[]>(initialPayments);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleReview(paymentId: string, action: 'approve' | 'reject') {
    setError(null);
    setProcessingId(paymentId);
    try {
      const res = await fetch('/api/admin/upi-payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_id: paymentId, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to review payment');
        return;
      }

      setPayments((prev) =>
        prev.map((p) => (p.id === paymentId ? (data.payment as UpiPayment) : p))
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setProcessingId(null);
    }
  }

  const pendingCount = payments.filter((p) => p.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#10B981]" />
            Admin Payment Verification Desk
          </h1>
          <p className="text-xs text-[#A1A1AA]">
            Verify 12-digit UPI UTR references received at <code>maathesh10022008@okaxis</code>.
          </p>
        </div>
        <Badge variant={pendingCount > 0 ? 'amber' : 'emerald'} className="font-mono">
          {pendingCount} Pending Verification
        </Badge>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle>UPI Payment Queue</CardTitle>
          <CardDescription>
            Approving a UTR activates the user&apos;s Pro or Premium subscription for 30 days.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {payments.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#A1A1AA]">
              No UPI payment submissions in the queue yet.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F1F23] text-[11px] uppercase text-[#A1A1AA]">
                <tr>
                  <th className="py-2.5 pr-3">Submitted</th>
                  <th className="py-2.5 pr-3">User Email</th>
                  <th className="py-2.5 pr-3">Plan</th>
                  <th className="py-2.5 pr-3">Amount</th>
                  <th className="py-2.5 pr-3">12-Digit UTR</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F1F23]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono text-[#A1A1AA]">
                      {new Date(p.submitted_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3">{p.user_email}</td>
                    <td className="py-2.5 pr-3 uppercase font-mono">{p.plan}</td>
                    <td className="py-2.5 pr-3 font-mono">₹{p.amount_inr}</td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#FAFAFA]">
                      {p.utr_number}
                    </td>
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
                    <td className="py-2.5 pl-3 text-right">
                      {p.status === 'pending' ? (
                        <div className="inline-flex items-center gap-2">
                          <Button
                            size="sm"
                            onClick={() => handleReview(p.id, 'approve')}
                            disabled={processingId === p.id}
                          >
                            {processingId === p.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleReview(p.id, 'reject')}
                            disabled={processingId === p.id}
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] text-[#A1A1AA]">
                          {p.reviewed_at ? new Date(p.reviewed_at).toLocaleDateString() : 'Reviewed'}
                        </span>
                      )}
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
