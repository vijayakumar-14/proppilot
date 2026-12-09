'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { PlanTier, PropFirmConfig, TradingAccount } from '@/types/database';

export type ConnectTab = 'challenge' | 'statement' | 'broker';

interface ActiveAccountContextValue {
  accounts: TradingAccount[];
  firms: PropFirmConfig[];
  effectivePlan: PlanTier;
  activeAccountId: string;
  activeAccount: TradingAccount | null;
  setActiveAccountId: (id: string) => void;
  connectOpen: boolean;
  connectTab: ConnectTab;
  openConnectModal: (tab?: ConnectTab) => void;
  setConnectOpen: (open: boolean) => void;
  setConnectTab: (tab: ConnectTab) => void;
}

const ActiveAccountContext = createContext<ActiveAccountContextValue | null>(null);

const STORAGE_KEY = 'proppilot_active_account_id';

export function ActiveAccountProvider({
  accounts,
  firms,
  effectivePlan,
  children,
}: {
  accounts: TradingAccount[];
  firms: PropFirmConfig[];
  effectivePlan: PlanTier;
  children: React.ReactNode;
}) {
  const [selectedId, setSelectedId] = useState<string>(accounts[0]?.id ?? '');
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectTab, setConnectTab] = useState<ConnectTab>('challenge');

  // Restore saved active account ID on mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && accounts.some((a) => a.id === saved)) {
        setSelectedId(saved);
      } else if (accounts[0]?.id) {
        setSelectedId(accounts[0].id);
      }
    } catch {
      // Ignore storage failures
    }
  }, [accounts]);

  const setActiveAccountId = useCallback((id: string) => {
    setSelectedId(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Ignore storage failures
    }
  }, []);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === selectedId) ?? accounts[0] ?? null,
    [accounts, selectedId]
  );

  const openConnectModal = useCallback((tab: ConnectTab = 'challenge') => {
    setConnectTab(tab);
    setConnectOpen(true);
  }, []);

  const value = useMemo<ActiveAccountContextValue>(
    () => ({
      accounts,
      firms,
      effectivePlan,
      activeAccountId: activeAccount?.id ?? '',
      activeAccount,
      setActiveAccountId,
      connectOpen,
      connectTab,
      openConnectModal,
      setConnectOpen,
      setConnectTab,
    }),
    [
      accounts,
      firms,
      effectivePlan,
      activeAccount,
      setActiveAccountId,
      connectOpen,
      connectTab,
      openConnectModal,
    ]
  );

  return (
    <ActiveAccountContext.Provider value={value}>
      {children}
    </ActiveAccountContext.Provider>
  );
}

export function useActiveAccount() {
  const ctx = useContext(ActiveAccountContext);
  if (!ctx) {
    throw new Error('useActiveAccount must be used inside ActiveAccountProvider');
  }
  return ctx;
}
