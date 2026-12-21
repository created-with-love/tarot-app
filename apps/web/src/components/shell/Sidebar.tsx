'use client';

import type { ReadingListItem } from '@tarot/shared';
import clsx from 'clsx';
import { BookOpen, LogIn, LogOut, MailPlus, Settings, PanelLeftClose, PanelLeftOpen, Plus, Trash2, UserPlus, UserRound } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { api } from '@/lib/api';
import { useApp } from './AppContext';
import { useI18n } from '@/lib/i18n';

function groupByDate(items: ReadingListItem[], tr: (uk: string, en: string) => string) {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const t = startOfToday.getTime();
  // The id is the React key: keyed by the translated label, a language switch would
  // remount every group and AnimatePresence would animate them out and in again.
  const groups: [id: string, label: string, ReadingListItem[]][] = [
    ['today', tr('Сьогодні', 'Today'), []],
    ['yesterday', tr('Вчора', 'Yesterday'), []],
    ['week', tr('Цього тижня', 'This week'), []],
    ['earlier', tr('Раніше', 'Earlier'), []],
  ];
  for (const r of items) {
    const d = new Date(r.createdAt).getTime();
    const i = d >= t ? 0 : d >= t - 86_400_000 ? 1 : d >= t - 7 * 86_400_000 ? 2 : 3;
    groups[i][2].push(r);
  }
  return groups.filter(([, , list]) => list.length);
}

interface Props {
  open: boolean;
  onToggle: () => void;
  onNavigate: () => void;
  onProfile: () => void;
  onInvite: () => void;
}

export function Sidebar({ open, onToggle, onNavigate, onProfile, onInvite }: Props) {
  const { user, isGuest, history, removeFromHistory, setShowRules, newReading } = useApp();
  const { tr } = useI18n();
  const pathname = usePathname();
  const groups = useMemo(() => groupByDate(history ?? [], tr), [history, tr]);

  const remove = async (id: string) => {
    if (!confirm(tr('Видалити це гадання з історії?', 'Delete this reading from your history?'))) return;
    await api(`/readings/${id}`, { method: 'DELETE' });
    removeFromHistory(id);
    if (pathname === `/reading/${id}`) newReading();
  };

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  return (
    <aside
      className={clsx(
        'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-line bg-bg-2/95 backdrop-blur-xl transition-[width,transform] duration-300 ease-out md:static md:translate-x-0 md:bg-bg-2/60',
        open ? 'w-72 translate-x-0' : 'w-72 -translate-x-full md:w-16',
      )}
    >
      <div className={clsx('flex items-center gap-2 p-3', !open && 'md:flex-col')}>
        <button className="btn-ghost" onClick={onToggle} aria-label={open ? tr('Згорнути меню', 'Collapse menu') : tr('Розгорнути меню', 'Expand menu')}>
          {open ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
        </button>
        {open && <span className="font-display text-xl tracking-[0.2em] gold-text">{tr('АРКАНА', 'ARCANA')}</span>}
      </div>

      <div className={clsx('px-3', !open && 'md:px-2')}>
        <button
          onClick={() => {
            newReading();
            onNavigate();
          }}
          className={clsx(
            'flex w-full items-center gap-2 rounded-xl border border-gold/30 px-3 py-2 font-display tracking-wide text-gold-bright transition-colors hover:bg-gold/10',
            !open && 'md:justify-center md:px-0',
          )}
          title={tr('Нове гадання', 'New reading')}
        >
          <Plus size={18} />
          {open && tr('Нове гадання', 'New reading')}
        </button>
      </div>

      <nav className="mt-4 flex-1 overflow-y-auto px-2" aria-label={tr('Історія гадань', 'Reading history')}>
        <AnimatePresence initial={false}>
          {open &&
            groups.map(([id, label, items]) => (
              <motion.div key={id} className="mb-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="px-3 pb-1 font-display text-xs uppercase tracking-[0.18em] text-gold-dim">{label}</div>
                {items.map((r) => {
                  const active = pathname === `/reading/${r.id}`;
                  return (
                    <div
                      key={r.id}
                      className={clsx(
                        'group flex items-center rounded-lg transition-colors',
                        active ? 'bg-gold/10 text-gold-bright' : 'text-text/90 hover:bg-white/5',
                      )}
                    >
                      <Link
                        href={`/reading/${r.id}`}
                        onClick={onNavigate}
                        className="min-w-0 flex-1 truncate px-3 py-2 text-[15px]"
                        title={r.question}
                      >
                        {r.summary ?? r.question}
                      </Link>
                      <button
                        onClick={() => void remove(r.id)}
                        className="mr-1 rounded p-1 text-muted opacity-0 transition-opacity hover:text-danger focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60"
                        aria-label={tr('Видалити', 'Delete')}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </motion.div>
            ))}
        </AnimatePresence>
        {open && history?.length === 0 && (
          <p className="px-3 text-sm italic text-muted">{tr('Тут з’являться ваші гадання', 'Your readings will appear here')}</p>
        )}
      </nav>

      <div className={clsx('space-y-1 border-t border-line p-2', !open && 'md:flex md:flex-col md:items-center')}>
        <button className="btn-ghost w-full" onClick={() => setShowRules(true)} title={tr('Як питати карти', 'How to ask the cards')}>
          <BookOpen size={18} />
          {open && tr('Як питати карти', 'How to ask the cards')}
        </button>
        {user?.role === 'ADMIN' && (
          <button className="btn-ghost w-full" onClick={onInvite} title={tr('Запросити', 'Invite')}>
            <MailPlus size={18} />
            {open && tr('Запросити', 'Invite')}
          </button>
        )}
        {isGuest ? (
          <>
            {/* A guest has no settings or profile to manage: offer the account that keeps their reading instead. */}
            <Link href="/register?from=guest" onClick={onNavigate} className="btn-ghost w-full text-gold-bright" title={tr('Створити акаунт', 'Create an account')}>
              <UserPlus size={18} />
              {open && tr('Створити акаунт', 'Create an account')}
            </Link>
            <Link href="/login?from=guest" onClick={onNavigate} className="btn-ghost w-full" title={tr('Увійти', 'Sign in')}>
              <LogIn size={18} />
              {open && tr('Увійти', 'Sign in')}
            </Link>
          </>
        ) : (
          <>
            <Link
              href="/settings"
              onClick={onNavigate}
              className={clsx('btn-ghost w-full', pathname === '/settings' && 'text-gold-bright')}
              title={tr('Налаштування', 'Settings')}
            >
              <Settings size={18} />
              {open && tr('Налаштування', 'Settings')}
            </Link>
            <button className="btn-ghost w-full" onClick={onProfile} title={tr('Профіль', 'Profile')}>
              <UserRound size={18} />
              {open && <span className="truncate">{user?.name ?? tr('Профіль', 'Profile')}</span>}
            </button>
            <button className="btn-ghost w-full" onClick={() => void logout()} title={tr('Вийти', 'Sign out')}>
              <LogOut size={18} />
              {open && tr('Вийти', 'Sign out')}
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
