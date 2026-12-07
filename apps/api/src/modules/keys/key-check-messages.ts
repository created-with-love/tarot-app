import { tr } from '../../common/i18n';
import type { AiErrorKind } from '../ai/providers/provider-adapter';

/** Why a key failed the check, in words the user can act on. */
export function keyCheckMessage(kind: AiErrorKind): string {
  switch (kind) {
    case 'auth':
      return tr(
        'Ключ недійсний або не має доступу. Перевірте, що скопіювали його повністю',
        'The key is invalid or has no access. Check that you copied all of it',
      );
    case 'quota':
      return tr(
        'Ключ прийнято, але на ньому вичерпано ліміт або кредит. Перевірте баланс у кабінеті провайдера',
        'The key works, but its quota or credit is used up. Check the balance in the provider’s console',
      );
    case 'ratelimit':
      return tr(
        'Провайдер тимчасово обмежив запити для цього ключа. Спробуйте за хвилину',
        'The provider is rate-limiting this key. Try again in a minute',
      );
    case 'busy':
      return tr(
        'Провайдер зараз не відповідає. Спробуйте за хвилину',
        'The provider isn’t responding. Try again in a minute',
      );
    default:
      return tr(
        'Не вдалося перевірити ключ. Перевірте його і спробуйте ще раз',
        'Could not verify the key. Check it and try again',
      );
  }
}
