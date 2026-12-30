'use client';

import type { PublicUser } from '@tarot/shared';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useApp } from './AppContext';
import { BirthFields, partsFromValues, toValues } from './BirthFields';
import { ROMAN, RuleDeck, type Rule } from './RuleDeck';
import { useI18n } from '@/lib/i18n';

const RULES_UK: Rule[] = [
  { title: 'Питайте «як», а не «чи»', text: '«Як мені знайти роботу до душі?» дасть більше, ніж «Чи знайду я роботу?».' },
  { title: 'Одне питання — одна тема', text: 'Робота, кохання й переїзд — це три різні гадання.' },
  { title: 'Питайте про себе', text: 'Не «Що він про мене думає?», а «Як мені краще з ним поговорити?».' },
  { title: 'Додайте строк', text: '«…у найближчі три місяці» — і відповідь стане чіткішою.' },
  { title: 'Не перепитуйте те саме', text: 'Щось незрозуміло? Натисніть «Уточнити» під гаданням, і карти додадуть ще одну.' },
];

const RULES_EN: Rule[] = [
  { title: 'Ask “how”, not “will I”', text: '“How can I find work I enjoy?” tells you more than “Will I find a job?”.' },
  { title: 'One question, one topic', text: 'Work, love and a move are three different readings.' },
  { title: 'Ask about yourself', text: 'Not “What does he think of me?” but “How do I best talk to him?”.' },
  { title: 'Add a time frame', text: '“…in the next three months” makes the answer clearer.' },
  { title: 'Don’t ask the same thing twice', text: 'Something unclear? Press “Ask a follow-up” under the reading and one more card joins it.' },
];

/** On the first visit: the rules card by card, then the optional profile step. Later: the rules as a list. */
export function Onboarding({ profileOnly, onClose }: { profileOnly?: boolean; onClose: () => void }) {
  const { user, setUser } = useApp();
  const { tr, lang } = useI18n();
  const RULES = lang === 'en' ? RULES_EN : RULES_UK;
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
              <h2 className="text-center font-display text-3xl gold-text">{tr('Як питати карти', 'How to ask the cards')}</h2>
              {firstTime ? (
                <RuleDeck rules={RULES} onDone={() => setStep('profile')} />
              ) : (
                <>
                  <div className="ornament my-4 text-sm">✦</div>
                  <ol className="space-y-4">
                    {RULES.map(({ title, text }, i) => (
                      <motion.li
                        key={title}
                        className="flex gap-4"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1 + i * 0.1 }}
                      >
                        <span className="w-8 shrink-0 text-right font-display text-2xl leading-none text-gold-dim">{ROMAN[i]}</span>
                        <div>
                          <div className="font-display text-lg text-gold-bright">{title}</div>
                          <p className="text-text/85">{text}</p>
                        </div>
                      </motion.li>
                    ))}
                  </ol>
                  <div className="mt-8 flex justify-center">
                    <button className="btn-gold" onClick={onClose}>
                      {tr('Закрити', 'Close')}
                    </button>
                  </div>
                </>
              )}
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
  const { tr, lang } = useI18n();
  const [name, setName] = useState(user?.name ?? '');
  const [birth, setBirth] = useState(() => partsFromValues(user?.birthDate, user?.birthTime));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (skip = false) => {
    const values = toValues(birth, lang);
    if (!skip && 'error' in values) return setError(values.error);
    setBusy(true);
    setError(null);
    try {
      const u = await api<PublicUser>('/users/me', {
        method: 'PATCH',
        json: skip
          ? { onboarded: true }
          : { name: name.trim() || undefined, ...(values as Exclude<typeof values, { error: string }>), onboarded: true },
      });
      onSaved(u);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Не вдалося зберегти', 'Could not save'));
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
      <h2 className="text-center font-display text-3xl gold-text">{tr('Трохи про вас', 'A little about you')}</h2>
      <p className="mt-2 text-center italic text-muted">
        {tr(
          'Необов’язково. За датою ми знайдемо вашу карту народження, карту року і період, у якому ви зараз, і тлумачення спиратимуться на них.',
          'Optional. Your date gives us your birth card, your card of the year and the period you are in, and your readings will draw on them.',
        )}
      </p>
      <div className="mt-6 space-y-4">
        <label className="block">
          <span className="mb-1 block font-display text-sm tracking-wide text-gold-dim">{tr('Ім’я', 'Name')}</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </label>
        <BirthFields value={birth} onChange={(v) => { setBirth(v); setError(null); }} />
      </div>
      {error && <p className="mt-4 text-center text-danger">{error}</p>}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => (firstTime ? void save(true) : onCancel())}>
          {firstTime ? tr('Пропустити', 'Skip') : tr('Скасувати', 'Cancel')}
        </button>
        <button type="submit" className="btn-gold" disabled={busy}>
          {tr('Зберегти', 'Save')}
        </button>
      </div>
    </motion.form>
  );
}
