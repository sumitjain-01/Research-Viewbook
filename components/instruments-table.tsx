'use client';

import Link from 'next/link';
import { Badge, DirectionBadge } from '@/components/ui/badges';
import { ConsensusBar } from '@/components/consensus';
import { usePrices } from '@/hooks/use-prices';
import { formatPrice, type ConsensusCount } from '@/lib/domain';
import { cn, relativeTime } from '@/lib/utils';

interface InstrumentRow {
  id: string;
  ticker: string;
  name: string;
  currency: string;
  sector: string | null;
  status: string;
  yahooTicker: string | null;
  assetType: { name: string };
  _count: { views: number; discussions: number };
}

interface ConsensusData {
  instrumentId: string;
  consensus: ConsensusCount;
  lastActivity: Date | null;
}

const YAHOO_FALLBACK: Record<string, string> = {
  BANKNIFTY: '^NSEBANK',
  BTC: 'BTC-USD',
  COPPER: 'HG=F',
  CRUDE: 'CL=F',
  EURUSD: 'EURUSD=X',
  GOLD: 'GC=F',
  HDFCBANK: 'HDFCBANK.NS',
  ICICIBANK: 'ICICIBANK.NS',
  INFY: 'INFY.NS',
  NDX: '^NDX',
  NIFTY: '^NSEI',
  RELIANCE: 'RELIANCE.NS',
  SILVER: 'SI=F',
  SPX: '^GSPC',
  TCS: 'TCS.NS',
  USDINR: 'USDINR=X',
  ZEEL: 'ZEEL.BO',
};

function resolveYahooTicker(instrument: InstrumentRow): string | null {
  return instrument.yahooTicker || YAHOO_FALLBACK[instrument.ticker] || null;
}

export function InstrumentsTable({
  instruments,
  consensusMap,
}: {
  instruments: InstrumentRow[];
  consensusMap: Map<string, any>;
}) {
  const yahooTickers = instruments.map((i) => resolveYahooTicker(i));
  const prices = usePrices(yahooTickers);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border/60 bg-muted/30 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            <th className="px-4 py-2.5">Ticker</th>
            <th className="px-4 py-2.5">Name</th>
            <th className="px-4 py-2.5">Type</th>
            <th className="px-4 py-2.5">Sector</th>
            <th className="px-4 py-2.5 text-right">Price</th>
            <th className="px-4 py-2.5 text-right">Chg</th>
            <th className="px-4 py-2.5">Lean</th>
            <th className="px-4 py-2.5">Consensus</th>
            <th className="px-4 py-2.5 text-right">Views</th>
            <th className="px-4 py-2.5 text-right">Discussions</th>
            <th className="px-4 py-2.5 text-right">Last activity</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/40">
          {instruments.map((i) => {
            const c = consensusMap.get(i.id);
            const yt = resolveYahooTicker(i);
            const q = yt ? prices[yt] : undefined;
            const up = (q?.change ?? 0) >= 0;
            return (
              <tr key={i.id} className="hover:bg-muted/30">
                <td className="px-4 py-3">
                  <Link href={`/instruments/${i.ticker}`} className="font-mono text-xs font-semibold hover:underline">
                    {i.ticker}
                  </Link>
                </td>
                <td className="max-w-[220px] truncate px-4 py-3 text-xs">
                  {i.name}
                  {i.status !== 'ACTIVE' ? <Badge variant="muted" className="ml-1.5">Inactive</Badge> : null}
                </td>
                <td className="px-4 py-3"><Badge variant="outline">{i.assetType.name}</Badge></td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{i.sector ?? '—'}</td>
                <td className="tnum px-4 py-3 text-right text-xs">{q ? formatPrice(q.price, i.currency) : '—'}</td>
                <td className={cn('tnum px-4 py-3 text-right text-xs', q ? (up ? 'text-bull' : 'text-bear') : '')}>
                  {q ? `${up ? '+' : ''}${q.change.toFixed(2)}%` : '—'}
                </td>
                <td className="px-4 py-3">
                  {c?.consensus.leaning ? <DirectionBadge direction={c.consensus.leaning} /> : <span className="text-muted-foreground">—</span>}
                </td>
                <td className="px-4 py-3">
                  {c ? <ConsensusBar consensus={c.consensus as any} /> : <span className="text-2xs text-muted-foreground">No views</span>}
                </td>
                <td className="tnum px-4 py-3 text-right text-xs">{i._count.views}</td>
                <td className="tnum px-4 py-3 text-right text-xs">{i._count.discussions}</td>
                <td className="px-4 py-3 text-right text-2xs text-muted-foreground">
                  {c?.lastActivity ? relativeTime(c.lastActivity) : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
