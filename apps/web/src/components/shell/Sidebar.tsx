'use client';

import type { ReadingListItem } from '@tarot/shared';
import clsx from 'clsx';
import { BookOpen, LogOut, MailPlus, Settings, PanelLeftClose, PanelLeftOpen, Plus, Trash2, UserRound } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { api } from '@/lib/api';
import { useApp } from './AppContext';

function groupByDate(items: ReadingListItem[]) {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const t = startOfToday.getTime();
  const groups: [string, ReadingListItem[]][] = [
    ['Сьогодні', []],
    ['Вчора', []],
    ['Цього тижня', []],
    ['Раніше', []],
  ];
  for (const r of items) {
    const d = new Date(r.createdAt).getTime();
    const i = d >= t ? 0 : d >= t - 86_400_000 ? 1 : d >= t - 7 * 86_400_000 ? 2 : 3;
    groups[i][1].push(r);
  }
  return groups.filter(([, list]) => list.length);
}

interface Props {
  open: boolean;
  onToggle: () => void;
  onNavigate: () => void;
  onProfile: () => void;
  onInvite: () => void;
}

export function Sidebar({ open, onToggle, onNavigate, onProfile, onInvite }: Props) {
  const { user, history, removeFromHistory, setShowRules, newReading } = useApp();
  const pathname = usePathname();
  const groups = useMemo(() => groupByDate(history ?? []), [history]);

  const remove = async (id: string) => {
    if (!confirm('Видалити це гадання з історії?')) return;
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
        <button className="btn-ghost" onClick={onToggle} aria-label={open ? 'Згорнути меню' : 'Розгорнути меню'}>
          {open ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
        </button>
        {open && <span className="font-display text-xl tracking-[0.2em] gold-text">АРКАНА</span>}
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
          title="Нове гадання"
        >
          <Plus size={18} />
          {open && 'Нове гадання'}
        </button>
      </div>

      <nav className="mt-4 flex-1 overflow-y-auto px-2" aria-label="Історія гадань">
        <AnimatePresence initial={false}>
          {open &&
            groups.map(([label, items]) => (
              <motion.div key={label} className="mb-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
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
                        aria-label="Видалити"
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
          <p className="px-3 text-sm italic text-muted">Тут з’являться ваші гадання</p>
        )}
      </nav>

      <div className={clsx('space-y-1 border-t border-line p-2', !open && 'md:flex md:flex-col md:items-center')}>
        <button className="btn-ghost w-full" onClick={() => setShowRules(true)} title="Як питати карти">
          <BookOpen size={18} />
          {open && 'Як питати карти'}
        </button>
        {user?.role === 'ADMIN' && (
          <button className="btn-ghost w-full" onClick={onInvite} title="Запросити">
            <MailPlus size={18} />
            {open && 'Запросити'}
          </button>
        )}
        <Link
          href="/settings"
          onClick={onNavigate}
          className={clsx('btn-ghost w-full', pathname === '/settings' && 'text-gold-bright')}
          title="Налаштування"
        >
          <Settings size={18} />
          {open && 'Налаштування'}
        </Link>
        <button className="btn-ghost w-full" onClick={onProfile} title="Профіль">
          <UserRound size={18} />
          {open && <span className="truncate">{user?.name ?? 'Профіль'}</span>}
        </button>
        <button className="btn-ghost w-full" onClick={() => void logout()} title="Вийти">
          <LogOut size={18} />
          {open && 'Вийти'}
        </button>
      </div>
    </aside>
  );
}
