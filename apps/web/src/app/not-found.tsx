import { ErrorScreen } from '@/components/ErrorScreen';

export default function NotFound() {
  return <ErrorScreen title="Цієї сторінки немає в колоді" text="Можливо, посилання застаріло або в ньому помилка." />;
}
