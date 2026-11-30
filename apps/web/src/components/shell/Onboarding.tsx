'use client';

import type { PublicUser } from '@tarot/shared';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useApp } from './AppContext';

const RULES: [string, string][] = [
  ['Питайте відкрито', 'Замість «Чи вийду я заміж?» спитайте «Що мені варто знати про мої стосунки?». Таро показує шлях, а не ставить вироки «так» чи «ні».'],
  ['Одне питання — одна тема', 'Не змішуйте роботу, кохання й переїзд в одному гаданні. Так відповідь буде ясною.'],
  ['Питайте про себе', 'Карти найкраще говорять про ваші дії й почуття. «Як мені поводитися з колегою?» краще, ніж «Що він про мене думає?».'],
  ['Задайте часовий горизонт', '«…у найближчі три місяці» допомагає картам зосередитися.'],
  ['Не перепитуйте одразу', 'Якщо відповідь не сподобалась, дайте їй час. Повторне гадання на те саме питання лише заплутує.'],
];

/** First-visit rules scroll, followed by the optional profile step. */
export function Onboarding({ profileOnly, onClose }: { profileOnly?: boolean; onClose: () => void }) {
  const { user, setUser } = useApp();
  const [step, setStep] = useState<'rules' | 'profile'>(profileOnly ? 'profile' : 'rules');
  const firstTime = !user?.onboarded;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !firstTime && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [firstTime, onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => !firstTime && onClose()}
    >
      <motion.div
        role="dialog"
        aria-modal
        className="panel relative max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl px-6 py-8 sm:px-10"
        initial={{ scale: 0.95, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', damping: 20 }}
        onClick={(e) => e.stopPropagation()}
      >
        <AnimatePresence mode="wait">
          {step === 'rules' ? (
            <motion.div key="rules" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <h2 className="text-center font-display text-3xl gold-text">Як питати карти</h2>
              <div className="ornament my-4 text-sm">✦</div>
              <ol className="space-y-4">
                {RULES.map(([title, text], i) => (
                  <motion.li
                    key={title}
                    className="flex gap-4"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 + i * 0.1 }}
                  >
                    <span className="w-8 shrink-0 text-right font-display text-2xl leading-none text-gold-dim">{['I', 'II', 'III', 'IV', 'V'][i]}</span>
                    <div>
                      <div className="font-display text-lg text-gold-bright">{title}</div>
                      <p className="text-text/85">{text}</p>
                    </div>
                  </motion.li>
                ))}
              </ol>
              <div className="mt-8 flex justify-center">
                <button className="btn-gold" onClick={() => (firstTime ? setStep('profile') : onClose())}>
                  {firstTime ? 'Зрозуміло' : 'Закрити'}
                </button>
              </div>
            </motion.div>
          ) : (
            <ProfileStep key="profile" user={user} firstTime={firstTime} onSaved={(u) => { setUser(u); onClose(); }} onCancel={onClose} />
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

function ProfileStep({
  user,
  firstTime,
  onSaved,
  onCancel,
}: {
  user: PublicUser | null;
  firstTime: boolean;
  onSaved: (u: PublicUser) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(user?.name ?? '');
  const [birthDate, setBirthDate] = useState(user?.birthDate ?? '');
  const [birthTime, setBirthTime] = useState(user?.birthTime ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (skip = false) => {
    setBusy(true);
    setError(null);
    try {
      const u = await api<PublicUser>('/users/me', {
        method: 'PATCH',
        json: skip
          ? { onboarded: true }
          : { name: name.trim() || undefined, birthDate: birthDate || null, birthTime: birthTime || null, onboarded: true },
      });
      onSaved(u);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося зберегти');
      setBusy(false);
    }
  };

  return (
    <motion.form
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h2 className="text-center font-display text-3xl gold-text">Трохи про вас</h2>
      <p className="mt-2 text-center italic text-muted">
        Необов’язково. Знак зодіаку допомагає картам говорити особистіше.
      </p>
      <div className="mt-6 space-y-4">
        <label className="block">
          <span className="mb-1 block font-display text-sm tracking-wide text-gold-dim">Ім’я</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block font-display text-sm tracking-wide text-gold-dim">Дата народження</span>
            <input className="field" type="date" value={birthDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setBirthDate(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block font-display text-sm tracking-wide text-gold-dim">Час (приблизно)</span>
            <input className="field" type="time" value={birthTime} onChange={(e) => setBirthTime(e.target.value)} />
          </label>
        </div>
        {user?.zodiacSign && <p className="text-sm text-muted">Ваш знак: <span className="text-gold">{user.zodiacSign}</span></p>}
      </div>
      {error && <p className="mt-4 text-center text-danger">{error}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => (firstTime ? void save(true) : onCancel())}>
          {firstTime ? 'Пропустити' : 'Скасувати'}
        </button>
        <button type="submit" className="btn-gold" disabled={busy}>
          Зберегти
        </button>
      </div>
    </motion.form>
  );
}
