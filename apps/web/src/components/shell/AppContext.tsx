'use client';

import type { PublicUser, ReadingListItem, Usage } from '@tarot/shared';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface AppState {
  user: PublicUser | null;
  setUser: (u: PublicUser) => void;
  /** A visitor trying one reading without an account (no history, follow-ups, sharing or settings). */
  isGuest: boolean;
  history: ReadingListItem[] | null;
  refreshHistory: () => Promise<void>;
  removeFromHistory: (id: string) => void;
  showRules: boolean;
  setShowRules: (v: boolean) => void;
  /** Readings left today and whether the user's own key is active. */
  usage: Usage | null;
  refreshUsage: () => Promise<void>;
  showProfile: boolean;
  setShowProfile: (v: boolean) => void;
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
  const [usage, setUsage] = useState<Usage | null>(null);
  const [showProfile, setShowProfile] = useState(false);

  const refreshUsage = useCallback(async () => {
    setUsage(await api<Usage>('/readings/usage'));
  }, []);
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
    void refreshUsage();
  }, [refreshHistory, refreshUsage]);

  const removeFromHistory = useCallback(
    (id: string) => setHistory((h) => h?.filter((r) => r.id !== id) ?? null),
    [],
  );

  return (
    <Ctx.Provider value={{ user, setUser, isGuest: user?.role === 'GUEST', history, refreshHistory, removeFromHistory, showRules, setShowRules, resetKey, newReading, usage, refreshUsage, showProfile, setShowProfile }}>
      {children}
    </Ctx.Provider>
  );
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}
