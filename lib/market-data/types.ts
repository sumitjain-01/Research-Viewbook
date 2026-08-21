export interface Candle {
  /** ISO date, YYYY-MM-DD */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Quote {
  ticker: string;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  dayHigh: number;
  dayLow: number;
  asOf: string;
  /** Where the number came from, so the UI can be honest about mock data. */
  source: string;
}

export type Range = '1M' | '3M' | '6M' | '1Y';

export const RANGES: Range[] = ['1M', '3M', '6M', '1Y'];

export const RANGE_DAYS: Record<Range, number> = {
  '1M': 30,
  '3M': 92,
  '6M': 183,
  '1Y': 365,
};

/**
 * Every market-data source implements this. The app only ever talks to the
 * interface, so swapping the mock engine for a real vendor is a one-file change
 * in lib/market-data/index.ts.
 */
export interface MarketDataProvider {
  readonly name: string;
  getQuote(ticker: string): Promise<Quote | null>;
  getQuotes(tickers: string[]): Promise<Record<string, Quote>>;
  getHistory(ticker: string, range: Range): Promise<Candle[]>;
  /**
   * All candles on or after `since`, used by the outcome detector to replay
   * price action from the day a view was filed. Returns an empty array when the
   * ticker is unknown to the provider.
   */
  getHistorySince(ticker: string, since: Date): Promise<Candle[]>;
}
