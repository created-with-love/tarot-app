'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// Minimal typing for the (still prefixed in some browsers) Web Speech API.
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}

type Ctor = new () => SpeechRecognitionLike;

export const SPEECH_ERRORS_UK = {
  denied: 'Дозвольте доступ до мікрофона в налаштуваннях браузера',
  failed: 'Не вдалося розпізнати голос',
};
export const SPEECH_ERRORS_EN = { denied: 'Allow microphone access in your browser settings', failed: 'Could not recognise speech' };

function getCtor(): Ctor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Browser speech-to-text (free, no server). `onText` receives the
 * full transcript of the current session (final + interim).
 */
export function useSpeech(onText: (text: string) => void, locale = 'uk-UA', messages = SPEECH_ERRORS_UK) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<SpeechRecognitionLike | null>(null);
  const cb = useRef(onText);
  cb.current = onText;

  useEffect(() => setSupported(!!getCtor()), []);

  const stop = useCallback(() => rec.current?.stop(), []);

  const start = useCallback(() => {
    const C = getCtor();
    if (!C) return;
    setError(null);
    const r = new C();
    r.lang = locale;
    r.interimResults = true;
    r.continuous = true;
    let finalText = '';
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      cb.current((finalText + interim).trim());
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed') setError(messages.denied);
      else if (e.error !== 'aborted' && e.error !== 'no-speech') setError(messages.failed);
    };
    r.onend = () => setListening(false);
    rec.current = r;
    r.start();
    setListening(true);
  }, [locale, messages]);

  useEffect(() => () => rec.current?.stop(), []);

  return { supported, listening, error, start, stop };
}
