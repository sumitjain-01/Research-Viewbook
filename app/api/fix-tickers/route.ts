import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

const YAHOO_TICKERS: Record<string, string> = {
  BANKNIFTY: '^NSEBANK',
  BTC: 'BTC-USD',
  COPPER: 'HG=F',
  CRUDE: 'CL=F',
  EURUSD: 'EURUSD=X',
  GOLD: 'GC=F',
  HDFCBANK: 'HDFCBANK.NS',
  ICICIBANK: 'ICICIBANK.NS',
  INFY: 'INFY.NS',
  NDX: '^NDX',
  NIFTY: '^NSEI',
  RELIANCE: 'RELIANCE.NS',
  SILVER: 'SI=F',
  SPX: '^GSPC',
  TCS: 'TCS.NS',
  USDINR: 'USDINR=X',
  ZEEL: 'ZEEL.BO',
};

export async function GET() {
  const results: Record<string, string> = {};

  for (const [ticker, yahooTicker] of Object.entries(YAHOO_TICKERS)) {
    const updated = await prisma.instrument.updateMany({
      where: { ticker },
      data: { yahooTicker },
    });
    results[ticker] = `${yahooTicker} (${updated.count} rows)`;
  }

  return NextResponse.json({ updated: results });
}
