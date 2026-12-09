'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BookOpen,
  Bot,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Compass,
  CreditCard,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { PropPilotLogo } from '@/components/brand/proppilot-logo';
import { ActiveAccountProvider, useActiveAccount } from '@/components/accounts/active-account-context';
import { ConnectAccountModal } from '@/components/accounts/connect-account-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToastProvider } from '@/components/ui/toast';
import { cn, formatCurrency } from '@/lib/utils';
import type { PlanTier, Profile, PropFirmConfig, Subscription, TradingAccount } from '@/types/database';

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Command Center', shortLabel: 'Home', icon: LayoutDashboard },
  { href: '/dashboard/accounts', label: 'Prop Rule Tracker', shortLabel: 'Rules', icon: Shield },
  { href: '/dashboard/calculator', label: 'Risk Calculator', shortLabel: 'Risk', icon: Calculator },
  { href: '/dashboard/journal', label: 'Trading Journal', shortLabel: 'Journal', icon: BookOpen },
  { href: '/dashboard/payouts', label: 'Payout Ledger', shortLabel: 'Payouts', icon: Landmark },
  { href: '/dashboard/firms', label: 'Prop Firms Hub', shortLabel: 'Firms', icon: Compass },
  { href: '/dashboard/assistant', label: 'AI Risk Co-Pilot', shortLabel: 'AI', icon: Bot },
  { href: '/dashboard/billing', label: 'Billing & UPI', shortLabel: 'Billing', icon: CreditCard },
  { href: '/dashboard/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
  { href: '/dashboard/admin', label: 'Admin Desk', shortLabel: 'Admin', icon: ShieldCheck, adminOnly: true },
];

function HeaderAccountControls() {
  const { accounts, activeAccountId, setActiveAccountId, openConnectModal } = useActiveAccount();

  return (
    <div className="flex items-center gap-2">
      {accounts.length > 0 && (
        <div className="hidden md:block w-56">
          <Select
            value={activeAccountId}
            onValueChange={(val) => {
              if (val === '__connect_new__') {
                openConnectModal('challenge');
                return;
              }
              setActiveAccountId(val);
            }}
          >
            <SelectTrigger className="h-8 text-xs font-mono">
              <SelectValue placeholder="Active account" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.is_demo ? '[DEMO] ' : ''}
                  {a.name} ({formatCurrency(Number(a.current_balance), 'USD', 0)})
                </SelectItem>
              ))}
              <SelectItem value="__connect_new__" className="text-[#10B981] font-semibold">
                + Connect Trading Account
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      <Button size="sm" onClick={() => openConnectModal('challenge')} className="h-8 text-xs">
        <Plus className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Connect Trading Account</span>
        <span className="sm:hidden">Connect</span>
      </Button>
    </div>
  );
}

export function DashboardShell({
  profile,
  subscription,
  effectivePlan,
  email,
  accounts,
  firms,
  children,
}: {
  profile: Profile | null;
  subscription: Subscription | null;
  effectivePlan: PlanTier;
  email: string;
  accounts: TradingAccount[];
  firms: PropFirmConfig[];
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <ActiveAccountProvider accounts={accounts} firms={firms} effectivePlan={effectivePlan}>
        <DashboardShellInner
          profile={profile}
          subscription={subscription}
          effectivePlan={effectivePlan}
          email={email}
        >
          {children}
        </DashboardShellInner>
        <ConnectAccountModal />
      </ActiveAccountProvider>
    </ToastProvider>
  );
}

function DashboardShellInner({
  profile,
  subscription,
  effectivePlan,
  email,
  children,
}: {
  profile: Profile | null;
  subscription: Subscription | null;
  effectivePlan: PlanTier;
  email: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isAdmin = profile?.role === 'admin';
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const planBadgeVariant =
    effectivePlan === 'premium'
      ? 'emerald'
      : effectivePlan === 'pro'
        ? 'amber'
        : 'muted';

  return (
    <div className="flex min-h-screen bg-[#09090B] text-[#FAFAFA]">
      {/* Desktop Collapsible Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 72 : 248 }}
        transition={{ duration: 0.2, ease: 'easeInOut' }}
        className="no-print hidden lg:flex flex-col border-r border-[#1F1F23] bg-[#0C0C0E] sticky top-0 h-screen shrink-0"
      >
        <div className="flex h-16 items-center justify-between border-b border-[#1F1F23] px-4">
          <Link href="/dashboard">
            <PropPilotLogo collapsed={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-md p-1.5 text-[#A1A1AA] hover:bg-[#1F1F23] hover:text-[#FAFAFA] cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/dashboard'
                ? pathname === '/dashboard'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-all',
                  active
                    ? 'bg-[#10B981]/12 text-[#10B981] border border-[#10B981]/25'
                    : 'text-[#A1A1AA] hover:bg-[#1F1F23]/60 hover:text-[#FAFAFA] border border-transparent'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#1F1F23] p-3 space-y-2">
          {!collapsed && (
            <div className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#A1A1AA]">Active Tier</span>
                <Badge variant={planBadgeVariant} className="uppercase font-mono">
                  {effectivePlan}
                </Badge>
              </div>
              {subscription?.status === 'pending_verification' && (
                <p className="mt-1 text-[10px] text-amber-400">
                  UPI UTR verification pending
                </p>
              )}
            </div>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
            className={cn('w-full justify-start text-[#A1A1AA] hover:text-[#EF4444]', collapsed && 'justify-center px-0')}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>}
          </Button>
        </div>
      </motion.aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-y-0 left-0 flex w-64 flex-col border-r border-[#1F1F23] bg-[#0C0C0E]"
            >
              <div className="flex h-16 items-center justify-between border-b border-[#1F1F23] px-4">
                <PropPilotLogo />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md p-1.5 text-[#A1A1AA] hover:bg-[#1F1F23]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 overflow-y-auto p-3">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/dashboard'
                      ? pathname === '/dashboard'
                      : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-all',
                        active
                          ? 'bg-[#10B981]/12 text-[#10B981] border border-[#10B981]/25'
                          : 'text-[#A1A1AA] hover:bg-[#1F1F23]/60 hover:text-[#FAFAFA]'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
              <div className="border-t border-[#1F1F23] p-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSignOut}
                  className="w-full justify-start text-[#EF4444]"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 pb-16 lg:pb-0">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#1F1F23] bg-[#09090B]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-[#1F1F23] bg-[#121215] p-2 text-[#A1A1AA] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs text-[#A1A1AA]">
                Terminal Session:{' '}
                <span className="font-mono text-[#FAFAFA]">
                  {profile?.display_name || email}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <HeaderAccountControls />
            {isAdmin && (
              <Link href="/dashboard/admin">
                <Badge variant="emerald" className="cursor-pointer">
                  ADMIN
                </Badge>
              </Link>
            )}
            <Link href="/dashboard/billing" className="hidden sm:inline-flex">
              <Badge variant={planBadgeVariant} className="uppercase font-mono cursor-pointer">
                {effectivePlan} PLAN
              </Badge>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="no-print fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-[#1F1F23] bg-[#0C0C0E]/95 backdrop-blur-md lg:hidden">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/dashboard'
              ? pathname === '/dashboard'
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium',
                active ? 'text-[#10B981]' : 'text-[#A1A1AA]'
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
