'use client';

import { HORIZONS, SPREADS, SPREAD_TYPES, type Horizon, type SpreadType } from '@tarot/shared';
import clsx from 'clsx';
import { Mic, MicOff, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { HORIZON_LABEL } from '@/lib/horizons';
import { quote } from '@/lib/i18n-core';
import { SPEECH_ERRORS_EN, SPEECH_ERRORS_UK, useSpeech } from '@/lib/useSpeech';

type Pair = [uk: string, en: string];
const CHIP: Partial<Record<SpreadType, Pair>> = {
  ONE: ['1 карта', '1 card'],
  THREE: ['3 карти', '3 cards'],
  PATH: ['5 карт', '5 cards'],
};

/** What each spread is for, in the words of someone choosing: when to take it, and a question it suits. */
const HINT: Partial<Record<SpreadType, { when: Pair; example: Pair }>> = {
  ONE: {
    when: ['Коли потрібна одна ясна думка, швидко.', 'When you need one clear thought, quickly.'],
    example: ['На що мені звернути увагу сьогодні?', 'What should I pay attention to today?'],
  },
  THREE: {
    when: ['Коли хочете зрозуміти, до чого все йде.', 'When you want to see where things are going.'],
    example: ['Куди рухаються мої стосунки?', 'Where is my relationship heading?'],
  },
  PATH: {
    when: [
      'Коли стоїте перед вибором або застрягли. Найдокладніше гадання: ще й покаже, як карти пов’язані.',
      'When you face a choice or feel stuck. The most detailed reading: it also shows how the cards connect.',
    ],
    example: ['Що заважає мені змінити роботу?', 'What is stopping me from changing jobs?'],
  },
};

interface Props {
  onAsk: (question: string, spread: SpreadType, horizon: Horizon) => void;
  disabled?: boolean;
}

export function QuestionInput({ onAsk, disabled }: Props) {
  const { tr, lang, locale } = useI18n();
  const [text, setText] = useState('');
  const [spread, setSpread] = useState<SpreadType>('THREE');
  const [horizon, setHorizon] = useState<Horizon>('NOW');
  const base = useRef('');
  const area = useRef<HTMLTextAreaElement>(null);
  const speech = useSpeech(
    (t) => setText((base.current ? base.current + ' ' : '') + t),
    locale,
    lang === 'en' ? SPEECH_ERRORS_EN : SPEECH_ERRORS_UK,
  );

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  const valid = text.trim().length >= 3;
  const submit = () => {
    if (!valid || disabled) return;
    speech.stop();
    onAsk(text.trim(), spread, horizon);
  };

  const toggleMic = () => {
    if (speech.listening) return speech.stop();
    base.current = text.trim();
    speech.start();
  };

  return (
    <div className="w-full">
      <div
        className={clsx(
          'panel rounded-2xl p-2 transition-shadow focus-within:shadow-[0_0_0_1px_var(--gold),0_0_40px_-10px_rgb(214_181_108/0.5)]',
          speech.listening && 'shadow-[0_0_0_1px_var(--amethyst),0_0_40px_-8px_rgb(141_111_209/0.6)]',
        )}
      >
        <textarea
          ref={area}
          rows={2}
          value={text}
          maxLength={500}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={speech.listening ? tr('Говоріть, я слухаю…', 'Speak, I’m listening…') : tr('Що ви хочете запитати у карт?', 'What would you like to ask the cards?')}
          className="block w-full resize-none bg-transparent px-3 py-2 text-[1.0625rem] outline-none placeholder:italic placeholder:text-muted/70"
          aria-label={tr('Ваше питання', 'Your question')}
        />
        <div className="flex flex-wrap items-center gap-2 px-1 pb-1">
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={tr('Розклад', 'Spread')}>
            {SPREAD_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={spread === t}
                title={SPREADS[t].description[lang]}
                onClick={() => setSpread(t)}
                className={clsx(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-display text-[13px] tracking-wide transition-colors',
                  spread === t
                    ? 'border-gold/70 bg-gold/10 text-gold-bright'
                    : 'border-line text-muted hover:border-gold/40 hover:text-text',
                )}
              >
                {SPREADS[t].title[lang]}
                <span className="opacity-70">· {tr(...CHIP[t]!)}</span>
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1">
            {speech.supported && (
              <button
                type="button"
                onClick={toggleMic}
                className={clsx(
                  'grid h-10 w-10 place-items-center rounded-full transition-colors',
                  speech.listening ? 'animate-pulse bg-amethyst/30 text-text' : 'text-muted hover:bg-white/5 hover:text-gold-bright',
                )}
                aria-label={speech.listening ? tr('Зупинити запис', 'Stop recording') : tr('Сказати питання голосом', 'Ask by voice')}
              >
                {speech.listening ? <MicOff size={19} /> : <Mic size={19} />}
              </button>
            )}
            <button type="button" className="btn-gold h-10" onClick={submit} disabled={!valid || disabled}>
              <Sparkles size={16} />
              <span className="hidden sm:inline">{tr('Розкласти', 'Draw cards')}</span>
            </button>
          </div>
        </div>
      </div>
      <div
        className="mt-3 flex flex-wrap items-center justify-center gap-x-1 gap-y-1 text-[15px]"
        role="radiogroup"
        aria-label={tr('На який час', 'Time span')}
      >
        <span className="mr-1 text-muted" aria-hidden>
          {tr('На який час:', 'Time span:')}
        </span>
        {HORIZONS.map((h) => (
          <button
            key={h}
            type="button"
            role="radio"
            aria-checked={horizon === h}
            onClick={() => setHorizon(h)}
            className={clsx(
              'rounded-full px-3 py-1 font-display text-[13px] tracking-wide transition-colors',
              horizon === h ? 'bg-gold/15 text-gold-bright' : 'text-muted hover:text-text',
            )}
          >
            {tr(...HORIZON_LABEL[h])}
          </button>
        ))}
      </div>
      <div className="mt-3 min-h-[8.5em] px-2 text-center text-[15px] leading-snug sm:min-h-[6.5em]" aria-live="polite">
        <AnimatePresence mode="wait">
          <motion.div
            key={spread}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="space-y-1.5 text-muted"
          >
            <p className="text-text/90">{tr(...HINT[spread]!.when)}</p>
            <p className="font-display text-sm tracking-wide text-gold">
              {SPREADS[spread].positions.map((p) => p.name[lang]).join(' · ')}
            </p>
            <button
              type="button"
              className="italic underline decoration-gold/40 underline-offset-4 hover:text-text"
              onClick={() => {
                setText(tr(...HINT[spread]!.example));
                area.current?.focus();
              }}
            >
              {tr('Наприклад:', 'For example:')} {quote(tr(...HINT[spread]!.example), lang)}
            </button>
          </motion.div>
        </AnimatePresence>
      </div>
      {speech.error && <p className="mt-2 text-center text-sm text-danger">{speech.error}</p>}
    </div>
  );
}
