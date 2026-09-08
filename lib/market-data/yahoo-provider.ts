import type { Candle, MarketDataProvider, Quote, Range } from './types';
import { RANGE_DAYS } from './types';

const YAHOO_FALLBACK: Record<string, string> = {
  BANKNIFTY: '^NSEBANK',
  BTC: 'BTC-USD',
  COPPER: 'HG=F',
  CRUDE: 'CL=F',
  EURUSD: 'EURUSD=X',
  GOLD: 'GC=F',
  HDFCBANK: 'HDFCBANK.NS',
  HINDCOPPER: 'HINDCOPPER.NS',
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

// In-memory cache: ticker → { candles, ts }
const historyCache = new Map<string, { candles: Candle[]; ts: number }>();
const CACHE_TTL = 10 * 60 * 1000; // 10 min

async function fetchYahooHistory(yahooSymbol: string, period1: number, period2: number): Promise<Candle[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&period1=${period1}&period2=${period2}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) return [];
  const data = await res.json();
  const result = data?.chart?.result?.[0];
  if (!result) return [];

  const timestamps: number[] = result.timestamp ?? [];
  const ohlcv = result.indicators?.quote?.[0];
  if (!ohlcv || !timestamps.length) return [];

  const candles: Candle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const open = ohlcv.open?.[i];
    const high = ohlcv.high?.[i];
    const low = ohlcv.low?.[i];
    const close = ohlcv.close?.[i];
    const volume = ohlcv.volume?.[i] ?? 0;
    if (open == null || high == null || low == null || close == null) continue;
    const date = new Date(timestamps[i]! * 1000).toISOString().slice(0, 10);
    candles.push({ date, open, high, low, close, volume });
  }
  return candles;
}

function resolveSymbol(ticker: string): string {
  return YAHOO_FALLBACK[ticker.toUpperCase()] ?? ticker;
}

export class YahooMarketDataProvider implements MarketDataProvider {
  readonly name = 'yahoo';

  async getQuote(ticker: string): Promise<Quote | null> {
    const symbol = resolveSymbol(ticker);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!res.ok) return null;
      const data = await res.json();
      const meta = data?.chart?.result?.[0]?.meta;
      if (!meta?.regularMarketPrice) return null;
      const prev = meta.previousClose ?? meta.chartPreviousClose ?? meta.regularMarketPrice;
      const changePct = prev ? ((meta.regularMarketPrice - prev) / prev) * 100 : 0;
      return {
        ticker,
        price: meta.regularMarketPrice,
        previousClose: prev,
        change: meta.regularMarketPrice - prev,
        changePct,
        dayHigh: meta.regularMarketDayHigh ?? meta.regularMarketPrice,
        dayLow: meta.regularMarketDayLow ?? meta.regularMarketPrice,
        asOf: new Date().toISOString(),
        source: 'yahoo',
      };
    } catch {
      return null;
    }
  }

  async getQuotes(tickers: string[]): Promise<Record<string, Quote>> {
    const out: Record<string, Quote> = {};
    for (const t of tickers) {
      const q = await this.getQuote(t);
      if (q) out[t.toUpperCase()] = q;
    }
    return out;
  }

  async getHistory(ticker: string, range: Range): Promise<Candle[]> {
    const days = RANGE_DAYS[range];
    const period2 = Math.floor(Date.now() / 1000);
    const period1 = period2 - days * 86400;
    return this._fetchCached(ticker, period1, period2);
  }

  async getHistorySince(ticker: string, since: Date): Promise<Candle[]> {
    const period1 = Math.floor(since.getTime() / 1000);
    const period2 = Math.floor(Date.now() / 1000);
    return this._fetchCached(ticker, period1, period2);
  }

  private async _fetchCached(ticker: string, period1: number, period2: number): Promise<Candle[]> {
    const cacheKey = `${ticker}:${period1}`;
    const cached = historyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.candles;
    const symbol = resolveSymbol(ticker);
    try {
      const candles = await fetchYahooHistory(symbol, period1, period2);
      historyCache.set(cacheKey, { candles, ts: Date.now() });
      return candles;
    } catch {
      return [];
    }
  }
}
