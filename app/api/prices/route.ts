import { NextRequest, NextResponse } from 'next/server';

const cache = new Map<string, { price: number; change: number; ts: number }>();
const TTL = 60_000;

export const dynamic = 'force-dynamic';

// Yahoo Finance crumb cache (valid ~1hr per cookie session)
let yfCookie = '';
let yfCrumb = '';
let yfCrumbTs = 0;

async function getYahooCrumb(): Promise<{ cookie: string; crumb: string } | null> {
  const now = Date.now();
  if (yfCrumb && now - yfCrumbTs < 50 * 60 * 1000) return { cookie: yfCookie, crumb: yfCrumb };

  try {
    // Step 1: get a session cookie
    const cookieRes = await fetch('https://finance.yahoo.com/', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120' },
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
    });
    const setCookie = cookieRes.headers.get('set-cookie') ?? '';
    // Extract just the essential cookies
    const cookies = setCookie.split(',')
      .map((c) => c.trim().split(';')[0])
      .filter((c) => c.includes('='))
      .join('; ');

    // Step 2: get crumb
    const crumbRes = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120',
        'Cookie': cookies,
      },
      signal: AbortSignal.timeout(5000),
    });
    const crumb = await crumbRes.text();
    if (!crumb || crumb.includes('<')) return null;

    yfCookie = cookies;
    yfCrumb = crumb.trim();
    yfCrumbTs = now;
    return { cookie: yfCookie, crumb: yfCrumb };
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

  if (toFetch.length) {
    try {
      const session = await getYahooCrumb();
      const url = session
        ? `https://query2.finance.yahoo.com/v8/finance/quote?symbols=${toFetch.join(',')}&crumb=${encodeURIComponent(session.crumb)}`
        : `https://query1.finance.yahoo.com/v8/finance/quote?symbols=${toFetch.join(',')}`;

      const headers: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120',
        'Accept': 'application/json',
      };
      if (session) headers['Cookie'] = session.cookie;

      const res = await fetch(url, { headers, signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const data = await res.json();
        const quotes: any[] = data?.quoteResponse?.result ?? [];
        for (const q of quotes) {
          if (q.regularMarketPrice != null) {
            const entry = { price: q.regularMarketPrice, change: q.regularMarketChangePercent ?? 0, ts: now };
            cache.set(q.symbol, entry);
            result[q.symbol] = { price: entry.price, change: entry.change };
          }
        }
      }
    } catch {
      // fail silently
    }
  }

  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=30' },
  });
}
