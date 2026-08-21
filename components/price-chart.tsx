'use client';

import * as React from 'react';
import {
  Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPrice } from '@/lib/domain';
import type { Candle, Quote, Range } from '@/lib/market-data/types';

const RANGES: Range[] = ['1M', '3M', '6M', '1Y'];

export interface LevelOverlay {
  entry?: number | null;
  stopLoss?: number | null;
  target?: number | null;
  label?: string;
}

/**
 * Deterministic mock price history with the analyst's levels overlaid, so a
 * setup can be judged against where price actually is.
 */
export function PriceChart({
  ticker,
  yahooTicker,
  currency,
  levels,
  className,
  height = 300,
  defaultRange = '3M',
}: {
  ticker: string;
  yahooTicker?: string | null;
  currency: string;
  levels?: LevelOverlay | null;
  className?: string;
  height?: number;
  defaultRange?: Range;
}) {
  const [range, setRange] = React.useState<Range>(defaultRange);
  const [candles, setCandles] = React.useState<Candle[]>([]);
  const [quote, setQuote] = React.useState<Quote | null>(null);
  const [livePrice, setLivePrice] = React.useState<{ price: number; change: number } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    fetch(`/api/market?ticker=${encodeURIComponent(ticker)}&range=${range}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('failed'))))
      .then((d) => {
        if (cancelled) return;
        setCandles(d.candles ?? []);
        setQuote(d.quote ?? null);
      })
      .catch(() => !cancelled && setError(true))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [ticker, range]);

  // Fetch real price from Yahoo Finance if yahooTicker is available
  React.useEffect(() => {
    if (!yahooTicker) return;
    fetch(`/api/prices?tickers=${encodeURIComponent(yahooTicker)}`)
      .then((r) => r.json())
      .then((data) => { if (data[yahooTicker]) setLivePrice(data[yahooTicker]); })
      .catch(() => undefined);
  }, [yahooTicker]);

  const overlayValues = [levels?.entry, levels?.stopLoss, levels?.target].filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v),
  );

  const domain = React.useMemo<[number, number]>(() => {
    if (!candles.length) return [0, 1];
    const lows = candles.map((c) => c.low);
    const highs = candles.map((c) => c.high);
    let min = Math.min(...lows, ...overlayValues);
    let max = Math.max(...highs, ...overlayValues);
    const pad = (max - min) * 0.06 || max * 0.02;
    min -= pad;
    max += pad;
    return [min, max];
  }, [candles, overlayValues]);

  const up = (quote?.change ?? 0) >= 0;
  const stroke = up ? 'hsl(var(--bull))' : 'hsl(var(--bear))';

  return (
    <div className={cn('panel', className)}>
      <div className="panel-header">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 className="panel-title">Price</h2>
          {(livePrice || quote) ? (() => {
            const displayPrice = livePrice?.price ?? quote?.price ?? 0;
            const displayChangePct = livePrice?.change ?? quote?.changePct ?? 0;
            const isUp = displayChangePct >= 0;
            return (
              <>
                <span className="tnum text-sm font-semibold">{formatPrice(displayPrice, currency)}</span>
                <span className={cn('tnum text-xs', isUp ? 'text-bull' : 'text-bear')}>
                  {isUp ? '+' : ''}{displayChangePct.toFixed(2)}%
                </span>
                {livePrice && <span className="text-2xs text-muted-foreground">live</span>}
              </>
            );
          })() : null}
        </div>
        <div className="flex items-center gap-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={cn(
                'rounded px-1.5 py-0.5 text-2xs font-medium transition-colors',
                range === r ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent/50',
              )}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="relative p-3" style={{ height }}>
        {loading ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        ) : error || !candles.length ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Price history is unavailable for {ticker}.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={candles} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
              <defs>
                <linearGradient id={`grad-${ticker}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={stroke} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={stroke} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="2 4" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                tickLine={false}
                axisLine={{ stroke: 'hsl(var(--border))' }}
                minTickGap={40}
                tickFormatter={(d: string) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
              />
              <YAxis
                domain={domain}
                orientation="right"
                width={64}
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => (v >= 1000 ? v.toFixed(0) : v.toFixed(2))}
              />
              <Tooltip
                contentStyle={{
                  background: 'hsl(var(--popover))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: 6,
                  fontSize: 11,
                }}
                labelFormatter={(d) => new Date(String(d)).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                formatter={(value: number, name: string) => [formatPrice(value, currency), name === 'close' ? 'Close' : name]}
              />
              <Area type="monotone" isAnimationActive={false} dataKey="close" stroke={stroke} strokeWidth={1.5} fill={`url(#grad-${ticker})`} dot={false} />

              {levels?.entry != null ? (
                <ReferenceLine
                  y={levels.entry}
                  stroke="hsl(var(--muted-foreground))"
                  strokeDasharray="4 3"
                  label={{ value: 'ENTRY', position: 'insideTopLeft', fontSize: 9, fill: 'hsl(var(--muted-foreground))' }}
                />
              ) : null}
              {levels?.stopLoss != null ? (
                <ReferenceLine
                  y={levels.stopLoss}
                  stroke="hsl(var(--bear))"
                  strokeDasharray="4 3"
                  label={{ value: 'STOP', position: 'insideTopLeft', fontSize: 9, fill: 'hsl(var(--bear))' }}
                />
              ) : null}
              {levels?.target != null ? (
                <ReferenceLine
                  y={levels.target}
                  stroke="hsl(var(--bull))"
                  strokeDasharray="4 3"
                  label={{ value: 'TARGET', position: 'insideTopLeft', fontSize: 9, fill: 'hsl(var(--bull))' }}
                />
              ) : null}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="border-t border-border px-3 py-1.5 text-2xs text-muted-foreground">
        {quote?.source === 'local-parquet' ? 'Local OHLCV data' : 'Mock series (no local data found for this ticker)'}
        {levels?.label ? <span className="ml-2"> · Levels shown: {levels.label}</span> : null}
      </div>
    </div>
  );
}
