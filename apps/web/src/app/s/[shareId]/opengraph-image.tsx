import { cardName, getCard, SPREADS } from '@tarot/shared';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { fetchSharedReading } from '@/lib/server-api';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Tarot reading · Аркана';

// Read from disk (Node runtime); included in the server bundle via outputFileTracingIncludes.
const font = (file: string) => readFile(join(process.cwd(), 'assets/og-fonts', file));

/** Link preview for messengers and social networks: the question and the drawn cards. */
export default async function Image({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = await params;
  const [forumCyr, forumLat, loraCyr, loraLat, reading] = await Promise.all([
    font('forum-cyrillic-400-normal.woff'),
    font('forum-latin-400-normal.woff'),
    font('lora-cyrillic-400-normal.woff'),
    font('lora-latin-400-normal.woff'),
    fetchSharedReading(shareId),
  ]);
  // The preview is in the reading's language: that's what the recipients will read.
  const lang = reading?.lang ?? 'uk';
  const en = lang === 'en';
  const question = reading?.question ?? 'Карти таро відповідають на ваші питання';
  const cards = (reading?.cards ?? []).slice(0, 5).map((c) => ({ ...c, card: getCard(c.cardId) }));
  const cardW = cards.length > 3 ? 150 : 180;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '48px 64px',
          background: 'radial-gradient(ellipse at 50% 0%, #2a1a4a 0%, #0a0714 65%)',
          color: '#efe8d8',
          fontFamily: 'Lora',
        }}
      >
        <div style={{ fontFamily: 'Forum', fontSize: 30, letterSpacing: 12, color: '#d6b56c' }}>{en ? 'ARCANA' : 'АРКАНА'}</div>
        <div
          style={{
            fontFamily: 'Forum',
            fontSize: question.length > 70 ? 40 : 50,
            textAlign: 'center',
            color: '#f0d595',
            lineHeight: 1.2,
            maxWidth: 1000,
            display: 'flex',
          }}
        >
          {en ? '“' : '«'}
          {question.length > 120 ? `${question.slice(0, 117)}…` : question}
          {en ? '”' : '»'}
        </div>
        <div style={{ display: 'flex', gap: 24 }}>
          {cards.map((c) => (
            <div
              key={c.position}
              style={{
                width: cardW,
                height: cardW * 0.62,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid #d6b56c',
                borderRadius: 14,
                background: 'rgba(42, 26, 74, 0.7)',
                padding: 10,
              }}
            >
              <div style={{ fontSize: 13, letterSpacing: 3, color: '#b39a63', textTransform: 'uppercase' }}>
                {reading ? SPREADS[reading.spreadType].positions[c.position].name[lang] : ''}
              </div>
              <div style={{ fontFamily: 'Forum', fontSize: 22, color: '#f0d595', textAlign: 'center', marginTop: 6 }}>
                {c.card ? cardName(c.card, lang) : ''}
              </div>
              {c.reversed && <div style={{ fontSize: 14, color: '#b9b0cb', marginTop: 4 }}>{en ? 'reversed' : 'перевернута'}</div>}
            </div>
          ))}
        </div>
        <div style={{ fontSize: 22, color: '#b9b0cb' }}>{en ? 'Ask the cards yourself — free' : 'Запитайте карти й ви — безкоштовно'}</div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Forum', data: forumCyr, weight: 400, style: 'normal' },
        { name: 'Forum', data: forumLat, weight: 400, style: 'normal' },
        { name: 'Lora', data: loraCyr, weight: 400, style: 'normal' },
        { name: 'Lora', data: loraLat, weight: 400, style: 'normal' },
      ],
    },
  );
}
