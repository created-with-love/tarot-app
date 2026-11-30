'use client';

import clsx from 'clsx';
import { Check, Copy } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

const USES = [1, 5, 20];

/** Admin-only: creates an invite link and lets you copy it. */
export function InviteDialog({ onClose }: { onClose: () => void }) {
  const [maxUses, setMaxUses] = useState(1);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const inv = await api<{ token: string }>('/invites', {
        method: 'POST',
        json: { maxUses, expiresInDays: 30 },
      });
      setLink(`${window.location.origin}/invite/${inv.token}`);
      setCopied(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося створити запрошення');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError('Не вдалося скопіювати — виділіть посилання вручну');
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal
        aria-label="Запросити"
        className="panel w-full max-w-md rounded-2xl px-6 py-8"
        initial={{ scale: 0.95, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-center font-display text-3xl gold-text">Запросити до кола</h2>
        <p className="mt-2 text-center italic text-muted">Посилання діє 30 днів</p>

        <div className="mt-6">
          <div className="mb-2 font-display text-sm tracking-wide text-gold-dim">Скільки людей зможе зареєструватися</div>
          <div className="flex gap-2" role="radiogroup">
            {USES.map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={maxUses === n}
                onClick={() => setMaxUses(n)}
                className={clsx(
                  'flex-1 rounded-full border px-3 py-1.5 font-display transition-colors',
                  maxUses === n ? 'border-gold/70 bg-gold/10 text-gold-bright' : 'border-line text-muted hover:text-text',
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {link && (
          <div className="mt-6 flex items-center gap-2">
            <input readOnly value={link} className="field text-sm" onFocus={(e) => e.target.select()} aria-label="Посилання-запрошення" />
            <button className="btn-ghost shrink-0" onClick={() => void copy()} aria-label="Копіювати">
              {copied ? <Check size={18} className="text-gold" /> : <Copy size={18} />}
            </button>
          </div>
        )}
        {copied && <p className="mt-2 text-center text-sm text-gold">Скопійовано</p>}
        {error && <p className="mt-3 text-center text-danger">{error}</p>}

        <div className="mt-8 flex flex-wrap-reverse justify-center gap-3">
          <button className="btn-ghost" onClick={onClose}>
            Закрити
          </button>
          <button className="btn-gold" onClick={() => void create()} disabled={busy}>
            {link ? 'Ще одне' : 'Створити посилання'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
