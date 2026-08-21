'use client';

import * as React from 'react';

export type PriceData = Record<string, { price: number; change: number }>;

// Shared cache so multiple components don't duplicate fetches
const cache: { data: PriceData; ts: number } = { data: {}, ts: 0 };
const STALE = 60_000;

export function usePrices(yahooTickers: (string | null | undefined)[]): PriceData {
  const tickers = yahooTickers.filter((t): t is string => Boolean(t));
  const key = tickers.slice().sort().join(',');

  const [prices, setPrices] = React.useState<PriceData>(() => {
    // Pre-populate from cache if fresh
    if (Date.now() - cache.ts < STALE) return cache.data;
    return {};
  });

  React.useEffect(() => {
    if (!tickers.length) return;
    // Return cached data immediately if fresh
    if (Date.now() - cache.ts < STALE) {
      setPrices(cache.data);
      return;
    }
    fetch(`/api/prices?tickers=${encodeURIComponent(key)}`)
      .then((r) => r.json())
      .then((data: PriceData) => {
        cache.data = { ...cache.data, ...data };
        cache.ts = Date.now();
        setPrices({ ...cache.data });
      })
      .catch(() => undefined);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return prices;
}
