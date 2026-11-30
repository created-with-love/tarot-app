import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Forum } from 'next/font/google';
import { Providers } from '@/components/Providers';
import { Starfield } from '@/components/Starfield';
import './globals.css';

const cormorant = Cormorant_Garamond({
  variable: '--font-cormorant',
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
});

const forum = Forum({
  variable: '--font-forum',
  subsets: ['latin', 'cyrillic'],
  weight: '400',
});

export const metadata: Metadata = {
  title: 'Аркана — гадання на таро',
  description: 'Особисте гадання на картах таро',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#0a0714',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Browser extensions (LanguageTool, Grammarly…) inject attributes into <html>/<body>
    // before React hydrates; this only silences attribute mismatches on these two tags.
    <html lang="uk" suppressHydrationWarning>
      <body className={`${cormorant.variable} ${forum.variable} antialiased`} suppressHydrationWarning>
        <Starfield />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
