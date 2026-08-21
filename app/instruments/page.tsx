import Link from 'next/link';
import { PageHeader } from '@/components/app-shell';
import { Panel, EmptyState } from '@/components/ui/primitives';
import { Badge, DirectionBadge } from '@/components/ui/badges';
import { ConsensusBar, ConsensusTally } from '@/components/consensus';
import { prisma } from '@/lib/db';
import { getConsensusByInstrument } from '@/lib/queries';
import { formatPrice } from '@/lib/domain';
import { cn, relativeTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Instruments — Research Viewbook' };

export default async function InstrumentsPage({
  searchParams,
}: {
  searchParams: { assetTypeId?: string; q?: string };
}) {
  const [assetTypes, instruments, consensusRows] = await Promise.all([
    prisma.assetType.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.instrument.findMany({
      where: {
        ...(searchParams.assetTypeId ? { assetTypeId: searchParams.assetTypeId } : {}),
        ...(searchParams.q
          ? { OR: [{ ticker: { contains: searchParams.q } }, { name: { contains: searchParams.q } }, { aliases: { contains: searchParams.q } }] }
          : {}),
      },
      include: {
        assetType: true,
        _count: { select: { views: true, discussions: true } },
      },
      orderBy: [{ status: 'asc' }, { ticker: 'asc' }],
    }),
    getConsensusByInstrument(),
  ]);

  const consensusMap = new Map(consensusRows.map((c) => [c.instrumentId, c]));

  // Fetch live prices from Yahoo Finance via our /api/prices route
  const yahooTickers = instruments.map((i) => i.yahooTicker).filter(Boolean) as string[];
  let liveQuotes: Record<string, { price: number; change: number }> = {};
  if (yahooTickers.length) {
    try {
      const base = process.env.NEXTAUTH_URL ?? 'http://localhost:3000';
      const res = await fetch(`${base}/api/prices?tickers=${yahooTickers.join(',')}`, { cache: 'no-store' });
      if (res.ok) liveQuotes = await res.json();
    } catch { /* fail silently */ }
  }
  // Build a map from instrument.ticker → live price data
  const quotes: Record<string, { price: number; change: number } | undefined> = {};
  for (const i of instruments) {
    if (i.yahooTicker && liveQuotes[i.yahooTicker]) {
      quotes[i.ticker] = liveQuotes[i.yahooTicker];
    }
  }

  return (
    <>
      <PageHeader
        title="Instruments"
        description={`${instruments.length} instrument${instruments.length === 1 ? '' : 's'} under coverage`}
      >
        <div className="flex items-center gap-1 overflow-x-auto px-4 pb-3 md:px-6">
          <FilterLink href="/instruments" label="All" active={!searchParams.assetTypeId} />
          {assetTypes.map((t) => (
            <FilterLink
              key={t.id}
              href={`/instruments?assetTypeId=${t.id}`}
              label={t.name}
              active={searchParams.assetTypeId === t.id}
            />
          ))}
        </div>
      </PageHeader>

      <div className="p-4 md:p-6">
        <Panel>
          {instruments.length === 0 ? (
            <EmptyState title="No instruments match these filters." description="Adjust the asset type filter, or add an instrument in Settings." />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ticker</th>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Sector</th>
                    <th className="text-right">Price</th>
                    <th className="text-right">Chg</th>
                    <th>Lean</th>
                    <th className="w-[140px]">Consensus</th>
                    <th className="text-right">Views</th>
                    <th className="text-right">Discussions</th>
                    <th className="text-right">Last activity</th>
                  </tr>
                </thead>
                <tbody>
                  {instruments.map((i) => {
                    const c = consensusMap.get(i.id);
                    const q = quotes[i.ticker];
                    const up = (q?.change ?? 0) >= 0;
                    return (
                      <tr key={i.id}>
                        <td>
                          <Link href={`/instruments/${i.ticker}`} className="font-mono text-xs font-semibold hover:underline">
                            {i.ticker}
                          </Link>
                        </td>
                        <td className="max-w-[220px] truncate text-xs">
                          {i.name}
                          {i.status !== 'ACTIVE' ? <Badge variant="muted" className="ml-1.5">Inactive</Badge> : null}
                        </td>
                        <td><Badge variant="outline">{i.assetType.name}</Badge></td>
                        <td className="text-xs text-muted-foreground">{i.sector ?? '—'}</td>
                        <td className="tnum text-right text-xs">{q ? formatPrice(q.price, i.currency) : '—'}</td>
                        <td className={cn('tnum text-right text-xs', up ? 'text-bull' : 'text-bear')}>
                          {q ? `${up ? '+' : ''}${q.change.toFixed(2)}%` : '—'}
                        </td>
                        <td>{c?.consensus.leaning ? <DirectionBadge direction={c.consensus.leaning} /> : <span className="text-2xs text-muted-foreground">—</span>}</td>
                        <td>
                          {c ? (
                            <div>
                              <ConsensusTally consensus={c.consensus} />
                              <ConsensusBar consensus={c.consensus} height="sm" className="mt-1" />
                            </div>
                          ) : (
                            <span className="text-2xs text-muted-foreground">No views</span>
                          )}
                        </td>
                        <td className="tnum text-right text-xs">{i._count.views}</td>
                        <td className="tnum text-right text-xs">{i._count.discussions}</td>
                        <td className="text-right text-2xs text-muted-foreground">
                          {c ? relativeTime(c.lastActivity) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

function FilterLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        'shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-2xs transition-colors',
        active ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-accent/50',
      )}
    >
      {label}
    </Link>
  );
}
