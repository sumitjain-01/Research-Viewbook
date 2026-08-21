import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Candle, MarketDataProvider, Quote, Range } from './types';
import { RANGE_DAYS } from './types';

const DATA_DIRS = [
  '/Users/sumitjain/Documents/Positional Strategy/data/ohlcv',
  '/Users/sumitjain/Documents/Positional Strategy/data/ohlcv_us',
];

const READER_SCRIPT = path.join(process.cwd(), 'scripts', 'read-parquet.py');

const cache = new Map<string, { candles: Candle[]; ts: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function findFile(ticker: string): string | null {
  const upper = ticker.toUpperCase();
  // Indian stocks: TICKER.NS_1d.parquet
  const indian = path.join(DATA_DIRS[0]!, `${upper}.NS_1d.parquet`);
  if (existsSync(indian)) return indian;
  // US stocks: TICKER_1d.parquet
  const us = path.join(DATA_DIRS[1]!, `${upper}_1d.parquet`);
  if (existsSync(us)) return us;
  // Try without .NS suffix for Indian
  const plain = path.join(DATA_DIRS[0]!, `${upper}_1d.parquet`);
  if (existsSync(plain)) return plain;
  return null;
}

function readParquet(filePath: string): Promise<Candle[]> {
  const key = filePath;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return Promise.resolve(cached.candles);

  return new Promise((resolve, reject) => {
    execFile('python3', [READER_SCRIPT, filePath], { maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        console.error(`[local-provider] python error for ${filePath}:`, stderr);
        reject(new Error(stderr || err.message));
        return;
      }
      try {
        const rows: Array<{ date: string; open: number; high: number; low: number; close: number; volume: number }> = JSON.parse(stdout);
        const candles: Candle[] = rows.map((r) => ({
          date: r.date,
          open: round(r.open),
          high: round(r.high),
          low: round(r.low),
          close: round(r.close),
          volume: Math.round(r.volume),
        }));
        cache.set(key, { candles, ts: Date.now() });
        resolve(candles);
      } catch (e) {
        reject(e);
      }
    });
  });
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}

export class LocalParquetProvider implements MarketDataProvider {
  readonly name = 'local-parquet';

  /** True when a parquet file exists for this ticker (regardless of date range). */
  hasTicker(ticker: string): boolean {
    return findFile(ticker) !== null;
  }

  async getQuote(ticker: string): Promise<Quote | null> {
    const file = findFile(ticker);
    if (!file) return null;
    try {
      const candles = await readParquet(file);
      if (candles.length < 2) return null;
      const last = candles[candles.length - 1]!;
      const prev = candles[candles.length - 2]!;
      const change = round(last.close - prev.close);
      return {
        ticker: ticker.toUpperCase(),
        price: last.close,
        previousClose: prev.close,
        change,
        changePct: round((change / prev.close) * 100),
        dayHigh: last.high,
        dayLow: last.low,
        asOf: last.date,
        source: this.name,
      };
    } catch {
      return null;
    }
  }

  async getQuotes(tickers: string[]): Promise<Record<string, Quote>> {
    const out: Record<string, Quote> = {};
    const results = await Promise.allSettled(tickers.map((t) => this.getQuote(t)));
    for (let i = 0; i < tickers.length; i++) {
      const r = results[i]!;
      if (r.status === 'fulfilled' && r.value) {
        out[tickers[i]!.toUpperCase()] = r.value;
      }
    }
    return out;
  }

  async getHistory(ticker: string, range: Range): Promise<Candle[]> {
    const file = findFile(ticker);
    if (!file) return [];
    try {
      const candles = await readParquet(file);
      const days = RANGE_DAYS[range];
      const tradingDays = Math.max(Math.round(days * (5 / 7)), 10);
      return candles.slice(Math.max(candles.length - tradingDays, 0));
    } catch {
      return [];
    }
  }

  async getHistorySince(ticker: string, since: Date): Promise<Candle[]> {
    const file = findFile(ticker);
    if (!file) return [];
    try {
      const candles = await readParquet(file);
      const sinceISO = since.toISOString().slice(0, 10);
      return candles.filter((c) => c.date >= sinceISO);
    } catch {
      return [];
    }
  }
}
