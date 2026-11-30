import { SPREADS } from '@tarot/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SharedReadingView } from '@/components/shared/SharedReadingView';
import { fetchSharedReading } from '@/lib/server-api';

type Props = { params: Promise<{ shareId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shareId } = await params;
  const r = await fetchSharedReading(shareId);
  if (!r) return { title: 'Гадання не знайдено — Аркана' };
  const title = `«${r.question}» — гадання на таро`;
  const description = r.interpretation.answer.replace(/\s+/g, ' ').slice(0, 180);
  return {
    title,
    description,
    openGraph: { title, description, type: 'article', siteName: 'Аркана' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function SharedReadingPage({ params }: Props) {
  const { shareId } = await params;
  const reading = await fetchSharedReading(shareId);
  if (!reading) notFound();
  return <SharedReadingView reading={reading} spreadTitle={SPREADS[reading.spreadType].title} />;
}
