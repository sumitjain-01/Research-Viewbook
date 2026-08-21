import * as React from 'react';
import { Badge } from '@/components/ui/badges';
import { formatPrice } from '@/lib/domain';
import { cn } from '@/lib/utils';
import type { Quote } from '@/lib/market-data/types';

export function InstrumentHeader({
  instrument,
  quote,
  actions,
}: {
  instrument: {
    ticker: string;
    name: string;
    currency: string;
    exchange: string | null;
    market: string | null;
    sector: string | null;
    country: string | null;
    status: string;
    assetType: { name: string };
  };
  quote: Quote | null;
  actions?: React.ReactNode;
}) {
  const up = (quote?.change ?? 0) >= 0;
  return (
    <div className="border-b border-border bg-card/40">
      <div className="flex flex-col gap-4 px-4 py-4 md:flex-row md:items-start md:justify-between md:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold uppercase tracking-tight">{instrument.name}</h1>
            <Badge variant="default" className="font-mono">{instrument.ticker}</Badge>
            <Badge variant="outline">{instrument.assetType.name}</Badge>
            {instrument.status !== 'ACTIVE' ? <Badge variant="muted">Inactive</Badge> : null}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {instrument.exchange ? <span>{instrument.exchange}</span> : null}
            {instrument.market ? <span>· {instrument.market}</span> : null}
            {instrument.sector ? <span>· {instrument.sector}</span> : null}
            {instrument.country ? <span>· {instrument.country}</span> : null}
            <span>· {instrument.currency}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {quote ? (
            <div className="text-right">
              <div className="tnum text-2xl font-semibold leading-none">{formatPrice(quote.price, instrument.currency)}</div>
              <div className={cn('tnum mt-1 text-xs', up ? 'text-bull' : 'text-bear')}>
                {up ? '+' : ''}
                {quote.change.toFixed(2)} ({up ? '+' : ''}
                {quote.changePct.toFixed(2)}%)
              </div>
              <div className="mt-0.5 text-2xs text-muted-foreground">Mock feed · {quote.asOf}</div>
            </div>
          ) : null}
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      </div>
    </div>
  );
}
