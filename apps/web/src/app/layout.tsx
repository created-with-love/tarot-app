import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/Providers';
import { Starfield } from '@/components/Starfield';
// Self-hosted fonts (no network access needed at build time).
import '@fontsource/forum/cyrillic-400.css';
import '@fontsource/forum/latin-400.css';
import '@fontsource/cormorant-garamond/cyrillic-400.css';
import '@fontsource/cormorant-garamond/cyrillic-400-italic.css';
import '@fontsource/cormorant-garamond/cyrillic-500.css';
import '@fontsource/cormorant-garamond/cyrillic-600.css';
import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-400-italic.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import './globals.css';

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
      <body className="antialiased" suppressHydrationWarning>
        <Starfield />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
