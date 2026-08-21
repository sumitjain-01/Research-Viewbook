import { NextResponse } from 'next/server';
import { marketData, RANGE_DAYS, type Range } from '@/lib/market-data';

export const dynamic = 'force-dynamic';

/** Price history for the instrument chart. Swapping providers needs no change here. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ticker = searchParams.get('ticker');
  const range = (searchParams.get('range') ?? '3M') as Range;

  if (!ticker || !/^[A-Za-z0-9._&-]{1,30}$/.test(ticker)) {
    return NextResponse.json({ error: 'Invalid ticker' }, { status: 400 });
  }
  if (!(range in RANGE_DAYS)) {
    return NextResponse.json({ error: 'Invalid range' }, { status: 400 });
  }

  try {
    const [candles, quote] = await Promise.all([
      marketData().getHistory(ticker, range),
      marketData().getQuote(ticker),
    ]);
    return NextResponse.json({ candles, quote });
  } catch {
    return NextResponse.json({ error: 'Could not load market data' }, { status: 500 });
  }
}
