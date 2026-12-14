import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/Providers';
import { ServerWake } from '@/components/ServerWake';
import { LangSwitch } from '@/components/LangSwitch';
import { Starfield } from '@/components/Starfield';
import { getLang, getTr } from '@/lib/i18n-server';
// Self-hosted fonts (no network access needed at build time).
import '@fontsource/forum/cyrillic-400.css';
import '@fontsource/forum/latin-400.css';
import '@fontsource/lora/cyrillic-400.css';
import '@fontsource/lora/cyrillic-400-italic.css';
import '@fontsource/lora/cyrillic-500.css';
import '@fontsource/lora/cyrillic-600.css';
import '@fontsource/lora/latin-400.css';
import '@fontsource/lora/latin-400-italic.css';
import '@fontsource/lora/latin-500.css';
import '@fontsource/lora/latin-600.css';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getTr();
  return {
    title: tr('Аркана — гадання на таро', 'Arcana — tarot readings'),
    description: tr('Особисте гадання на картах таро', 'Personal tarot readings with AI'),
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  themeColor: '#0a0714',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    // Browser extensions (LanguageTool, Grammarly…) inject attributes into <html>/<body>
    // before React hydrates; this only silences attribute mismatches on these two tags.
    <html lang={lang} suppressHydrationWarning>
      <body className="antialiased" suppressHydrationWarning>
        <Starfield />
        <Providers lang={lang}>
          {children}
          <ServerWake />
          <LangSwitch className="fixed right-3 top-2.5 z-[60] sm:right-4 sm:top-4" />
        </Providers>
      </body>
    </html>
  );
}
