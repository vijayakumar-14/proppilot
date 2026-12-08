import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bot,
  Calculator,
  CheckCircle2,
  Compass,
  FileText,
  Landmark,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { PropPilotLogo } from '@/components/brand/proppilot-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PLAN_DEFINITIONS } from '@/lib/subscriptions';

const FEATURES = [
  {
    icon: ShieldAlert,
    title: 'Prop Firm Rule & Drawdown Engine',
    description:
      'Real-time distance-to-breach across Static, Trailing EOD, and Trailing Intraday drawdown models, plus best-day consistency tracking.',
  },
  {
    icon: Calculator,
    title: 'Institutional Risk & Lot Calculator',
    description:
      'Exact Standard, Mini, and Micro lot sizing across Forex, Gold, Indices, and Crypto with broker contract specs and daily drawdown guards.',
  },
  {
    icon: FileText,
    title: 'Journal & Chart Screenshot Vault',
    description:
      'Log BUY/SELL executions, track emotional states (Calm, FOMO, Revenge), upload chart screenshots to Supabase Storage, and measure profit factor.',
  },
  {
    icon: Landmark,
    title: 'Payout Estimator & INR Ledger',
    description:
      'Separate estimated profit split projections from confirmed payout eligibility, with live USD-to-INR conversion and withdrawal logs.',
  },
  {
    icon: Compass,
    title: 'Verified Prop Firm Directory',
    description:
      'Filterable side-by-side comparison of FTMO, FundingPips, The5ers, FundedNext, and Alpha Capital with last-verified dates.',
  },
  {
    icon: Bot,
    title: 'Gemini AI Risk Co-Pilot',
    description:
      'Context-aware AI audits your PostgreSQL journal for emotional tilt and over-leveraging without ever generating buy/sell signals.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA]">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[#1F1F23] bg-[#09090B]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="PropPilot Home">
            <PropPilotLogo />
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-[#A1A1AA] md:flex">
            <a href="#features" className="hover:text-[#FAFAFA] transition-colors">
              Command Modules
            </a>
            <a href="#pricing" className="hover:text-[#FAFAFA] transition-colors">
              Pricing (Direct UPI)
            </a>
            <Link href="/dashboard/firms" className="hover:text-[#FAFAFA] transition-colors">
              Prop Firms
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Sign In</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/register">
                Launch Terminal <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-[#1F1F23]">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 0%, rgba(16, 185, 129, 0.16), transparent 55%)',
          }}
        />
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-6">
              <Badge variant="emerald" className="px-3 py-1 text-xs">
                <Activity className="h-3.5 w-3.5" />
                Institutional Prop Firm Risk & Compliance OS
              </Badge>

              <h1 className="text-4xl font-semibold tracking-tight text-[#FAFAFA] sm:text-5xl lg:text-6xl leading-[1.08]">
                Pass Prop Challenges With{' '}
                <span className="text-[#10B981]">Mathematical Discipline.</span>
              </h1>

              <p className="max-w-2xl text-base text-[#A1A1AA] leading-relaxed">
                PropPilot unifies precision lot-size calculation, real-time static &amp; trailing
                drawdown protection, execution journaling, payout modeling, and AI behavioral risk
                diagnostics inside one institutional dark-mode workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button size="lg" asChild>
                  <Link href="/register">
                    Start Free Account <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/login">Sign In to Terminal</Link>
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-[#1F1F23] pt-6 max-w-lg">
                <div>
                  <p className="font-mono text-lg font-semibold text-[#FAFAFA] tabular-nums">
                    Static &amp; EOD
                  </p>
                  <p className="text-xs text-[#A1A1AA]">Drawdown Engines</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-semibold text-[#10B981] tabular-nums">
                    0% Gateway Fee
                  </p>
                  <p className="text-xs text-[#A1A1AA]">Direct UPI Billing</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-semibold text-[#FAFAFA] tabular-nums">
                    USD → INR
                  </p>
                  <p className="text-xs text-[#A1A1AA]">Payout Ledger</p>
                </div>
              </div>
            </div>

            {/* Institutional Terminal Preview Card */}
            <div className="lg:col-span-5">
              <Card className="border-[#1F1F23] bg-[#121215]/95 shadow-2xl">
                <CardHeader className="border-b border-[#1F1F23] pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                      <CardTitle className="font-mono text-xs uppercase tracking-wider text-[#A1A1AA]">
                        Risk Telemetry Preview
                      </CardTitle>
                    </div>
                    <Badge variant="emerald">RULE COMPLIANT</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 pt-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                      <span className="text-[11px] text-[#A1A1AA]">Sample Equity</span>
                      <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#FAFAFA]">
                        $104,850.00
                      </p>
                      <span className="font-mono text-[11px] text-[#10B981]">+4.85% Gain</span>
                    </div>
                    <div className="rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                      <span className="text-[11px] text-[#A1A1AA]">Daily DD Buffer</span>
                      <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#10B981]">
                        $5,205.00
                      </p>
                      <span className="font-mono text-[11px] text-[#A1A1AA]">100% Safe</span>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#A1A1AA]">Profit Target (10%)</span>
                      <span className="font-mono text-[#FAFAFA] tabular-nums">$4,850 / $10,000</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#1F1F23]">
                      <div className="h-full w-[48.5%] rounded-full bg-[#10B981]" />
                    </div>
                  </div>

                  <div className="space-y-2 rounded-lg border border-[#1F1F23] bg-[#09090B] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#A1A1AA]">XAUUSD Sizing Guard (1.0% Risk)</span>
                      <span className="font-mono text-[#10B981] tabular-nums">1.00 Std Lot</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] font-mono">
                      <span>SL: 10.00 pts</span>
                      <span>Risk: $1,048.50</span>
                      <span>R:R 1:2.50</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <Badge variant="muted">Core Modules</Badge>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
            Every Risk Control Required by Funded Traders
          </h2>
          <p className="mt-2 text-sm text-[#A1A1AA]">
            Zero fake metrics. Your dashboard starts clean and connects directly to PostgreSQL with
            an optional one-click labeled Demo Account.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card
                key={feature.title}
                className="border-[#1F1F23] bg-[#121215] hover:border-[#2E2E35] transition-colors"
              >
                <CardHeader>
                  <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg border border-[#1F1F23] bg-[#09090B] text-[#10B981]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <CardTitle>{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs leading-relaxed text-[#A1A1AA]">{feature.description}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-[#1F1F23] bg-[#0C0C0E]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Badge variant="emerald">Direct UPI Billing</Badge>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                Transparent Plans in INR
              </h2>
              <p className="mt-2 text-sm text-[#A1A1AA]">
                Pay directly via GPay, PhonePe, Paytm, or BHIM QR with 12-digit UTR verification.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs text-[#A1A1AA]">
              <TrendingUp className="h-4 w-4 text-[#10B981]" />
              Zero hidden gateway surcharges
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {(['free', 'pro', 'premium'] as const).map((tier) => {
              const plan = PLAN_DEFINITIONS[tier];
              const isPopular = tier === 'pro';
              return (
                <Card
                  key={plan.id}
                  className={
                    isPopular
                      ? 'border-[#10B981]/50 bg-[#121215] shadow-lg shadow-[#10B981]/5'
                      : 'border-[#1F1F23] bg-[#121215]'
                  }
                >
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">{plan.name}</CardTitle>
                      {isPopular && <Badge variant="emerald">Most Popular</Badge>}
                    </div>
                    <p className="text-xs text-[#A1A1AA]">{plan.tagline}</p>
                    <div className="pt-3 flex items-baseline gap-1">
                      <span className="font-mono text-3xl font-semibold tabular-nums text-[#FAFAFA]">
                        ₹{plan.priceInr}
                      </span>
                      <span className="text-xs text-[#A1A1AA]">/month</span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <ul className="space-y-2.5 text-xs text-[#D4D4D8]">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                    <Button
                      className="w-full"
                      variant={isPopular ? 'default' : 'outline'}
                      asChild
                    >
                      <Link href={tier === 'free' ? '/register' : '/dashboard/billing'}>
                        {tier === 'free' ? 'Get Started Free' : `Upgrade to ${plan.name}`}
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="border-t border-[#1F1F23] py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#A1A1AA] sm:flex-row sm:px-6">
          <PropPilotLogo />
          <p>
            PropPilot is a risk-management and journaling platform. It does not provide financial
            advice or guaranteed trading signals.
          </p>
        </div>
      </footer>
    </div>
  );
}
