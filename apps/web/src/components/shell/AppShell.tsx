'use client';

import { Menu } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useEffect, useState } from 'react';
import { AppProvider, useApp } from './AppContext';
import { InviteDialog } from './InviteDialog';
import { Onboarding } from './Onboarding';
import { Sidebar } from './Sidebar';
import { useI18n } from '@/lib/i18n';

const KEY = 'sidebar-open';

function Shell({ children }: { children: React.ReactNode }) {
  const { showRules, setShowRules, showProfile: profile, setShowProfile: setProfile } = useApp();
  const { tr } = useI18n();
  const [open, setOpen] = useState(true);
  const [invite, setInvite] = useState(false);

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 767px)').matches;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {}
    setOpen(mobile ? false : saved !== '0');
  }, []);

  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(KEY, o ? '0' : '1');
      } catch {}
      return !o;
    });

  const closeOnMobile = () => {
    if (window.matchMedia('(max-width: 767px)').matches) setOpen(false);
  };

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar open={open} onToggle={toggle} onNavigate={closeOnMobile} onProfile={() => setProfile(true)} onInvite={() => setInvite(true)} />
      {open && <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <main className="relative flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-bg/85 px-3 py-2 backdrop-blur-md md:hidden">
          <button className="btn-ghost" onClick={() => setOpen(true)} aria-label={tr('Меню', 'Menu')}>
            <Menu size={20} />
          </button>
          <span className="font-display tracking-[0.2em] gold-text">{tr('АРКАНА', 'ARCANA')}</span>
        </div>
        {children}
      </main>

      <AnimatePresence>
        {(showRules || profile) && (
          <Onboarding
            profileOnly={profile}
            onClose={() => {
              setShowRules(false);
              setProfile(false);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{invite && <InviteDialog onClose={() => setInvite(false)} />}</AnimatePresence>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}
