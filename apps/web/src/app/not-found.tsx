import { ErrorScreen } from '@/components/ErrorScreen';
import { getTr } from '@/lib/i18n-server';

export default async function NotFound() {
  const { tr } = await getTr();
  return (
    <ErrorScreen
      title={tr('Цієї сторінки немає в колоді', 'This page isn’t in the deck')}
      text={tr('Можливо, посилання застаріло або в ньому помилка.', 'The link may be outdated or mistyped.')}
    />
  );
}
