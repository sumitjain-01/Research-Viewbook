import { NextRequest, NextResponse } from 'next/server';

// In-memory cache — survives across requests in the same serverless instance
const cache = new Map<string, { price: number; change: number; ts: number }>();
const TTL = 60_000; // 60 seconds

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const tickers = (req.nextUrl.searchParams.get('tickers') ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (!tickers.length) return NextResponse.json({});

  const now = Date.now();
  const result: Record<string, { price: number; change: number }> = {};
  const toFetch: string[] = [];

  for (const t of tickers) {
    const cached = cache.get(t);
    if (cached && now - cached.ts < TTL) {
      result[t] = { price: cached.price, change: cached.change };
    } else {
      toFetch.push(t);
    }
  }

  if (toFetch.length) {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/quote?symbols=${toFetch.join(',')}&fields=regularMarketPrice,regularMarketChangePercent,currency`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = await res.json();
        const quotes: any[] = data?.quoteResponse?.result ?? [];
        for (const q of quotes) {
          if (q.regularMarketPrice != null) {
            const entry = {
              price: q.regularMarketPrice,
              change: q.regularMarketChangePercent ?? 0,
              ts: now,
            };
            cache.set(q.symbol, entry);
            result[q.symbol] = { price: entry.price, change: entry.change };
          }
        }
      }
    } catch {
      // fail silently — prices are decorative, not critical
    }
  }

  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=30' },
  });
}
