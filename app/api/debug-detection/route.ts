import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

const YAHOO_FALLBACK: Record<string, string> = {
  BANKNIFTY: '^NSEBANK', BTC: 'BTC-USD', COPPER: 'HG=F', CRUDE: 'CL=F',
  EURUSD: 'EURUSD=X', GOLD: 'GC=F', HDFCBANK: 'HDFCBANK.NS',
  HINDCOPPER: 'HINDCOPPER.NS', ICICIBANK: 'ICICIBANK.NS', INFY: 'INFY.NS',
  NDX: '^NDX', NIFTY: '^NSEI', RELIANCE: 'RELIANCE.NS', SILVER: 'SI=F',
  SPX: '^GSPC', TCS: 'TCS.NS', USDINR: 'USDINR=X', ZEEL: 'ZEEL.BO',
};

function resolveSymbol(ticker: string, yahooTicker: string | null): string {
  if (yahooTicker) return yahooTicker;
  return YAHOO_FALLBACK[ticker.toUpperCase()] ?? ticker;
}

async function fetchCandles(symbol: string, since: Date) {
  const period1 = Math.floor(since.getTime() / 1000);
  const period2 = Math.floor(Date.now() / 1000);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&period1=${period1}&period2=${period2}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) return { error: `HTTP ${res.status}`, candles: [] };
  const data = await res.json() as any;
  const result = data?.chart?.result?.[0];
  if (!result) return { error: 'no result in response', candles: [] };
  const timestamps: number[] = result.timestamp ?? [];
  const ohlcv = result.indicators?.quote?.[0];
  if (!ohlcv || !timestamps.length) return { error: 'no candle data', candles: [] };
  const candles = [];
  for (let i = 0; i < timestamps.length; i++) {
    const h = ohlcv.high?.[i], l = ohlcv.low?.[i], c = ohlcv.close?.[i];
    if (h == null || l == null || c == null) continue;
    candles.push({ date: new Date(timestamps[i]! * 1000).toISOString().slice(0, 10), high: h, low: l, close: c });
  }
  return { error: null, candles };
}

export async function GET() {
  const views = await prisma.view.findMany({
    where: { currentStatus: { in: ['PENDING', 'ACTIVE'] } },
    include: {
      instrument: { select: { ticker: true, yahooTicker: true, name: true } },
      currentVersion: { select: { direction: true, entry: true, stopLoss: true, stopLossType: true, target: true } },
    },
  });

  const results = [];

  for (const v of views) {
    const ver = v.currentVersion;
    const symbol = resolveSymbol(v.instrument.ticker, v.instrument.yahooTicker);
    const { error, candles } = await fetchCandles(symbol, v.createdAt);
    const last = candles[candles.length - 1];

    let detectedStatus = v.currentStatus;
    let slHitDate = null;
    let targetHitDate = null;
    let triggerDate = null;

    if (ver && ver.entry != null && ver.stopLoss != null && ver.target != null) {
      const bullish = ver.direction === 'BULLISH';
      const closing = ver.stopLossType === 'CLOSING';
      let triggered = false;
      for (const c of candles) {
        if (!triggered) {
          if (bullish ? c.high >= ver.entry : c.low <= ver.entry) { triggered = true; triggerDate = c.date; }
          else continue;
        }
        const stopHit = closing ? (bullish ? c.close <= ver.stopLoss : c.close >= ver.stopLoss)
                                 : (bullish ? c.low <= ver.stopLoss : c.high >= ver.stopLoss);
        const tgtHit = bullish ? c.high >= ver.target : c.low <= ver.target;
        if (stopHit && !slHitDate) slHitDate = c.date;
        if (tgtHit && !targetHitDate) targetHitDate = c.date;
      }
      detectedStatus = slHitDate ? 'STOP_HIT' : targetHitDate ? 'TARGET_HIT' : triggered ? 'ACTIVE' : 'PENDING';
    }

    results.push({
      ticker: v.instrument.ticker,
      name: v.instrument.name,
      symbol,
      currentStatus: v.currentStatus,
      detectedStatus,
      needsUpdate: detectedStatus !== v.currentStatus,
      direction: ver?.direction,
      entry: ver?.entry,
      stopLoss: ver?.stopLoss,
      stopLossType: ver?.stopLossType,
      target: ver?.target,
      filedOn: v.createdAt.toISOString().slice(0, 10),
      candleCount: candles.length,
      lastClose: last?.close ?? null,
      lastDate: last?.date ?? null,
      fetchError: error,
      triggerDate,
      slHitDate,
      targetHitDate,
    });
  }

  return NextResponse.json(results, { status: 200 });
}
