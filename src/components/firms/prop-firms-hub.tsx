'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarCheck,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { PropFirmConfig } from '@/types/database';

export function PropFirmsHub({
  firms,
  isAdmin,
}: {
  firms: PropFirmConfig[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [ddFilter, setDdFilter] = useState<'all' | 'static' | 'trailing'>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');

  // Admin editor dialog
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [firmName, setFirmName] = useState('');
  const [profitTargets, setProfitTargets] = useState('Phase 1: 8% | Phase 2: 5%');
  const [dailyDd, setDailyDd] = useState('5');
  const [maxDd, setMaxDd] = useState('10');
  const [ddType, setDdType] = useState<'static' | 'trailing'>('static');
  const [consistencyReq, setConsistencyReq] = useState('');
  const [payoutSchedule, setPayoutSchedule] = useState('');
  const [platformsCsv, setPlatformsCsv] = useState('MT5, cTrader');
  const [sizesCsv, setSizesCsv] = useState('10000, 25000, 50000, 100000');
  const [pricesJson, setPricesJson] = useState('{"10000": 99, "100000": 499}');
  const [lastVerified, setLastVerified] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredFirms = useMemo(() => {
    return firms.filter((firm) => {
      if (search && !firm.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (ddFilter !== 'all' && firm.drawdown_type !== ddFilter) return false;
      if (platformFilter !== 'all' && !firm.platforms?.includes(platformFilter)) return false;
      return true;
    });
  }, [firms, search, ddFilter, platformFilter]);

  function openNewFirm() {
    setEditingId(null);
    setFirmName('');
    setProfitTargets('Phase 1: 8% | Phase 2: 5%');
    setDailyDd('5');
    setMaxDd('10');
    setDdType('static');
    setConsistencyReq('No strict daily cap; minimum 4 trading days.');
    setPayoutSchedule('Bi-weekly payouts, 80% split.');
    setPlatformsCsv('MT5, cTrader');
    setSizesCsv('10000, 25000, 50000, 100000');
    setPricesJson('{"10000": 99, "25000": 199, "50000": 299, "100000": 499}');
    setLastVerified(new Date().toISOString().slice(0, 10));
    setError(null);
    setEditorOpen(true);
  }

  function openEditFirm(firm: PropFirmConfig) {
    setEditingId(firm.id);
    setFirmName(firm.name);
    setProfitTargets(firm.profit_targets);
    setDailyDd(String(firm.daily_drawdown));
    setMaxDd(String(firm.max_drawdown));
    setDdType(firm.drawdown_type);
    setConsistencyReq(firm.consistency_requirements);
    setPayoutSchedule(firm.payout_schedule);
    setPlatformsCsv(firm.platforms.join(', '));
    setSizesCsv(firm.account_sizes.join(', '));
    setPricesJson(JSON.stringify(firm.challenge_prices));
    setLastVerified(firm.last_verified);
    setError(null);
    setEditorOpen(true);
  }

  async function handleSaveFirm(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    let parsedPrices: Record<string, number> = {};
    try {
      parsedPrices = JSON.parse(pricesJson);
    } catch {
      setError('Challenge prices must be valid JSON (e.g. {"10000": 99}).');
      return;
    }

    const sizes = sizesCsv
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const platforms = platformsCsv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const res = await fetch('/api/admin/prop-firms', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          name: firmName,
          challenge_prices: parsedPrices,
          account_sizes: sizes,
          profit_targets: profitTargets,
          daily_drawdown: Number(dailyDd),
          max_drawdown: Number(maxDd),
          drawdown_type: ddType,
          consistency_requirements: consistencyReq,
          payout_schedule: payoutSchedule,
          platforms,
          last_verified: lastVerified,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to save prop firm config');
        return;
      }
      setEditorOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Prop Firm Comparison Hub</h1>
          <p className="text-xs text-[#A1A1AA]">
            Verified rules, drawdown models, payout cycles, and supported execution platforms.
          </p>
        </div>

        {isAdmin && (
          <Button size="sm" onClick={openNewFirm}>
            <Plus className="h-4 w-4" /> Admin: Add Prop Firm
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-4 grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#71717A]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search firm name..."
              className="pl-9"
            />
          </div>

          <Select
            value={ddFilter}
            onValueChange={(v) => setDdFilter(v as 'all' | 'static' | 'trailing')}
          >
            <SelectTrigger>
              <SelectValue placeholder="Drawdown Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Drawdown Types</SelectItem>
              <SelectItem value="static">Static Drawdown</SelectItem>
              <SelectItem value="trailing">Trailing Drawdown</SelectItem>
            </SelectContent>
          </Select>

          <Select value={platformFilter} onValueChange={setPlatformFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Platform" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Platforms</SelectItem>
              <SelectItem value="MT4">MT4</SelectItem>
              <SelectItem value="MT5">MT5</SelectItem>
              <SelectItem value="cTrader">cTrader</SelectItem>
              <SelectItem value="Match-Trader">Match-Trader</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Firm Cards */}
      {filteredFirms.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-xs text-[#A1A1AA]">
            No prop firms match your filters (ensure <code>supabase/schema.sql</code> seed data has been run).
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredFirms.map((firm) => {
            const prices = Object.entries(firm.challenge_prices ?? {});
            return (
              <Card key={firm.id} className="border-[#1F1F23] bg-[#121215]">
                <CardHeader className="border-b border-[#1F1F23]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-lg">{firm.name}</CardTitle>
                        <Badge
                          variant={firm.drawdown_type === 'static' ? 'emerald' : 'amber'}
                          className="uppercase font-mono"
                        >
                          {firm.drawdown_type}
                        </Badge>
                      </div>
                      <CardDescription className="mt-1">{firm.profit_targets}</CardDescription>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge variant="muted" className="font-mono text-[10px]">
                        <CalendarCheck className="h-3 w-3 text-[#10B981]" />
                        Verified {firm.last_verified}
                      </Badge>
                      {isAdmin && (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => openEditFirm(firm)}
                          title="Edit firm rules"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                    <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                      <span className="font-sans text-[11px] text-[#A1A1AA]">Daily Drawdown</span>
                      <p className="mt-0.5 text-base font-semibold text-[#FAFAFA]">
                        {Number(firm.daily_drawdown)}%
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                      <span className="font-sans text-[11px] text-[#A1A1AA]">Max Drawdown</span>
                      <p className="mt-0.5 text-base font-semibold text-[#FAFAFA]">
                        {Number(firm.max_drawdown)}%
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-[#A1A1AA]">
                      Account Sizes &amp; Challenge Fees
                    </p>
                    <div className="flex flex-wrap gap-1.5 font-mono tabular-nums">
                      {prices.map(([size, fee]) => (
                        <span
                          key={size}
                          className="rounded-md border border-[#1F1F23] bg-[#09090B] px-2 py-1 text-[11px]"
                        >
                          {formatCurrency(Number(size), 'USD', 0)} →{' '}
                          <span className="text-[#10B981]">${fee}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-[#1F1F23] pt-3">
                    <div>
                      <span className="text-[#A1A1AA]">Consistency: </span>
                      <span className="text-[#E4E4E7]">{firm.consistency_requirements}</span>
                    </div>
                    <div>
                      <span className="text-[#A1A1AA]">Payout Schedule: </span>
                      <span className="text-[#E4E4E7]">{firm.payout_schedule}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[#A1A1AA] mr-1">Platforms:</span>
                      {firm.platforms.map((plat) => (
                        <Badge key={plat} variant="default" className="font-mono text-[10px]">
                          <CheckCircle2 className="h-2.5 w-2.5 text-[#10B981]" /> {plat}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Admin Editor Modal */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#10B981]" />
              {editingId ? 'Update Verified Prop Firm Rules' : 'Add Prop Firm Config'}
            </DialogTitle>
            <DialogDescription>
              Admin-only editor persisted to <code>prop_firm_configs</code>.
            </DialogDescription>
          </DialogHeader>

          {error && <Alert variant="danger">{error}</Alert>}

          <form onSubmit={handleSaveFirm} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Firm Name</Label>
                <Input value={firmName} onChange={(e) => setFirmName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Last Verified Date</Label>
                <Input
                  type="date"
                  value={lastVerified}
                  onChange={(e) => setLastVerified(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Daily DD (%)</Label>
                <Input type="number" step="0.1" value={dailyDd} onChange={(e) => setDailyDd(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Max DD (%)</Label>
                <Input type="number" step="0.1" value={maxDd} onChange={(e) => setMaxDd(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>DD Type</Label>
                <Select value={ddType} onValueChange={(v) => setDdType(v as 'static' | 'trailing')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="static">Static</SelectItem>
                    <SelectItem value="trailing">Trailing</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Profit Targets Summary</Label>
              <Input value={profitTargets} onChange={(e) => setProfitTargets(e.target.value)} required />
            </div>

            <div className="space-y-1">
              <Label>Consistency Requirements</Label>
              <Input value={consistencyReq} onChange={(e) => setConsistencyReq(e.target.value)} required />
            </div>

            <div className="space-y-1">
              <Label>Payout Schedule</Label>
              <Input value={payoutSchedule} onChange={(e) => setPayoutSchedule(e.target.value)} required />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Account Sizes (comma-separated)</Label>
                <Input value={sizesCsv} onChange={(e) => setSizesCsv(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Platforms (comma-separated)</Label>
                <Input value={platformsCsv} onChange={(e) => setPlatformsCsv(e.target.value)} required />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Challenge Prices JSON</Label>
              <Input value={pricesJson} onChange={(e) => setPricesJson(e.target.value)} className="font-mono text-xs" required />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Verified Firm'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
