import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { AppStateProvider } from '@/state/AppState';
import { Shell } from '@/components/Shell';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'Before The Delay — Predictive Railway Project Intelligence',
  description: 'Independent professional case study using fictional railway project data. See the delay before it happens.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="font-sans" style={{ fontFamily: 'var(--font-inter), ui-sans-serif, system-ui' }}>
        <AppStateProvider>
          <Shell>{children}</Shell>
        </AppStateProvider>
      </body>
    </html>
  );
}
