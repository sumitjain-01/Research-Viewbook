import { NextRequest, NextResponse } from 'next/server';

const cache = new Map<string, { price: number; change: number; ts: number }>();
const TTL = 60_000;

export const dynamic = 'force-dynamic';

// Maps Yahoo-style tickers to Finnhub symbols
// Finnhub uses: NSE stocks → "NSE:ZEEL", commodities → "OANDA:XAU_USD" etc.
function toFinnhub(yahooTicker: string): string {
  if (yahooTicker.endsWith('.NS')) return `NSE:${yahooTicker.replace('.NS', '')}`;
  if (yahooTicker.endsWith('.BO')) return `BSE:${yahooTicker.replace('.BO', '')}`;
  if (yahooTicker === '^NSEI') return 'NSE:NIFTY50';
  if (yahooTicker === '^NSEBANK') return 'NSE:BANKNIFTY';
  if (yahooTicker === '^GSPC') return 'INDEX:SPX';
  if (yahooTicker === '^NDX') return 'INDEX:NDX';
  if (yahooTicker === 'GC=F') return 'OANDA:XAU_USD';
  if (yahooTicker === 'SI=F') return 'OANDA:XAG_USD';
  if (yahooTicker === 'CL=F') return 'OANDA:USOIL_USD';
  if (yahooTicker === 'HG=F') return 'OANDA:XCU_USD';
  if (yahooTicker === 'EURUSD=X') return 'OANDA:EUR_USD';
  if (yahooTicker === 'INR=X') return 'OANDA:USD_INR';
  if (yahooTicker === 'BTC-USD') return 'BINANCE:BTCUSDT';
  return yahooTicker;
}

async function fetchFinnhub(finnhubTicker: string): Promise<{ price: number; change: number } | null> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(finnhubTicker)}&token=${key}`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return null;
    const d = await res.json();
    if (!d.c || d.c === 0) return null;
    // c = current, pc = previous close → change %
    const changePct = d.pc ? ((d.c - d.pc) / d.pc) * 100 : 0;
    return { price: d.c, change: changePct };
  } catch {
    return null;
  }
}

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

  // Fetch each ticker individually (Finnhub free tier: 60/min, plenty for our use)
  await Promise.all(
    toFetch.map(async (yahooTicker) => {
      const finnhubTicker = toFinnhub(yahooTicker);
      const data = await fetchFinnhub(finnhubTicker);
      if (data) {
        cache.set(yahooTicker, { ...data, ts: now });
        result[yahooTicker] = data;
      }
    }),
  );

  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=30' },
  });
}
