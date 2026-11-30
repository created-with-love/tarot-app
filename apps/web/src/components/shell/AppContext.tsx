'use client';

import type { PublicUser, ReadingListItem } from '@tarot/shared';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface AppState {
  user: PublicUser | null;
  setUser: (u: PublicUser) => void;
  history: ReadingListItem[] | null;
  refreshHistory: () => Promise<void>;
  removeFromHistory: (id: string) => void;
  showRules: boolean;
  setShowRules: (v: boolean) => void;
  /** Changes on every "new reading" so the Oracle remounts fresh. */
  resetKey: number;
  newReading: () => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [history, setHistory] = useState<ReadingListItem[] | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const router = useRouter();

  const newReading = useCallback(() => {
    setResetKey((k) => k + 1);
    router.push('/');
  }, [router]);

  const refreshHistory = useCallback(async () => {
    setHistory(await api<ReadingListItem[]>('/readings'));
  }, []);

  useEffect(() => {
    void api<PublicUser>('/users/me').then((u) => {
      setUser(u);
      if (!u.onboarded) setShowRules(true);
    });
    void refreshHistory();
  }, [refreshHistory]);

  const removeFromHistory = useCallback(
    (id: string) => setHistory((h) => h?.filter((r) => r.id !== id) ?? null),
    [],
  );

  return (
    <Ctx.Provider value={{ user, setUser, history, refreshHistory, removeFromHistory, showRules, setShowRules, resetKey, newReading }}>
      {children}
    </Ctx.Provider>
  );
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}
