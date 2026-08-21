import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  if (q.length < 2) return NextResponse.json([]);

  try {
    const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&enableFuzzyQuery=false&quotesQueryId=tss_match_phrase_query`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return NextResponse.json([]);
    const data = await res.json();
    const quotes: any[] = data?.quotes ?? [];

    // Filter to tradeable securities only
    const allowed = new Set(['EQUITY', 'INDEX', 'MUTUALFUND', 'ETF', 'FUTURE', 'CURRENCY', 'CRYPTOCURRENCY', 'COMMODITY']);
    return NextResponse.json(
      quotes
        .filter((q) => allowed.has(q.quoteType) && q.symbol && (q.shortname || q.longname))
        .slice(0, 8)
        .map((q) => ({
          symbol: q.symbol as string,
          name: (q.shortname || q.longname) as string,
          type: q.quoteType as string,
          exchange: (q.exchange ?? '') as string,
        })),
    );
  } catch {
    return NextResponse.json([]);
  }
}
