'use client';

import Link from 'next/link';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { DirectionBadge, StatusBadge, ConvictionMeter } from '@/components/ui/badges';
import { usePrices } from '@/hooks/use-prices';
import { formatPrice, formatNumber } from '@/lib/domain';
import { cn } from '@/lib/utils';

interface OpenView {
  id: string;
  currentStatus: string;
  instrument: { ticker: string; name: string; currency: string; yahooTicker?: string | null };
  analyst: { name: string };
  currentVersion: {
    direction: string;
    entry: number | null;
    stopLoss: number | null;
    target: number | null;
    conviction: number | null;
    timeframe: { name: string };
  } | null;
}

function PriceBadge({
  price,
  change,
  entry,
  stop,
  target,
  direction,
  currency,
}: {
  price: number;
  change: number;
  entry: number | null;
  stop: number | null;
  target: number | null;
  direction: string;
  currency: string;
}) {
  // Figure out proximity tone
  let tone: 'bull' | 'bear' | 'neutral' = 'neutral';
  if (entry != null && stop != null && target != null) {
    const span = Math.abs(target - stop);
    if (span > 0) {
      const toTarget = Math.abs(target - price) / span;
      const toStop = Math.abs(stop - price) / span;
      if (toTarget < 0.15) tone = 'bull';
      else if (toStop < 0.15) tone = 'bear';
    }
  }

  return (
    <div className="flex flex-col items-end">
      <span className={cn(
        'tnum text-xs font-bold',
        tone === 'bull' && 'text-bull',
        tone === 'bear' && 'text-bear',
        tone === 'neutral' && 'text-foreground',
      )}>
        {formatPrice(price, currency)}
      </span>
      <span className={cn(
        'flex items-center gap-0.5 text-2xs font-semibold',
        change >= 0 ? 'text-bull' : 'text-bear',
      )}>
        {change >= 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
        {change >= 0 ? '+' : ''}{formatNumber(change, 2)}%
      </span>
    </div>
  );
}

export function OpenTradesTable({ views }: { views: OpenView[] }) {
  const yahooTickers = views.map((v) => v.instrument.yahooTicker ?? null);
  const prices = usePrices(yahooTickers);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border/60 bg-muted/30">
            <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Instrument</th>
            <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Live Price</th>
            <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Analyst</th>
            <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Direction</th>
            <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Timeframe</th>
            <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Entry</th>
            <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Stop</th>
            <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Target</th>
            <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Conv.</th>
            <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/40">
          {views.map((v) => {
            const ver = v.currentVersion;
            const yt = v.instrument.yahooTicker;
            const liveData = yt ? prices[yt] : undefined;
            return (
              <tr key={v.id} className="group transition-colors hover:bg-muted/30">
                <td className="px-4 py-3">
                  <Link href={`/views/${v.id}`} className="flex flex-col hover:underline">
                    <span className="font-mono text-sm font-bold text-foreground">{v.instrument.ticker}</span>
                    <span className="text-2xs text-muted-foreground">{v.instrument.name}</span>
                  </Link>
                </td>
                <td className="px-4 py-3 text-right">
                  {liveData ? (
                    <PriceBadge
                      price={liveData.price}
                      change={liveData.change}
                      entry={ver?.entry ?? null}
                      stop={ver?.stopLoss ?? null}
                      target={ver?.target ?? null}
                      direction={ver?.direction ?? 'BULLISH'}
                      currency={v.instrument.currency}
                    />
                  ) : (
                    <span className="text-2xs text-muted-foreground/40">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{v.analyst.name}</td>
                <td className="px-4 py-3">
                  {ver ? <DirectionBadge direction={ver.direction} /> : '—'}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-md bg-muted/60 px-2 py-0.5 text-2xs font-semibold text-muted-foreground">
                    {ver?.timeframe.name ?? '—'}
                  </span>
                </td>
                <td className="tnum px-4 py-3 text-right text-xs font-medium text-foreground">
                  {formatPrice(ver?.entry ?? null, v.instrument.currency)}
                </td>
                <td className="tnum px-4 py-3 text-right text-xs font-semibold text-bear">
                  {formatPrice(ver?.stopLoss ?? null, v.instrument.currency)}
                </td>
                <td className="tnum px-4 py-3 text-right text-xs font-semibold text-bull">
                  {formatPrice(ver?.target ?? null, v.instrument.currency)}
                </td>
                <td className="px-4 py-3">
                  <ConvictionMeter value={ver?.conviction ?? null} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={v.currentStatus} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
