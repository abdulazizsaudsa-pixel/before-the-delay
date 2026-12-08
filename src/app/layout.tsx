import type { Metadata } from 'next';
import { IBM_Plex_Sans_Arabic, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import '@xyflow/react/dist/style.css';
import { AppStateProvider } from '@/state/AppState';
import { Shell } from '@/components/Shell';

// IBM Plex Sans Arabic carries matching Latin and Arabic glyphs, so both languages share one typeface.
const sans = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], weight: ['400', '500', '600', '700'], variable: '--font-sans' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'Before The Delay — Predictive Railway Project Intelligence',
  description: 'Independent demonstration using fictional railway project data. See the delay before it happens.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" className={`${sans.variable} ${mono.variable}`}>
      <body className="font-sans">
        <AppStateProvider>
          <Shell>{children}</Shell>
        </AppStateProvider>
      </body>
    </html>
  );
}
