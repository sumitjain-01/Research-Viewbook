import { NextRequest, NextResponse } from 'next/server';

const cache = new Map<string, { price: number; change: number; ts: number }>();
const TTL = 60_000;

export const dynamic = 'force-dynamic';

async function fetchYahooQuote(ticker: string): Promise<{ price: number; change: number } | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1d`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const meta = data?.chart?.result?.[0]?.meta;
  if (!meta?.regularMarketPrice) return null;
  return {
    price: meta.regularMarketPrice,
    change: meta.previousClose
      ? ((meta.regularMarketPrice - meta.previousClose) / meta.previousClose) * 100
      : 0,
  };
}

export async function GET(req: NextRequest) {
  const tickers = (req.nextUrl.searchParams.get('tickers') ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (!tickers.length) return NextResponse.json({});

  const debug = req.nextUrl.searchParams.get('debug') === '1';
  const now = Date.now();
  const result: Record<string, { price: number; change: number }> = {};
  const errors: Record<string, string> = {};
  const toFetch: string[] = [];

  for (const t of tickers) {
    const cached = cache.get(t);
    if (cached && now - cached.ts < TTL) {
      result[t] = { price: cached.price, change: cached.change };
    } else {
      toFetch.push(t);
    }
  }

  for (const ticker of toFetch) {
    try {
      const q = await fetchYahooQuote(ticker);
      if (q) {
        cache.set(ticker, { ...q, ts: now });
        result[ticker] = q;
      } else {
        errors[ticker] = 'no data returned';
      }
    } catch (err) {
      errors[ticker] = err instanceof Error ? err.message : String(err);
    }
  }

  if (debug) {
    return NextResponse.json({ result, errors, fetched: toFetch, cached: tickers.filter((t) => !toFetch.includes(t)) });
  }

  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=30' },
  });
}
