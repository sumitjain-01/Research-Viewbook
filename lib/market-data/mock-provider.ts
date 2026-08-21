import type { Candle, MarketDataProvider, Quote, Range } from './types';
import { RANGE_DAYS } from './types';

/**
 * Deterministic mock market data.
 *
 * The series is a pure function of (ticker, calendar day), so a refresh never
 * changes the chart and the seeded research levels always line up sensibly with
 * the price. Replace this module with a vendor client to go live; nothing
 * outside lib/market-data imports it directly.
 */

/** Baselines chosen to sit near the seeded research levels. */
const BASE: Record<string, { price: number; vol: number; drift: number }> = {
  RELIANCE: { price: 1304, vol: 0.016, drift: 0.0002 },
  TCS: { price: 4120, vol: 0.013, drift: 0.0001 },
  HDFCBANK: { price: 1685, vol: 0.012, drift: 0.00015 },
  ICICIBANK: { price: 1248, vol: 0.013, drift: 0.00025 },
  INFY: { price: 1890, vol: 0.014, drift: 0.0001 },
  NIFTY: { price: 24850, vol: 0.009, drift: 0.0002 },
  BANKNIFTY: { price: 52400, vol: 0.011, drift: 0.00022 },
  SPX: { price: 5720, vol: 0.008, drift: 0.0003 },
  NDX: { price: 20180, vol: 0.011, drift: 0.00035 },
  CRUDE: { price: 74.6, vol: 0.021, drift: -0.0002 },
  GOLD: { price: 2648, vol: 0.011, drift: 0.0004 },
  COPPER: { price: 4.32, vol: 0.017, drift: 0.0001 },
  SILVER: { price: 31.4, vol: 0.019, drift: 0.0003 },
  USDINR: { price: 84.32, vol: 0.003, drift: 0.00008 },
  EURUSD: { price: 1.0842, vol: 0.005, drift: -0.00005 },
  BTC: { price: 68400, vol: 0.032, drift: 0.0008 },
};

const DEFAULT_BASE = { price: 500, vol: 0.015, drift: 0.0001 };

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32 — small, fast, fully deterministic. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box-Muller on a uniform stream, so shocks look like returns, not noise. */
function normal(next: () => number) {
  const u = Math.max(next(), 1e-9);
  const v = Math.max(next(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function isWeekend(d: Date) {
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}

function toISO(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Anchor the walk to today's calendar date so "now" is always the last bar. */
function baseFor(ticker: string) {
  return BASE[ticker.toUpperCase()] ?? DEFAULT_BASE;
}

/**
 * Builds a full 400-trading-day series ending today. Because both the seed and
 * the day count derive from the ticker and the current UTC date, the same
 * request on the same day always returns identical numbers.
 */
function buildSeries(ticker: string): Candle[] {
  const cfg = baseFor(ticker);
  const upper = ticker.toUpperCase();
  const seed = hash(upper);
  const next = rng(seed);

  const totalDays = 400;
  const candles: Candle[] = [];

  // Walk backwards to collect trading days, then simulate forwards.
  const days: Date[] = [];
  const cursor = new Date();
  cursor.setUTCHours(0, 0, 0, 0);
  while (days.length < totalDays) {
    if (!isWeekend(cursor)) days.unshift(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  // Start far enough back that drift lands the last close near cfg.price.
  let price = cfg.price / Math.exp(cfg.drift * totalDays);
  // A slow regime cycle keeps the series from looking like pure noise.
  const phase = (seed % 100) / 100;

  for (let i = 0; i < days.length; i++) {
    const regime = Math.sin((i / totalDays) * Math.PI * 2 * 1.5 + phase * Math.PI * 2);
    const shock = normal(next) * cfg.vol;
    const ret = cfg.drift + regime * cfg.vol * 0.25 + shock;

    const open = price;
    const close = Math.max(price * Math.exp(ret), 0.0001);
    const wick = Math.abs(shock) * price * 0.9 + price * cfg.vol * 0.25;
    const high = Math.max(open, close) + wick * next();
    const low = Math.min(open, close) - wick * next();
    const volume = Math.round((0.6 + next() * 0.9) * 1_000_000 * (1 + Math.abs(shock) * 25));

    candles.push({
      date: toISO(days[i]!),
      open: round(open),
      high: round(high),
      low: round(Math.max(low, 0.0001)),
      close: round(close),
      volume,
    });
    price = close;
  }

  // The regime term makes the walk wander, so normalise the whole series to end
  // at the configured reference price. Levels seeded against that reference then
  // sit sensibly against the chart instead of drifting away from it.
  const last = candles[candles.length - 1]!.close;
  const scale = cfg.price / last;
  if (Number.isFinite(scale) && scale > 0) {
    for (const c of candles) {
      c.open = round(c.open * scale);
      c.high = round(c.high * scale);
      c.low = round(c.low * scale);
      c.close = round(c.close * scale);
    }
  }

  return candles;
}

function round(n: number) {
  return n >= 100 ? Math.round(n * 100) / 100 : Math.round(n * 10000) / 10000;
}

// Cached per process; the key includes the day so the series rolls forward.
const cache = new Map<string, Candle[]>();

function series(ticker: string): Candle[] {
  const key = `${ticker.toUpperCase()}:${toISO(new Date())}`;
  let s = cache.get(key);
  if (!s) {
    s = buildSeries(ticker);
    cache.set(key, s);
  }
  return s;
}

export class MockMarketDataProvider implements MarketDataProvider {
  readonly name = 'mock';

  async getQuote(ticker: string): Promise<Quote | null> {
    const s = series(ticker);
    const last = s[s.length - 1];
    const prev = s[s.length - 2];
    if (!last || !prev) return null;
    const change = last.close - prev.close;
    return {
      ticker: ticker.toUpperCase(),
      price: last.close,
      previousClose: prev.close,
      change: round(change),
      changePct: round((change / prev.close) * 100),
      dayHigh: last.high,
      dayLow: last.low,
      asOf: last.date,
      source: this.name,
    };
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
    const s = series(ticker);
    const days = RANGE_DAYS[range];
    // Calendar days → roughly 5/7 trading days.
    const bars = Math.max(Math.round(days * (5 / 7)), 10);
    return s.slice(Math.max(s.length - bars, 0));
  }

  async getHistorySince(ticker: string, since: Date): Promise<Candle[]> {
    const s = series(ticker);
    const sinceISO = since.toISOString().slice(0, 10);
    return s.filter((c) => c.date >= sinceISO);
  }
}
