import { LocalParquetProvider } from './local-provider';
import { YahooMarketDataProvider } from './yahoo-provider';
import type { MarketDataProvider, Quote } from './types';

export * from './types';

const localProvider = new LocalParquetProvider();
const yahooProvider = new YahooMarketDataProvider();

/**
 * Tries local parquet files first (dev/local). Falls back to Yahoo Finance
 * for live quotes and history on Vercel where no parquet files exist.
 */
class HybridProvider implements MarketDataProvider {
  readonly name = 'hybrid';

  async getQuote(ticker: string): Promise<Quote | null> {
    const local = await localProvider.getQuote(ticker);
    if (local) return local;
    return yahooProvider.getQuote(ticker);
  }

  async getQuotes(tickers: string[]): Promise<Record<string, Quote>> {
    const out: Record<string, Quote> = {};
    for (const t of tickers) {
      const q = await this.getQuote(t);
      if (q) out[t.toUpperCase()] = q;
    }
    return out;
  }

  async getHistory(ticker: string, range: import('./types').Range): Promise<import('./types').Candle[]> {
    if (localProvider.hasTicker(ticker)) return localProvider.getHistory(ticker, range);
    return yahooProvider.getHistory(ticker, range);
  }

  async getHistorySince(ticker: string, since: Date): Promise<import('./types').Candle[]> {
    if (localProvider.hasTicker(ticker)) return localProvider.getHistorySince(ticker, since);
    return yahooProvider.getHistorySince(ticker, since);
  }
}

const provider: MarketDataProvider = new HybridProvider();

export function marketData(): MarketDataProvider {
  return provider;
}

export const MARKET_DATA_IS_MOCK = false;
