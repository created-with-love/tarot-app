'use client';

import type { ReadingDto } from '@tarot/shared';
import { Check, Copy, Link2Off, Share2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

/** Owner's control: create / copy / revoke the public link of a finished reading. */
export function ShareButton({ reading, onChange }: { reading: ReadingDto; onChange: (shareId: string | null) => void }) {
  const { tr } = useI18n();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = reading.shareId ? `${window.location.origin}/s/${reading.shareId}` : '';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const { shareId } = await api<{ shareId: string }>(`/readings/${reading.id}/share`, { method: 'POST' });
      onChange(shareId);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Не вдалося створити посилання', 'Could not create the link'));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/readings/${reading.id}/share`, { method: 'DELETE' });
      onChange(null);
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Не вдалося закрити доступ', 'Could not revoke access'));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(tr('Не вдалося скопіювати — виділіть посилання вручну', 'Could not copy — select the link manually'));
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: tr(`«${reading.question}» — Аркана`, `“${reading.question}” — Arcana`), url });
    } catch {
      /* the user closed the share sheet */
    }
  };

  return (
    <>
      <button className="btn-ghost" onClick={() => setOpen(true)}>
        <Share2 size={18} /> {tr('Поділитися', 'Share')}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal
              aria-label={tr('Поділитися гаданням', 'Share the reading')}
              className="panel w-full max-w-md rounded-2xl px-6 py-8"
              initial={{ scale: 0.95, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-center font-display text-3xl gold-text">{tr('Поділитися гаданням', 'Share the reading')}</h2>
              {!reading.shareId ? (
                <>
                  <p className="mt-4 text-muted">
                    {tr(
                      'Будь-хто з посиланням побачить ваше питання, карти і тлумачення. Ваше ім’я, email і дата народження не показуються. Доступ можна закрити будь-коли.',
                      'Anyone with the link will see your question, the cards and the interpretation. Your name, email and birth date are not shown. You can revoke access at any time.',
                    )}
                  </p>
                  <div className="mt-6 flex justify-center gap-3">
                    <button className="btn-ghost" onClick={() => setOpen(false)}>
                      {tr('Скасувати', 'Cancel')}
                    </button>
                    <button className="btn-gold" onClick={() => void create()} disabled={busy}>
                      {busy ? tr('Створюю…', 'Creating…') : tr('Створити посилання', 'Create link')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-5 flex items-center gap-2">
                    <input readOnly value={url} className="field text-sm" onFocus={(e) => e.target.select()} aria-label={tr('Публічне посилання', 'Public link')} />
                    <button className="btn-ghost shrink-0" onClick={() => void copy()} aria-label={tr('Копіювати посилання', 'Copy link')}>
                      {copied ? <Check size={18} className="text-gold" /> : <Copy size={18} />}
                    </button>
                  </div>
                  {copied && <p className="mt-2 text-center text-sm text-gold">{tr('Скопійовано', 'Copied')}</p>}
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button className="btn-ghost hover:!text-danger" onClick={() => void revoke()} disabled={busy}>
                      <Link2Off size={16} /> {tr('Закрити доступ', 'Revoke access')}
                    </button>
                    {typeof navigator !== 'undefined' && 'share' in navigator && (
                      <button className="btn-gold" onClick={() => void nativeShare()}>
                        <Share2 size={16} /> {tr('Надіслати', 'Send')}
                      </button>
                    )}
                  </div>
                </>
              )}
              {error && <p className="mt-4 text-center text-danger">{error}</p>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
