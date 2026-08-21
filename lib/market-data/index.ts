import { LocalParquetProvider } from './local-provider';
import { MockMarketDataProvider } from './mock-provider';
import type { MarketDataProvider, Quote } from './types';

export * from './types';

const localProvider = new LocalParquetProvider();
const mockProvider = new MockMarketDataProvider();

/**
 * Tries the local parquet files first. If no file exists for the ticker,
 * falls back to the deterministic mock so charts are never empty.
 */
class HybridProvider implements MarketDataProvider {
  readonly name = 'hybrid';

  async getQuote(ticker: string): Promise<Quote | null> {
    const local = await localProvider.getQuote(ticker);
    if (local) return local;
    return mockProvider.getQuote(ticker);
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
    // If we have real data for this ticker, use it — even an empty window is the
    // truth. Only fall back to mock when the ticker is unknown locally.
    if (localProvider.hasTicker(ticker)) return localProvider.getHistory(ticker, range);
    return mockProvider.getHistory(ticker, range);
  }

  async getHistorySince(ticker: string, since: Date): Promise<import('./types').Candle[]> {
    if (localProvider.hasTicker(ticker)) return localProvider.getHistorySince(ticker, since);
    return mockProvider.getHistorySince(ticker, since);
  }
}

const provider: MarketDataProvider = new HybridProvider();

export function marketData(): MarketDataProvider {
  return provider;
}

export const MARKET_DATA_IS_MOCK = false;
