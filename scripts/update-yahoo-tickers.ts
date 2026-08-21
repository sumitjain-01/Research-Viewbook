import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const MAP: Record<string, string> = {
  RELIANCE: 'RELIANCE.NS', TCS: 'TCS.NS', HDFCBANK: 'HDFCBANK.NS',
  ICICIBANK: 'ICICIBANK.NS', INFY: 'INFY.NS', NIFTY: '^NSEI',
  BANKNIFTY: '^NSEBANK', SPX: '^GSPC', NDX: '^NDX',
  CRUDE: 'CL=F', GOLD: 'GC=F', COPPER: 'HG=F', SILVER: 'SI=F',
  USDINR: 'INR=X', EURUSD: 'EURUSD=X', BTC: 'BTC-USD',
};

async function main() {
  for (const [ticker, yahooTicker] of Object.entries(MAP)) {
    const r = await prisma.instrument.updateMany({ where: { ticker }, data: { yahooTicker } });
    console.log(`${ticker} → ${yahooTicker} (${r.count} updated)`);
  }
  console.log('Done');
}

main().catch(console.error).finally(() => prisma.$disconnect());
