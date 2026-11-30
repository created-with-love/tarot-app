'use client';

import type { ReadingDto } from '@tarot/shared';
import { Check, Copy, Link2Off, Share2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

/** Owner's control: create / copy / revoke the public link of a finished reading. */
export function ShareButton({ reading, onChange }: { reading: ReadingDto; onChange: (shareId: string | null) => void }) {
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
      setError(e instanceof Error ? e.message : 'Не вдалося створити посилання');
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
      setError(e instanceof Error ? e.message : 'Не вдалося закрити доступ');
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
      setError('Не вдалося скопіювати — виділіть посилання вручну');
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: `«${reading.question}» — Аркана`, url });
    } catch {
      /* the user closed the share sheet */
    }
  };

  return (
    <>
      <button className="btn-ghost" onClick={() => setOpen(true)}>
        <Share2 size={18} /> Поділитися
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
              aria-label="Поділитися гаданням"
              className="panel w-full max-w-md rounded-2xl px-6 py-8"
              initial={{ scale: 0.95, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-center font-display text-3xl gold-text">Поділитися гаданням</h2>
              {!reading.shareId ? (
                <>
                  <p className="mt-4 text-muted">
                    Будь-хто з посиланням побачить ваше питання, карти і тлумачення. Ваше ім’я, email і дата народження не
                    показуються. Доступ можна закрити будь-коли.
                  </p>
                  <div className="mt-6 flex justify-center gap-3">
                    <button className="btn-ghost" onClick={() => setOpen(false)}>
                      Скасувати
                    </button>
                    <button className="btn-gold" onClick={() => void create()} disabled={busy}>
                      {busy ? 'Створюю…' : 'Створити посилання'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-5 flex items-center gap-2">
                    <input readOnly value={url} className="field text-sm" onFocus={(e) => e.target.select()} aria-label="Публічне посилання" />
                    <button className="btn-ghost shrink-0" onClick={() => void copy()} aria-label="Копіювати посилання">
                      {copied ? <Check size={18} className="text-gold" /> : <Copy size={18} />}
                    </button>
                  </div>
                  {copied && <p className="mt-2 text-center text-sm text-gold">Скопійовано</p>}
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button className="btn-ghost hover:!text-danger" onClick={() => void revoke()} disabled={busy}>
                      <Link2Off size={16} /> Закрити доступ
                    </button>
                    {typeof navigator !== 'undefined' && 'share' in navigator && (
                      <button className="btn-gold" onClick={() => void nativeShare()}>
                        <Share2 size={16} /> Надіслати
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
