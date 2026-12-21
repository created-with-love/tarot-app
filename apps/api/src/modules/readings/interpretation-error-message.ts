import type { Lang } from '@tarot/shared';
import { tr } from '../../common/i18n';
import { AiBusyError, AiKeyError, OwnKeyMissingError } from '../ai/ai.errors';

const PROVIDER_NAMES = { GEMINI: 'Gemini', OPENAI: 'OpenAI', ANTHROPIC: 'Claude' } as const;

/**
 * What the user sees when an interpretation fails, in the reading's language.
 * Short and actionable; the provider's raw explanation goes to the server log only.
 */
export function interpretationErrorMessage(err: unknown, lang: Lang): string {
  const t = (uk: string, en: string) => tr(uk, en, lang);

  if (err instanceof AiKeyError) {
    const name = PROVIDER_NAMES[err.provider];
    switch (err.kind) {
      case 'auth':
        return t(
          `Ваш ключ ${name} недійсний або відкликаний. Оновіть його в налаштуваннях.`,
          `Your ${name} key is invalid or revoked. Update it in settings.`,
        );
      case 'ratelimit':
        return t(
          `${name} тимчасово обмежив запити для вашого ключа. Спробуйте за хвилину або перемкніться на ключ Аркани в налаштуваннях.`,
          `${name} is temporarily rate-limiting your key. Try again in a minute or switch to Arcana’s key in settings.`,
        );
      case 'quota':
        if (err.provider === 'GEMINI' && /free_tier/i.test(err.detail)) {
          return t(
            'Ваш ключ Gemini працює на безкоштовному рівні: його проєкт не має підключеного білінгу. Підключіть білінг до цього проєкту в Google AI Studio або створіть ключ у платному проєкті.',
            'Your Gemini key is on the free tier: its project has no billing set up. Enable billing for that project in Google AI Studio, or create a key in a paid project.',
          );
        }
        return t(
          `${name} відхилив запит через квоту або оплату ключа. Перевірте баланс і білінг у кабінеті ${name} або перемкніться на ключ Аркани в налаштуваннях.`,
          `${name} refused the request because of the key’s quota or billing. Check the balance and billing in your ${name} account, or switch to Arcana’s key in settings.`,
        );
      default:
        return t(
          `Обрана модель ${name} недоступна для вашого ключа. Виберіть іншу в налаштуваннях.`,
          `The chosen ${name} model isn’t available for your key. Pick another one in settings.`,
        );
    }
  }
  if (err instanceof OwnKeyMissingError) {
    return t(
      'Це гадання створене для вашого ключа, але ключа більше немає. Додайте ключ у налаштуваннях або почніть нове гадання з ключем Аркани.',
      'This reading was made for your own key, but the key is gone. Add a key in settings, or start a new reading with Arcana’s key.',
    );
  }
  if (err instanceof AiBusyError) {
    return t(
      'Карти зараз перевантажені — забагато питань до Всесвіту одночасно. Спробуйте за хвилину.',
      'The cards are overwhelmed — too many questions to the universe at once. Try again in a minute.',
    );
  }
  return t(
    'Туман згустився — не вдалося отримати тлумачення. Спробуйте ще раз.',
    'The mist thickened — the interpretation didn’t come through. Please try again.',
  );
}
