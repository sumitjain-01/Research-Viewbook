import { NextRequest, NextResponse } from 'next/server';
import yahooFinance from 'yahoo-finance2';

const cache = new Map<string, { price: number; change: number; ts: number }>();
const TTL = 60_000;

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
    await Promise.all(
      toFetch.map(async (ticker) => {
        try {
          const q = await yahooFinance.quote(ticker, {}, { validateResult: false }) as any;
          if (q?.regularMarketPrice) {
            const entry = {
              price: q.regularMarketPrice as number,
              change: (q.regularMarketChangePercent ?? 0) as number,
              ts: now,
            };
            cache.set(ticker, entry);
            result[ticker] = { price: entry.price, change: entry.change };
          }
        } catch {
          // fail silently — prices are decorative, not critical
        }
      }),
    );
  }

  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=30' },
  });
}
