'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useApp } from '../shell/AppContext';
import { useI18n } from '@/lib/i18n';

export function AccountSettings() {
  const { user, setShowProfile } = useApp();
  const { tr } = useI18n();
  const [confirmEmail, setConfirmEmail] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logoutAll = async () => {
    await api('/auth/logout-all', { method: 'POST' }).catch(() => undefined);
    window.location.href = '/login';
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/users/me', { method: 'DELETE', json: { confirmEmail } });
      window.location.href = '/login';
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Не вдалося видалити акаунт', 'Could not delete the account'));
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3">
      <div className="panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-5 py-4">
        <div className="min-w-0">
          <div className="font-display text-lg">{user?.name}</div>
          <div className="truncate text-sm text-muted">{user?.email}</div>
        </div>
        <button className="btn-ghost" onClick={() => setShowProfile(true)}>
          {tr('Ім’я та дата народження', 'Name and date of birth')}
        </button>
      </div>

      <div className="panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-5 py-4">
        <div className="text-muted">{tr('Вийти на всіх пристроях', 'Sign out on all devices')}</div>
        <button className="btn-ghost" onClick={() => void logoutAll()}>
          {tr('Вийти всюди', 'Sign out everywhere')}
        </button>
      </div>

      <div className="panel rounded-xl border-danger/30 px-5 py-4">
        {!open ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-muted">{tr('Видалити акаунт разом з історією гадань і ключами', 'Delete the account with your reading history and keys')}</div>
            <button className="btn-ghost hover:!text-danger" onClick={() => setOpen(true)}>
              {tr('Видалити акаунт', 'Delete account')}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-danger">
              {tr('Це назавжди. Щоб підтвердити, введіть свій email:', 'This is permanent. To confirm, enter your email:')} <b>{user?.email}</b>
            </p>
            <input
              className="field"
              type="email"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              aria-label={tr('Email для підтвердження', 'Email to confirm')}
            />
            {error && <p className="text-danger">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button className="btn-ghost" onClick={() => setOpen(false)}>
                {tr('Скасувати', 'Cancel')}
              </button>
              <button
                className="rounded-full border border-danger/60 px-4 py-2 text-danger transition-colors hover:bg-danger/10 disabled:opacity-40"
                onClick={() => void remove()}
                disabled={busy || confirmEmail.trim().toLowerCase() !== user?.email}
              >
                {busy ? tr('Видаляю…', 'Deleting…') : tr('Видалити назавжди', 'Delete forever')}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
