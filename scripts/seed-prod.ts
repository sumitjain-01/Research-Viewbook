/**
 * Production seed — creates the org, reference data, and 5 real analysts.
 * Does NOT create any demo views or discussions.
 *
 * Run after `prisma db push` against the production (Neon) database:
 *   DATABASE_URL="postgresql://..." npx tsx scripts/seed-prod.ts
 *
 * Passwords are set separately via the admin panel or scripts/set-password.ts
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const ASSET_TYPES = [
  { name: 'Stock', code: 'STOCK' },
  { name: 'Index', code: 'INDEX' },
  { name: 'Commodity', code: 'COMMODITY' },
  { name: 'Currency', code: 'CURRENCY' },
  { name: 'ETF', code: 'ETF' },
  { name: 'Bond', code: 'BOND' },
  { name: 'Crypto', code: 'CRYPTO' },
  { name: 'Other', code: 'OTHER' },
];

const TIMEFRAMES = [
  { name: 'Intraday', code: 'INTRADAY', typicalDays: 1 },
  { name: 'Short-term', code: 'SHORT_TERM', typicalDays: 10 },
  { name: 'Swing', code: 'SWING', typicalDays: 30 },
  { name: 'Positional', code: 'POSITIONAL', typicalDays: 90 },
  { name: 'Long-term', code: 'LONG_TERM', typicalDays: 365 },
];

const SETUP_TAGS: Array<[string, string]> = [
  ['Breakout', 'Technical'], ['Breakdown', 'Technical'],
  ['Double Bottom', 'Technical'], ['Double Top', 'Technical'],
  ['Support/Resistance', 'Technical'], ['Moving Average', 'Technical'],
  ['Momentum', 'Technical'], ['Relative Strength', 'Technical'],
  ['Divergence', 'Technical'], ['Volume', 'Technical'],
  ['Trend Following', 'Technical'], ['Mean Reversion', 'Technical'],
  ['Fibonacci', 'Technical'], ['Gann', 'Technical'],
  ['Earnings', 'Fundamental'], ['Valuation', 'Fundamental'],
  ['Management', 'Fundamental'], ['Sector', 'Fundamental'],
  ['Macro', 'Fundamental'], ['Event Driven', 'Fundamental'],
];

const MARKET_REGIMES = ['Bull', 'Bear', 'Sideways', 'High Volatility', 'Low Volatility', 'Risk-On', 'Risk-Off'];

const INSTRUMENTS = [
  { ticker: 'RELIANCE', name: 'Reliance Industries', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Energy', country: 'India', aliases: 'RIL, Reliance Industries Ltd', yahooTicker: 'RELIANCE.NS' },
  { ticker: 'TCS', name: 'Tata Consultancy Services', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Information Technology', country: 'India', aliases: 'Tata Consultancy, TCS.NS', yahooTicker: 'TCS.NS' },
  { ticker: 'HDFCBANK', name: 'HDFC Bank', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Financials', country: 'India', aliases: 'HDFC Bank Ltd', yahooTicker: 'HDFCBANK.NS' },
  { ticker: 'ICICIBANK', name: 'ICICI Bank', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Financials', country: 'India', aliases: 'ICICI', yahooTicker: 'ICICIBANK.NS' },
  { ticker: 'INFY', name: 'Infosys', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Information Technology', country: 'India', aliases: 'Infosys Ltd', yahooTicker: 'INFY.NS' },
  { ticker: 'NIFTY', name: 'Nifty 50', type: 'INDEX', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Broad Market', country: 'India', aliases: 'Nifty, NIFTY50', yahooTicker: '^NSEI' },
  { ticker: 'BANKNIFTY', name: 'Bank Nifty', type: 'INDEX', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Financials', country: 'India', aliases: 'Nifty Bank, BNF', yahooTicker: '^NSEBANK' },
  { ticker: 'SPX', name: 'S&P 500', type: 'INDEX', exchange: 'CBOE', market: 'US', currency: 'USD', sector: 'Broad Market', country: 'United States', aliases: 'S&P 500, US500', yahooTicker: '^GSPC' },
  { ticker: 'NDX', name: 'Nasdaq 100', type: 'INDEX', exchange: 'NASDAQ', market: 'US', currency: 'USD', sector: 'Technology', country: 'United States', aliases: 'NASDAQ 100, US100', yahooTicker: '^NDX' },
  { ticker: 'CRUDE', name: 'Crude Oil (WTI)', type: 'COMMODITY', exchange: 'NYMEX', market: 'Global', currency: 'USD', sector: 'Energy', country: 'Global', aliases: 'Crude, WTI, Oil', yahooTicker: 'CL=F' },
  { ticker: 'GOLD', name: 'Gold Spot', type: 'COMMODITY', exchange: 'COMEX', market: 'Global', currency: 'USD', sector: 'Precious Metals', country: 'Global', aliases: 'Gold, XAUUSD', yahooTicker: 'GC=F' },
  { ticker: 'COPPER', name: 'Copper Futures', type: 'COMMODITY', exchange: 'COMEX', market: 'Global', currency: 'USD', sector: 'Base Metals', country: 'Global', aliases: 'Copper, HG', yahooTicker: 'HG=F' },
  { ticker: 'SILVER', name: 'Silver Spot', type: 'COMMODITY', exchange: 'COMEX', market: 'Global', currency: 'USD', sector: 'Precious Metals', country: 'Global', aliases: 'Silver, XAGUSD', yahooTicker: 'SI=F' },
  { ticker: 'USDINR', name: 'US Dollar / Indian Rupee', type: 'CURRENCY', exchange: 'FX', market: 'Global', currency: 'INR', sector: 'FX', country: 'Global', aliases: 'Dollar Rupee, USD INR', yahooTicker: 'INR=X' },
  { ticker: 'EURUSD', name: 'Euro / US Dollar', type: 'CURRENCY', exchange: 'FX', market: 'Global', currency: 'USD', sector: 'FX', country: 'Global', aliases: 'Euro Dollar, EUR USD', yahooTicker: 'EURUSD=X' },
  { ticker: 'BTC', name: 'Bitcoin', type: 'CRYPTO', exchange: 'Crypto', market: 'Global', currency: 'USD', sector: 'Digital Assets', country: 'Global', aliases: 'Bitcoin, BTCUSD', yahooTicker: 'BTC-USD' },
];

const ANALYSTS = [
  { name: 'Sumit Jain', email: 'sumit@viewbook.in', role: 'ADMIN', title: 'Head of Research', avatarColor: '#3b82f6', password: 'Admin@123' },
  { name: 'Mehul Maru', email: 'mehul@viewbook.in', role: 'ANALYST', title: 'Equity Analyst', avatarColor: '#8b5cf6', password: 'Mehul@123' },
  { name: 'Venkat Iyer', email: 'venkat@viewbook.in', role: 'ANALYST', title: 'Technical Analyst', avatarColor: '#14b8a6', password: 'Venkat@123' },
  { name: 'Bhavya Shah', email: 'bhavya@viewbook.in', role: 'ANALYST', title: 'Derivatives Strategist', avatarColor: '#f59e0b', password: 'Bhavya@123' },
  { name: 'Adarsh Singh', email: 'adarsh@viewbook.in', role: 'ANALYST', title: 'Global Markets Analyst', avatarColor: '#ec4899', password: 'Adarsh@123' },
];

async function main() {
  console.log('▸ Clearing existing data…');

  await prisma.viewVersionSetupTag.deleteMany();
  await prisma.chartAttachment.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.trade.deleteMany();
  await prisma.viewOutcome.deleteMany();
  await prisma.view.updateMany({ data: { currentVersionId: null } });
  await prisma.viewVersion.updateMany({ data: { previousVersionId: null } });
  await prisma.viewVersion.deleteMany();
  await prisma.view.deleteMany();
  await prisma.discussion.deleteMany();
  await prisma.instrument.deleteMany();
  await prisma.strategy.deleteMany();
  await prisma.teamMembership.deleteMany();
  await prisma.user.deleteMany();
  await prisma.team.deleteMany();
  await prisma.marketRegime.deleteMany();
  await prisma.setupTag.deleteMany();
  await prisma.timeframe.deleteMany();
  await prisma.assetType.deleteMany();
  await prisma.organization.deleteMany();

  console.log('▸ Creating organization…');
  const org = await prisma.organization.create({ data: { name: 'Viewbook Research' } });

  const teams = await Promise.all([
    prisma.team.create({ data: { name: 'Equity Research', description: 'Single-stock coverage', organizationId: org.id } }),
    prisma.team.create({ data: { name: 'Technical Research', description: 'Cross-asset chart work', organizationId: org.id } }),
    prisma.team.create({ data: { name: 'Global Markets', description: 'Indices, commodities and FX', organizationId: org.id } }),
  ]);

  console.log('▸ Creating analysts…');
  for (const a of ANALYSTS) {
    const passwordHash = await bcrypt.hash(a.password, 12);
    const user = await prisma.user.create({
      data: { name: a.name, email: a.email, role: a.role, title: a.title, avatarColor: a.avatarColor, passwordHash, organizationId: org.id },
    });
    await prisma.teamMembership.create({ data: { teamId: teams[0]!.id, userId: user.id } });
    console.log(`  ✓ ${a.name} (${a.email})`);
  }

  console.log('▸ Creating reference data…');
  const assetTypes = await Promise.all(ASSET_TYPES.map((a, i) => prisma.assetType.create({ data: { ...a, sortOrder: i } })));
  const assetTypeByCode = Object.fromEntries(assetTypes.map((a) => [a.code, a]));

  await Promise.all(TIMEFRAMES.map((t, i) => prisma.timeframe.create({ data: { ...t, sortOrder: i } })));
  await Promise.all(SETUP_TAGS.map(([name, category]) => prisma.setupTag.create({ data: { name, category } })));
  await Promise.all(MARKET_REGIMES.map((name) => prisma.marketRegime.create({ data: { name } })));

  console.log('▸ Creating instruments…');
  await Promise.all(INSTRUMENTS.map((i) => prisma.instrument.create({
    data: {
      organizationId: org.id,
      ticker: i.ticker, name: i.name,
      assetTypeId: assetTypeByCode[i.type]!.id,
      exchange: i.exchange, market: i.market, currency: i.currency,
      sector: i.sector, country: i.country, aliases: i.aliases,
      yahooTicker: i.yahooTicker,
    },
  })));

  console.log('\n✔ Production seed complete — 5 analysts created, no demo data');
  console.log('\nCredentials:');
  for (const a of ANALYSTS) {
    console.log(`  ${a.email}  →  ${a.password}${a.role === 'ADMIN' ? '  (ADMIN)' : ''}`);
  }
  console.log('\nChange all passwords from the admin panel after first login.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
