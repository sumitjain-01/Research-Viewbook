import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

import { AppProviders, type AnalystOption } from '@/components/providers';
import { AppShell } from '@/components/app-shell';
import { getAnalysts, getInstrumentOptions, getReferenceData } from '@/lib/queries';

const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Research Viewbook — Internal Analyst View & Research Journal',
  description: 'Versioned research knowledge database for an equity research desk.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Loaded once for the shell: the analyst switcher and the quick-add editor
  // both need live reference data, and both must adapt to whatever exists.
  const [analysts, reference, instruments] = await Promise.all([
    getAnalysts(),
    getReferenceData(),
    getInstrumentOptions(),
  ]);

  const analystOptions: AnalystOption[] = analysts.map((a) => ({
    id: a.id,
    name: a.name,
    title: a.title,
    role: a.role,
    avatarColor: a.avatarColor,
    status: a.status,
    teams: a.memberships.map((m) => m.team.name),
  }));

  const editorReference = {
    instruments: instruments.map((i) => ({
      id: i.id, ticker: i.ticker, name: i.name, currency: i.currency, assetType: i.assetType.name, yahooTicker: i.yahooTicker ?? null,
    })),
    timeframes: reference.timeframes.filter((t) => t.status === 'ACTIVE').map((t) => ({ id: t.id, name: t.name })),
    setupTags: reference.setupTags.filter((t) => t.status === 'ACTIVE').map((t) => ({ id: t.id, name: t.name, category: t.category })),
    strategies: reference.strategies,
  };

  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${mono.variable}`}>
      <body>
        <AppProviders analysts={analystOptions}>
          <AppShell reference={editorReference}>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
