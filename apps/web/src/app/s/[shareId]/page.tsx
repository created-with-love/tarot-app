import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SharedReadingView } from '@/components/shared/SharedReadingView';
import { getTr } from '@/lib/i18n-server';
import { fetchSharedReading } from '@/lib/server-api';

type Props = { params: Promise<{ shareId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shareId } = await params;
  const [r, { tr }] = await Promise.all([fetchSharedReading(shareId), getTr()]);
  if (!r) return { title: tr('Гадання не знайдено — Аркана', 'Reading not found — Arcana') };
  const en = r.lang === 'en';
  const title = en ? `“${r.question}” — a tarot reading` : `«${r.question}» — гадання на таро`;
  const description = r.interpretation.answer.replace(/\s+/g, ' ').slice(0, 180);
  return {
    title,
    description,
    openGraph: { title, description, type: 'article', siteName: en ? 'Arcana' : 'Аркана' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function SharedReadingPage({ params }: Props) {
  const { shareId } = await params;
  const reading = await fetchSharedReading(shareId);
  if (!reading) notFound();
  return <SharedReadingView reading={reading} />;
}
