import { NextRequest, NextResponse } from 'next/server';
import YahooFinanceModule from 'yahoo-finance2';

// yahoo-finance2 exports differ between CJS/ESM — normalize to an instance
const YF = (YahooFinanceModule as any).default ?? YahooFinanceModule;
const yahooFinance = typeof YF === 'function' ? new YF() : YF;

const cache = new Map<string, { price: number; change: number; ts: number }>();
const TTL = 60_000;

export const dynamic = 'force-dynamic';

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
      const q = await yahooFinance.quote(ticker, {}, { validateResult: false }) as any;
      if (q?.regularMarketPrice) {
        const entry = {
          price: q.regularMarketPrice as number,
          change: (q.regularMarketChangePercent ?? 0) as number,
          ts: now,
        };
        cache.set(ticker, entry);
        result[ticker] = { price: entry.price, change: entry.change };
      } else {
        errors[ticker] = 'no regularMarketPrice';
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
