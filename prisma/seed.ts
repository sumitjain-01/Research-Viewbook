/**
 * Seed data for RESEARCH VIEWBOOK.
 *
 * Everything below is *data*, not configuration the app depends on. The five
 * analysts, one team and thirteen instruments are a realistic starting desk —
 * the application reads all of it from the database and works identically with
 * one analyst or a hundred.
 *
 * Run: npm run db:seed   (or npm run db:reset to rebuild from scratch)
 */
import { PrismaClient } from '@prisma/client';
import { promises as fs } from 'fs';
import path from 'path';

const prisma = new PrismaClient();

const CHART_DIR = path.join(process.cwd(), 'public', 'uploads', 'charts');
const CHART_PUBLIC = '/uploads/charts';

// ------------------------------------------------------------- deterministic

function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = makeRng(20260813);
const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)]!;
const pickMany = <T,>(arr: T[], n: number): T[] => {
  const copy = [...arr];
  const out: T[] = [];
  for (let i = 0; i < n && copy.length; i++) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]!);
  return out;
};
const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

function daysAgo(n: number, hour = 10, minute = 30) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

// --------------------------------------------------------------- chart images

/**
 * Seeded charts are generated as small SVG "screenshots" so every historical
 * version has a real, distinct image attached — proving that charts stay bound
 * to the version they were filed with.
 */
async function writeChartSvg(opts: {
  slug: string;
  ticker: string;
  label: string;
  direction: string;
  entry?: number | null;
  stopLoss?: number | null;
  target?: number | null;
}) {
  const { slug, ticker, label, direction } = opts;
  const w = 640;
  const h = 360;
  const r = makeRng(hashStr(slug));
  const n = 90;

  const pts: number[] = [];
  let v = 100;
  const drift = direction === 'BEARISH' ? -0.0035 : direction === 'BULLISH' ? 0.004 : 0.0002;
  for (let i = 0; i < n; i++) {
    v = v * (1 + drift + (r() - 0.5) * 0.022);
    pts.push(v);
  }
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const pad = (max - min) * 0.15 || 1;
  const lo = min - pad;
  const hi = max + pad;
  const x = (i: number) => 48 + (i / (n - 1)) * (w - 76);
  const y = (val: number) => 40 + (1 - (val - lo) / (hi - lo)) * (h - 80);

  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(x(i), 1)},${round(y(p), 1)}`).join(' ');
  const area = `${line} L${round(x(n - 1), 1)},${h - 40} L${round(x(0), 1)},${h - 40} Z`;
  const stroke = direction === 'BEARISH' ? '#e5484d' : direction === 'NEUTRAL' ? '#f0a52a' : '#30a46c';

  // Map the analyst's levels onto the synthetic panel proportionally.
  const levels: string[] = [];
  const anchor = pts[Math.floor(n * 0.7)]!;
  const mapLevel = (price?: number | null) => {
    if (price == null || !opts.entry) return null;
    return anchor * (price / opts.entry);
  };
  const rows: Array<[string, number | null, string]> = [
    ['ENTRY', mapLevel(opts.entry), '#8b8d98'],
    ['STOP', mapLevel(opts.stopLoss), '#e5484d'],
    ['TARGET', mapLevel(opts.target), '#30a46c'],
  ];
  for (const [name, val, colour] of rows) {
    if (val == null) continue;
    const yy = round(Math.min(Math.max(y(val), 24), h - 30), 1);
    levels.push(
      `<line x1="48" y1="${yy}" x2="${w - 28}" y2="${yy}" stroke="${colour}" stroke-width="1" stroke-dasharray="4 3" opacity="0.85"/>` +
        `<text x="52" y="${yy - 5}" fill="${colour}" font-size="10" font-family="monospace">${name}</text>`,
    );
  }

  const grid = Array.from({ length: 5 }, (_, i) => {
    const yy = 40 + (i / 4) * (h - 80);
    return `<line x1="48" y1="${yy}" x2="${w - 28}" y2="${yy}" stroke="#2a2b31" stroke-width="0.5"/>`;
  }).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<rect width="${w}" height="${h}" fill="#131417"/>
<text x="20" y="26" fill="#e6e6e8" font-size="13" font-family="monospace" letter-spacing="1">${ticker}</text>
<text x="${w - 20}" y="26" fill="#8b8d98" font-size="11" font-family="monospace" text-anchor="end">${label}</text>
${grid}
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
<stop offset="0%" stop-color="${stroke}" stop-opacity="0.25"/><stop offset="100%" stop-color="${stroke}" stop-opacity="0"/>
</linearGradient></defs>
<path d="${area}" fill="url(#g)"/>
<path d="${line}" fill="none" stroke="${stroke}" stroke-width="1.6"/>
${levels.join('\n')}
<text x="20" y="${h - 14}" fill="#5c5e69" font-size="9" font-family="monospace">SEEDED DEMO CHART · NOT MARKET DATA</text>
</svg>`;

  const fileName = `seed-${slug}.svg`;
  await fs.writeFile(path.join(CHART_DIR, fileName), svg, 'utf8');
  return {
    fileName: `${ticker}-${label}.svg`.replace(/\s+/g, '-'),
    filePath: `${CHART_PUBLIC}/${fileName}`,
    mimeType: 'image/svg+xml',
    fileSize: Buffer.byteLength(svg),
  };
}

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ------------------------------------------------------------------ reference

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
  ['Breakout', 'Technical'],
  ['Breakdown', 'Technical'],
  ['Double Bottom', 'Technical'],
  ['Double Top', 'Technical'],
  ['Support/Resistance', 'Technical'],
  ['Moving Average', 'Technical'],
  ['Momentum', 'Technical'],
  ['Relative Strength', 'Technical'],
  ['Divergence', 'Technical'],
  ['Volume', 'Technical'],
  ['Trend Following', 'Technical'],
  ['Mean Reversion', 'Technical'],
  ['Fibonacci', 'Technical'],
  ['Gann', 'Technical'],
  ['Earnings', 'Fundamental'],
  ['Valuation', 'Fundamental'],
  ['Management', 'Fundamental'],
  ['Sector', 'Fundamental'],
  ['Macro', 'Fundamental'],
  ['Event Driven', 'Fundamental'],
];

const MARKET_REGIMES = [
  'Bull',
  'Bear',
  'Sideways',
  'High Volatility',
  'Low Volatility',
  'Risk-On',
  'Risk-Off',
];

const INSTRUMENTS = [
  { ticker: 'RELIANCE', name: 'Reliance Industries', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Energy', country: 'India', aliases: 'RIL, Reliance Industries Ltd, RELIANCE.NS' },
  { ticker: 'TCS', name: 'Tata Consultancy Services', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Information Technology', country: 'India', aliases: 'Tata Consultancy, TCS.NS' },
  { ticker: 'HDFCBANK', name: 'HDFC Bank', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Financials', country: 'India', aliases: 'HDFC Bank Ltd, HDFCBANK.NS' },
  { ticker: 'ICICIBANK', name: 'ICICI Bank', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Financials', country: 'India', aliases: 'ICICI, ICICIBANK.NS' },
  { ticker: 'INFY', name: 'Infosys', type: 'STOCK', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Information Technology', country: 'India', aliases: 'Infosys Ltd, INFY.NS' },
  { ticker: 'NIFTY', name: 'Nifty 50', type: 'INDEX', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Broad Market', country: 'India', aliases: 'Nifty, NIFTY50, Nifty Fifty' },
  { ticker: 'BANKNIFTY', name: 'Bank Nifty', type: 'INDEX', exchange: 'NSE', market: 'India', currency: 'INR', sector: 'Financials', country: 'India', aliases: 'Nifty Bank, BNF' },
  { ticker: 'SPX', name: 'S&P 500', type: 'INDEX', exchange: 'CBOE', market: 'US', currency: 'USD', sector: 'Broad Market', country: 'United States', aliases: 'S&P 500, SPX, US500, SPY' },
  { ticker: 'NDX', name: 'Nasdaq 100', type: 'INDEX', exchange: 'NASDAQ', market: 'US', currency: 'USD', sector: 'Technology', country: 'United States', aliases: 'NASDAQ 100, NDX, US100, QQQ' },
  { ticker: 'CRUDE', name: 'Crude Oil (WTI)', type: 'COMMODITY', exchange: 'NYMEX', market: 'Global', currency: 'USD', sector: 'Energy', country: 'Global', aliases: 'Crude, Crude Oil, WTI, Oil, CL' },
  { ticker: 'GOLD', name: 'Gold Spot', type: 'COMMODITY', exchange: 'COMEX', market: 'Global', currency: 'USD', sector: 'Precious Metals', country: 'Global', aliases: 'Gold, XAUUSD, Bullion' },
  { ticker: 'COPPER', name: 'Copper Futures', type: 'COMMODITY', exchange: 'COMEX', market: 'Global', currency: 'USD', sector: 'Base Metals', country: 'Global', aliases: 'Copper, HG, Dr Copper' },
  { ticker: 'SILVER', name: 'Silver Spot', type: 'COMMODITY', exchange: 'COMEX', market: 'Global', currency: 'USD', sector: 'Precious Metals', country: 'Global', aliases: 'Silver, XAGUSD' },
  { ticker: 'USDINR', name: 'US Dollar / Indian Rupee', type: 'CURRENCY', exchange: 'FX', market: 'Global', currency: 'INR', sector: 'FX', country: 'Global', aliases: 'Dollar Rupee, USD INR, Rupee' },
  { ticker: 'EURUSD', name: 'Euro / US Dollar', type: 'CURRENCY', exchange: 'FX', market: 'Global', currency: 'USD', sector: 'FX', country: 'Global', aliases: 'Euro Dollar, EUR USD, Fibre' },
  { ticker: 'BTC', name: 'Bitcoin', type: 'CRYPTO', exchange: 'Crypto', market: 'Global', currency: 'USD', sector: 'Digital Assets', country: 'Global', aliases: 'Bitcoin, BTCUSD, XBT' },
];

/** Approximate reference prices used to generate believable levels. */
const REF_PRICE: Record<string, number> = {
  RELIANCE: 1478, TCS: 4120, HDFCBANK: 1685, ICICIBANK: 1248, INFY: 1890,
  NIFTY: 24850, BANKNIFTY: 52400, SPX: 5720, NDX: 20180, CRUDE: 74.6,
  GOLD: 2648, COPPER: 4.32, SILVER: 31.4, USDINR: 84.32, EURUSD: 1.0842, BTC: 68400,
};

const ANALYSTS = [
  { name: 'Sumit Jain', email: 'sumit@viewbook.local', role: 'LEAD', title: 'Head of Research', avatarColor: '#3b82f6' },
  { name: 'Priya Nair', email: 'priya@viewbook.local', role: 'ANALYST', title: 'Technical Analyst', avatarColor: '#8b5cf6' },
  { name: 'Rahul Mehta', email: 'rahul@viewbook.local', role: 'ANALYST', title: 'Equity Analyst', avatarColor: '#14b8a6' },
  { name: 'Ananya Rao', email: 'ananya@viewbook.local', role: 'ANALYST', title: 'Commodities & FX', avatarColor: '#f59e0b' },
  { name: 'Vikram Shah', email: 'vikram@viewbook.local', role: 'ADMIN', title: 'Derivatives Strategist', avatarColor: '#ec4899' },
];

// Thesis fragments, composed so seeded views read like real research notes.
const BULL_THESES = [
  'Structure remains higher-high, higher-low on the daily with price holding above the rising 50-DMA. Volume expansion on up-days confirms participation.',
  'Breakout above multi-week resistance with improving relative strength versus the broader index. Pullbacks into the breakout zone are buyable.',
  'Base formation complete after a prolonged consolidation. Momentum has crossed above zero and sector breadth is turning supportive.',
  'Successful retest of the prior breakout level followed by continuation. Risk is well defined below the retest low.',
  'Mean reversion from an oversold extreme into a demand zone that has held three times over the last year.',
];
const BEAR_THESES = [
  'Breakout failure and momentum divergence suggest downside risk. Price has closed back below the breakout shelf on rising volume.',
  'Lower-high formation against a falling 20-DMA. Relative strength versus the index has been deteriorating for six weeks.',
  'Distribution pattern with repeated failure at supply. Any bounce into the moving average is a fade opportunity.',
  'Macro headwind is intensifying and the chart has broken its rising trendline from the prior swing low.',
  'Double top confirmed on close below the neckline. Measured move projects toward the prior consolidation range.',
];
const NEUTRAL_THESES = [
  'Range-bound between well-defined support and resistance with no directional edge. Waiting for a decisive close outside the range before committing.',
  'Conflicting signals — price structure is constructive but momentum is fading and volumes are thin. Staying flat until one resolves.',
  'Event risk ahead makes the risk/reward unattractive in either direction. Revisit after the event is out of the way.',
];

const DISCUSSION_TITLE_TEMPLATES = [
  '{t} technical review',
  '{t} weekly research meeting',
  '{t} levels and positioning',
  '{t} post-event follow-up',
  '{t} trend check',
  '{t} risk review',
  '{t} setup discussion',
];

// ---------------------------------------------------------------------- main

async function main() {
  console.log('▸ Resetting existing data…');
  await fs.mkdir(CHART_DIR, { recursive: true });

  // Delete children first — FK order matters on SQLite.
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
  await prisma.teamMembership.deleteMany();
  await prisma.user.deleteMany();
  await prisma.team.deleteMany();
  await prisma.marketRegime.deleteMany();
  await prisma.setupTag.deleteMany();
  await prisma.timeframe.deleteMany();
  await prisma.assetType.deleteMany();
  await prisma.organization.deleteMany();

  // Clear previously seeded chart files (leaves user uploads untouched).
  for (const f of await fs.readdir(CHART_DIR).catch(() => [])) {
    if (f.startsWith('seed-')) await fs.rm(path.join(CHART_DIR, f), { force: true });
  }

  console.log('▸ Organization, teams, analysts…');
  const org = await prisma.organization.create({ data: { name: 'Viewbook Capital Research' } });

  const teams = await Promise.all(
    [
      { name: 'Equity Research', description: 'Single-stock fundamental and technical coverage' },
      { name: 'Technical Research', description: 'Cross-asset chart and momentum work' },
      { name: 'Derivatives', description: 'Options positioning and volatility' },
      { name: 'Global Markets', description: 'Indices, commodities and FX' },
    ].map((t) => prisma.team.create({ data: { ...t, organizationId: org.id } })),
  );

  const users = await Promise.all(
    ANALYSTS.map((a) => prisma.user.create({ data: { ...a, organizationId: org.id } })),
  );

  // Every analyst is on Equity Research; a few carry a second desk.
  const membershipPairs: Array<[string, string]> = [];
  for (const u of users) membershipPairs.push([teams[0]!.id, u.id]);
  membershipPairs.push([teams[1]!.id, users[1]!.id]);
  membershipPairs.push([teams[3]!.id, users[3]!.id]);
  membershipPairs.push([teams[2]!.id, users[4]!.id]);
  membershipPairs.push([teams[3]!.id, users[0]!.id]);
  await prisma.teamMembership.createMany({
    data: membershipPairs.map(([teamId, userId]) => ({ teamId, userId })),
  });

  console.log('▸ Reference data…');
  const assetTypes = await Promise.all(
    ASSET_TYPES.map((a, i) => prisma.assetType.create({ data: { ...a, sortOrder: i } })),
  );
  const assetTypeByCode = Object.fromEntries(assetTypes.map((a) => [a.code, a]));

  const timeframes = await Promise.all(
    TIMEFRAMES.map((t, i) => prisma.timeframe.create({ data: { ...t, sortOrder: i } })),
  );
  const tfByCode = Object.fromEntries(timeframes.map((t) => [t.code, t]));

  const setupTags = await Promise.all(
    SETUP_TAGS.map(([name, category]) => prisma.setupTag.create({ data: { name, category } })),
  );
  const tagByName = Object.fromEntries(setupTags.map((t) => [t.name, t]));
  const techTags = setupTags.filter((t) => t.category === 'Technical');

  const regimes = await Promise.all(
    MARKET_REGIMES.map((name) => prisma.marketRegime.create({ data: { name } })),
  );

  console.log('▸ Instruments…');
  const instruments = await Promise.all(
    INSTRUMENTS.map((i) =>
      prisma.instrument.create({
        data: {
          organizationId: org.id,
          ticker: i.ticker,
          name: i.name,
          assetTypeId: assetTypeByCode[i.type]!.id,
          exchange: i.exchange,
          market: i.market,
          currency: i.currency,
          sector: i.sector,
          country: i.country,
          aliases: i.aliases,
        },
      }),
    ),
  );
  const bySymbol = Object.fromEntries(instruments.map((i) => [i.ticker, i]));

  // ------------------------------------------------------------- write helpers

  const activity: Array<{
    userId: string; action: string; entityType: string; entityId: string;
    instrumentId?: string; description: string; createdAt: Date; metadata?: string;
  }> = [];

  let viewCount = 0;
  let versionCount = 0;

  interface VersionSpec {
    direction: string;
    timeframeCode: string;
    conviction?: number | null;
    entry?: number | null;
    stopLoss?: number | null;
    target?: number | null;
    thesis: string;
    notes?: string | null;
    tags?: string[];
    createdAt: Date;
    chartLabel?: string;
    withChart?: boolean;
  }

  /**
   * Creates a View and its full version chain. Each version gets its own chart,
   * which is exactly the behaviour the product promises: old charts stay bound
   * to the version that was filed with them.
   */
  async function createView(opts: {
    discussionId: string;
    instrumentId: string;
    ticker: string;
    analystId: string;
    analystName: string;
    versions: VersionSpec[];
    outcome?: { status: string; resultR?: number | null; outcomeDate: Date; notes?: string } | null;
  }) {
    const { discussionId, instrumentId, analystId, ticker, versions } = opts;
    const first = versions[0]!;

    const view = await prisma.view.create({
      data: {
        discussionId,
        instrumentId,
        analystId,
        createdAt: first.createdAt,
        updatedAt: versions[versions.length - 1]!.createdAt,
      },
    });
    viewCount++;

    let previousId: string | null = null;
    let lastVersionId = '';

    for (let n = 0; n < versions.length; n++) {
      const v = versions[n]!;
      const version: { id: string } = await prisma.viewVersion.create({
        data: {
          viewId: view.id,
          versionNumber: n + 1,
          direction: v.direction,
          timeframeId: tfByCode[v.timeframeCode]!.id,
          conviction: v.conviction ?? null,
          entry: v.entry ?? null,
          stopLoss: v.stopLoss ?? null,
          target: v.target ?? null,
          thesis: v.thesis,
          notes: v.notes ?? null,
          previousVersionId: previousId,
          createdById: analystId,
          createdAt: v.createdAt,
          marketRegimeId: rand() > 0.6 ? pick(regimes).id : null,
        },
      });
      versionCount++;
      previousId = version.id;
      lastVersionId = version.id;

      const tagNames = v.tags ?? pickMany(techTags, 1 + Math.floor(rand() * 2)).map((t) => t.name);
      const tagIds = tagNames.map((t) => tagByName[t]?.id).filter(Boolean) as string[];
      if (tagIds.length) {
        await prisma.viewVersionSetupTag.createMany({
          data: tagIds.map((setupTagId) => ({ viewVersionId: version.id, setupTagId })),
        });
      }

      if (v.withChart !== false) {
        const chart = await writeChartSvg({
          slug: `${ticker}-${view.id}-v${n + 1}`,
          ticker,
          label: v.chartLabel ?? `v${n + 1} · ${v.createdAt.toISOString().slice(0, 10)}`,
          direction: v.direction,
          entry: v.entry,
          stopLoss: v.stopLoss,
          target: v.target,
        });
        await prisma.chartAttachment.create({
          data: { ...chart, viewVersionId: version.id, isPrimary: true, createdAt: v.createdAt },
        });
      }

      activity.push({
        userId: analystId,
        action: n === 0 ? 'VIEW_CREATED' : 'VIEW_UPDATED',
        entityType: 'VIEW',
        entityId: view.id,
        instrumentId,
        description:
          n === 0
            ? `${opts.analystName} created a ${v.direction.toLowerCase()} view on ${ticker}`
            : `${opts.analystName} updated their ${ticker} view to ${v.direction.toLowerCase()} (v${n + 1})`,
        createdAt: v.createdAt,
        metadata: JSON.stringify({ versionNumber: n + 1, direction: v.direction }),
      });
    }

    await prisma.view.update({ where: { id: view.id }, data: { currentVersionId: lastVersionId } });

    // Every view starts with an explicit ACTIVE outcome row so the status log is
    // complete rather than implied.
    await prisma.viewOutcome.create({
      data: {
        viewId: view.id,
        status: 'ACTIVE',
        outcomeDate: first.createdAt,
        createdById: analystId,
        createdAt: first.createdAt,
      },
    });

    if (opts.outcome) {
      await prisma.viewOutcome.create({
        data: {
          viewId: view.id,
          status: opts.outcome.status,
          resultR: opts.outcome.resultR ?? null,
          outcomeDate: opts.outcome.outcomeDate,
          notes: opts.outcome.notes ?? null,
          createdById: analystId,
          createdAt: opts.outcome.outcomeDate,
        },
      });
      await prisma.view.update({
        where: { id: view.id },
        data: { currentStatus: opts.outcome.status, updatedAt: opts.outcome.outcomeDate },
      });
      activity.push({
        userId: analystId,
        action: 'OUTCOME_RECORDED',
        entityType: 'VIEW',
        entityId: view.id,
        instrumentId,
        description: `${opts.analystName} marked ${ticker} ${opts.outcome.status.replace(/_/g, ' ').toLowerCase()}`,
        createdAt: opts.outcome.outcomeDate,
        metadata: JSON.stringify({ status: opts.outcome.status, resultR: opts.outcome.resultR ?? null }),
      });
    }

    return view;
  }

  async function createDiscussion(opts: {
    ticker: string;
    title: string;
    date: Date;
    notes?: string;
    createdById: string;
    createdByName: string;
  }) {
    const instrument = bySymbol[opts.ticker]!;
    const d = await prisma.discussion.create({
      data: {
        instrumentId: instrument.id,
        title: opts.title,
        notes: opts.notes ?? null,
        discussionDate: opts.date,
        createdById: opts.createdById,
        createdAt: opts.date,
      },
    });
    activity.push({
      userId: opts.createdById,
      action: 'DISCUSSION_CREATED',
      entityType: 'DISCUSSION',
      entityId: d.id,
      instrumentId: instrument.id,
      description: `${opts.createdByName} opened discussion “${opts.title}”`,
      createdAt: opts.date,
    });
    return d;
  }

  // ----------------------------------------------- RELIANCE — the flagship story

  console.log('▸ RELIANCE narrative (3 discussions, versioned views)…');
  const [sumit, priya, rahul, ananya, vikram] = users as [
    (typeof users)[0], (typeof users)[0], (typeof users)[0], (typeof users)[0], (typeof users)[0],
  ];
  const rel = bySymbol.RELIANCE!;

  const d1 = await createDiscussion({
    ticker: 'RELIANCE',
    title: 'Reliance breakout discussion',
    date: daysAgo(62, 9, 45),
    notes: 'Price has cleared the multi-month resistance shelf at 1,450 on strong volume. Reviewing levels and position sizing.',
    createdById: sumit.id,
    createdByName: sumit.name,
  });

  // Sumit's view is a single chain that spans all three discussions in spirit;
  // the versions are filed on the dates the desk actually met.
  await createView({
    discussionId: d1.id,
    instrumentId: rel.id,
    ticker: 'RELIANCE',
    analystId: sumit.id,
    analystName: sumit.name,
    versions: [
      {
        direction: 'BULLISH', timeframeCode: 'SWING', conviction: 4,
        entry: 1460, stopLoss: 1410, target: 1600,
        thesis: 'Breakout above major resistance with improving relative strength. Price cleared the 1,450 shelf that capped every rally since March, and it did so on the highest volume in eleven weeks. Relative strength versus Nifty has turned up from a long base, which is the confirmation I wanted before committing.',
        tags: ['Breakout', 'Relative Strength', 'Volume'],
        createdAt: daysAgo(62, 10, 12),
        chartLabel: 'Breakout — 1,450 shelf cleared',
      },
      {
        direction: 'BULLISH', timeframeCode: 'SWING', conviction: 4,
        entry: 1490, stopLoss: 1440, target: 1650,
        thesis: 'Successful retest followed by continuation. The pullback held the breakout zone precisely and buyers stepped in at the rising 20-DMA. Raising the target to 1,650 — the measured move from the base — and trailing the stop up to 1,440 under the retest low.',
        notes: 'Stop raised from 1,410 to 1,440 after the retest held.',
        tags: ['Breakout', 'Trend Following', 'Moving Average'],
        createdAt: daysAgo(48, 10, 5),
        chartLabel: 'Retest held — target raised',
      },
      {
        direction: 'BEARISH', timeframeCode: 'SWING', conviction: 3,
        entry: 1520, stopLoss: 1560, target: 1380,
        thesis: 'Breakout failure and momentum divergence suggest downside risk. Price made a marginal new high at 1,545 while RSI made a clearly lower high, and the subsequent close back under 1,500 puts us below the breakout shelf. A failed breakout usually retraces the full move, so I am flipping the view rather than defending it.',
        notes: 'Full reversal of my prior stance. Previous bullish thesis is invalidated by the close below 1,500.',
        tags: ['Breakdown', 'Divergence', 'Momentum'],
        createdAt: daysAgo(31, 9, 58),
        chartLabel: 'Failed breakout — divergence',
      },
    ],
  });

  await createView({
    discussionId: d1.id, instrumentId: rel.id, ticker: 'RELIANCE',
    analystId: priya.id, analystName: priya.name,
    versions: [
      {
        direction: 'BULLISH', timeframeCode: 'POSITIONAL', conviction: 5,
        entry: 1465, stopLoss: 1395, target: 1720,
        thesis: 'Multi-quarter cup-and-handle completing on the weekly. The handle is shallow, which is what you want, and the volume signature through the base is textbook accumulation. Positional target sits at the measured move near 1,720.',
        tags: ['Breakout', 'Volume', 'Trend Following'],
        createdAt: daysAgo(62, 10, 20),
      },
      {
        direction: 'BULLISH', timeframeCode: 'POSITIONAL', conviction: 4,
        entry: 1465, stopLoss: 1445, target: 1720,
        thesis: 'Weekly structure is unchanged and I am staying with the positional long, but the daily chart is clearly losing momentum. Tightening the stop to 1,445 so the trade either works from here or takes me out cheaply. The thesis breaks only on a weekly close under the handle low.',
        notes: 'Stop tightened; thesis unchanged.',
        tags: ['Trend Following', 'Momentum'],
        createdAt: daysAgo(31, 11, 12),
      },
    ],
    outcome: { status: 'STOP_HIT', resultR: -1, outcomeDate: daysAgo(19, 15, 30), notes: 'Stopped at 1,445 on the breakdown day.' },
  });

  await createView({
    discussionId: d1.id, instrumentId: rel.id, ticker: 'RELIANCE',
    analystId: rahul.id, analystName: rahul.name,
    versions: [
      {
        direction: 'BULLISH', timeframeCode: 'LONG_TERM', conviction: 4,
        thesis: 'Research view only, no trade attached. The retail and telecom verticals are compounding faster than the street models, and the energy cyclicality that historically capped the multiple is a shrinking share of EBITDA. This is a hold-through-noise position for the long book rather than a chart trade.',
        tags: ['Valuation', 'Sector'],
        createdAt: daysAgo(62, 10, 30),
        withChart: false,
      },
    ],
  });

  await createView({
    discussionId: d1.id, instrumentId: rel.id, ticker: 'RELIANCE',
    analystId: ananya.id, analystName: ananya.name,
    versions: [
      {
        direction: 'BULLISH', timeframeCode: 'SHORT_TERM', conviction: 3,
        entry: 1462, stopLoss: 1432, target: 1545,
        thesis: 'Short-term momentum continuation trade off the breakout. Crude weakness is a modest tailwind for the refining margin narrative, which should keep a bid under the stock into month end.',
        tags: ['Momentum', 'Macro'],
        createdAt: daysAgo(62, 10, 41),
      },
    ],
    outcome: { status: 'TARGET_HIT', resultR: 2.77, outcomeDate: daysAgo(50, 14, 10), notes: 'Target filled at 1,545.' },
  });

  await createView({
    discussionId: d1.id, instrumentId: rel.id, ticker: 'RELIANCE',
    analystId: vikram.id, analystName: vikram.name,
    versions: [
      {
        direction: 'BEARISH', timeframeCode: 'SHORT_TERM', conviction: 2,
        entry: 1470, stopLoss: 1505, target: 1400,
        thesis: 'Contrarian short against the breakout. Options positioning is extremely one-sided — call open interest at 1,500 is the largest on the board — and those setups usually mean-revert once the momentum crowd is fully committed.',
        tags: ['Mean Reversion', 'Event Driven'],
        createdAt: daysAgo(62, 10, 52),
      },
    ],
    outcome: { status: 'INVALIDATED', resultR: 0, outcomeDate: daysAgo(56, 12, 0), notes: 'Thesis invalidated by continuation; closed flat.' },
  });

  const d2 = await createDiscussion({
    ticker: 'RELIANCE',
    title: 'Reliance earnings follow-up',
    date: daysAgo(48, 9, 30),
    notes: 'Post-results review. Retest of the breakout zone held — revisiting targets and stops.',
    createdById: priya.id, createdByName: priya.name,
  });

  await createView({
    discussionId: d2.id, instrumentId: rel.id, ticker: 'RELIANCE',
    analystId: rahul.id, analystName: rahul.name,
    versions: [
      {
        direction: 'NEUTRAL', timeframeCode: 'SWING', conviction: 2,
        thesis: 'Results were in line but the guidance commentary was cautious on retail margins. The chart is fine and the story is fine, but neither is compelling enough to add here. Range-bound between 1,440 and 1,545 until one of them resolves.',
        tags: ['Earnings', 'Support/Resistance'],
        createdAt: daysAgo(48, 10, 15),
      },
    ],
  });

  await createView({
    discussionId: d2.id, instrumentId: rel.id, ticker: 'RELIANCE',
    analystId: vikram.id, analystName: vikram.name,
    versions: [
      {
        direction: 'BULLISH', timeframeCode: 'INTRADAY', conviction: 3,
        entry: 1495, stopLoss: 1478, target: 1535,
        thesis: 'Tactical long into the gamma squeeze. Dealers are short gamma above 1,500 and any push through it should accelerate. Strictly an intraday trade — flat by the close regardless of outcome.',
        tags: ['Momentum', 'Event Driven'],
        createdAt: daysAgo(48, 10, 22),
      },
    ],
    outcome: { status: 'TARGET_HIT', resultR: 2.35, outcomeDate: daysAgo(48, 15, 15) },
  });

  const d3 = await createDiscussion({
    ticker: 'RELIANCE',
    title: 'Reliance breakout failure review',
    date: daysAgo(31, 9, 30),
    notes: 'Price has closed back below the breakout shelf. Reviewing whether the desk is offside and what invalidates the bull case.',
    createdById: sumit.id, createdByName: sumit.name,
  });

  await createView({
    discussionId: d3.id, instrumentId: rel.id, ticker: 'RELIANCE',
    analystId: ananya.id, analystName: ananya.name,
    versions: [
      {
        direction: 'BEARISH', timeframeCode: 'SWING', conviction: 4,
        entry: 1505, stopLoss: 1548, target: 1395,
        thesis: 'Double top confirmed on the close below the 1,490 neckline. The measured move projects into the 1,395 area, which also lines up with the prior consolidation and the 200-DMA. Clean risk against the second peak.',
        tags: ['Double Top', 'Breakdown'],
        createdAt: daysAgo(31, 10, 8),
      },
    ],
  });

  await createView({
    discussionId: d3.id, instrumentId: rel.id, ticker: 'RELIANCE',
    analystId: rahul.id, analystName: rahul.name,
    versions: [
      {
        direction: 'NEUTRAL', timeframeCode: 'POSITIONAL', conviction: 3,
        thesis: 'The long-term fundamental case is intact but I will not defend the chart here. Holding the core position, adding nothing, and treating 1,380 as the level where I would want to re-underwrite the whole thesis.',
        tags: ['Valuation', 'Support/Resistance'],
        createdAt: daysAgo(31, 10, 30),
        withChart: false,
      },
    ],
  });

  await prisma.comment.createMany({
    data: [
      { userId: priya.id, discussionId: d1.id, text: 'Breakout looks clean — volume is the best it has been all year.', createdAt: daysAgo(62, 10, 55) },
      { userId: vikram.id, discussionId: d1.id, text: 'Volume confirmation is fine, but positioning is stretched. I would not chase above 1,500.', createdAt: daysAgo(62, 11, 2) },
      { userId: rahul.id, discussionId: d1.id, text: 'Agree on the structure, though I think resistance at 1,545 is closer than the target implies.', createdAt: daysAgo(62, 11, 20) },
      { userId: sumit.id, discussionId: d3.id, text: 'Flipping my view here. A failed breakout is not something I want to argue with.', createdAt: daysAgo(31, 10, 15) },
      { userId: ananya.id, discussionId: d3.id, text: 'Same read. Neckline break was decisive and the retest failed on lower volume.', createdAt: daysAgo(31, 10, 40) },
    ],
  });

  // ---------------------------------------- CRUDE / NIFTY / TCS narrative decks

  console.log('▸ CRUDE, NIFTY, TCS narratives…');

  const crudeD = await createDiscussion({
    ticker: 'CRUDE', title: 'Crude oil — OPEC meeting positioning', date: daysAgo(40, 16, 0),
    notes: 'Framing the desk ahead of the supply decision.', createdById: ananya.id, createdByName: ananya.name,
  });
  await createView({
    discussionId: crudeD.id, instrumentId: bySymbol.CRUDE!.id, ticker: 'CRUDE',
    analystId: ananya.id, analystName: ananya.name,
    versions: [
      {
        direction: 'BEARISH', timeframeCode: 'POSITIONAL', conviction: 4,
        entry: 76.5, stopLoss: 80.2, target: 66,
        thesis: 'Demand indicators from China keep deteriorating while non-OPEC supply grows. The chart has carved a lower-high sequence since the spring peak and every bounce into the falling 50-DMA has been sold. Positional short with risk above the last swing high.',
        tags: ['Trend Following', 'Macro'],
        createdAt: daysAgo(40, 16, 20),
      },
      {
        direction: 'BEARISH', timeframeCode: 'POSITIONAL', conviction: 5,
        entry: 76.5, stopLoss: 78.4, target: 66,
        thesis: 'Thesis is playing out — the meeting produced no meaningful supply cut and price rejected the 50-DMA precisely. Raising conviction and trailing the stop to just above the rejection candle. Nothing else changes.',
        notes: 'Stop trailed from 80.2 to 78.4.',
        tags: ['Trend Following', 'Macro'],
        createdAt: daysAgo(24, 11, 0),
      },
    ],
    outcome: { status: 'TARGET_HIT', resultR: 2.84, outcomeDate: daysAgo(6, 13, 45), notes: 'Filled at 66 on the supply-glut headline.' },
  });
  await createView({
    discussionId: crudeD.id, instrumentId: bySymbol.CRUDE!.id, ticker: 'CRUDE',
    analystId: sumit.id, analystName: sumit.name,
    versions: [{
      direction: 'BULLISH', timeframeCode: 'SWING', conviction: 2,
      entry: 74.8, stopLoss: 71.9, target: 82,
      thesis: 'Counter-trend bounce trade only. Sentiment is washed out, positioning is at a multi-year short extreme, and price is sitting on a shelf that has held twice. Small size, tight risk, and I am not arguing with the larger downtrend.',
      tags: ['Mean Reversion', 'Support/Resistance'],
      createdAt: daysAgo(40, 16, 35),
    }],
    outcome: { status: 'STOP_HIT', resultR: -1, outcomeDate: daysAgo(33, 12, 30) },
  });
  await createView({
    discussionId: crudeD.id, instrumentId: bySymbol.CRUDE!.id, ticker: 'CRUDE',
    analystId: vikram.id, analystName: vikram.name,
    versions: [{
      direction: 'NEUTRAL', timeframeCode: 'SHORT_TERM', conviction: 3,
      thesis: 'Implied volatility is pricing a far larger move than the meeting historically delivers. No directional view — the edge here is in selling the event premium, not in guessing the direction.',
      tags: ['Event Driven'],
      createdAt: daysAgo(40, 16, 50), withChart: false,
    }],
  });

  const niftyD = await createDiscussion({
    ticker: 'NIFTY', title: 'Nifty 50 — index trend and breadth check', date: daysAgo(14, 9, 15),
    notes: 'Weekly index meeting. Breadth has been narrowing for three weeks.',
    createdById: vikram.id, createdByName: vikram.name,
  });
  const niftyViews: Array<[typeof sumit, string, number, number | null, number | null, number | null, string, string[]]> = [
    [sumit, 'BEARISH', 4, 24900, 25350, 23800, 'Breadth is deteriorating badly beneath a flat index — the advance-decline line has been falling for three weeks while the headline held up. That divergence has preceded every meaningful correction in this index over the last decade.', ['Divergence', 'Breakdown']],
    [priya, 'BEARISH', 3, 24880, 25200, 24100, 'Rising wedge on the daily with contracting volume. These resolve lower far more often than not, and the wedge low at 24,600 is the trigger.', ['Breakdown', 'Volume']],
    [rahul, 'BULLISH', 3, 24800, 24400, 25900, 'Earnings revisions are still positive and the index has not broken any structural level. Buying the dip toward the 50-DMA with risk below the last higher low.', ['Moving Average', 'Earnings']],
    [ananya, 'BEARISH', 3, 24920, 25280, 24000, 'FX is the tell — the rupee is weakening and foreign flows have turned negative for four consecutive sessions. That combination rarely coexists with an index breakout.', ['Macro']],
    [vikram, 'BEARISH', 5, 24870, 25150, 23900, 'Options skew has steepened sharply and dealers flip short gamma below 24,700. If we lose that level the hedging flow accelerates the move rather than dampening it.', ['Momentum', 'Event Driven']],
  ];
  for (const [user, dir, conv, entry, sl, tgt, thesis, tags] of niftyViews) {
    await createView({
      discussionId: niftyD.id, instrumentId: bySymbol.NIFTY!.id, ticker: 'NIFTY',
      analystId: user.id, analystName: user.name,
      versions: [{
        direction: dir, timeframeCode: 'SWING', conviction: conv,
        entry, stopLoss: sl, target: tgt, thesis, tags, createdAt: daysAgo(14, 9 + Math.floor(rand() * 2), 20 + Math.floor(rand() * 35)),
      }],
    });
  }

  const tcsD = await createDiscussion({
    ticker: 'TCS', title: 'TCS — post-results reaction', date: daysAgo(21, 10, 0),
    notes: 'Results beat on margins, missed on deal wins. Reviewing the desk stance.',
    createdById: rahul.id, createdByName: rahul.name,
  });
  await createView({
    discussionId: tcsD.id, instrumentId: bySymbol.TCS!.id, ticker: 'TCS',
    analystId: rahul.id, analystName: rahul.name,
    versions: [{
      direction: 'BULLISH', timeframeCode: 'POSITIONAL', conviction: 4,
      entry: 4050, stopLoss: 3880, target: 4520,
      thesis: 'Margin expansion is running ahead of guidance and the deal pipeline commentary was better than the headline TCV suggests. The stock is basing above its 200-DMA after a six-month consolidation.',
      tags: ['Earnings', 'Valuation'],
      createdAt: daysAgo(21, 10, 20),
    }],
    outcome: { status: 'TARGET_HIT', resultR: 2.76, outcomeDate: daysAgo(3, 11, 20) },
  });
  await createView({
    discussionId: tcsD.id, instrumentId: bySymbol.TCS!.id, ticker: 'TCS',
    analystId: priya.id, analystName: priya.name,
    versions: [{
      direction: 'NEUTRAL', timeframeCode: 'SWING', conviction: 2,
      thesis: 'Chart is a coiled range and I have no edge inside it. Above 4,180 I turn constructive; below 3,950 I turn negative. Documenting the levels now so the desk has them when it resolves.',
      tags: ['Support/Resistance'],
      createdAt: daysAgo(21, 10, 35),
    }],
  });
  await createView({
    discussionId: tcsD.id, instrumentId: bySymbol.TCS!.id, ticker: 'TCS',
    analystId: sumit.id, analystName: sumit.name,
    versions: [{
      direction: 'BEARISH', timeframeCode: 'SHORT_TERM', conviction: 2,
      entry: 4090, stopLoss: 4190, target: 3900,
      thesis: 'Fade of the results gap. The move opened at the top of the range and closed weak, which is a classic exhaustion signature after a beat that was already priced.',
      tags: ['Mean Reversion', 'Divergence'],
      createdAt: daysAgo(21, 10, 50),
    }],
    outcome: { status: 'EXPIRED', outcomeDate: daysAgo(7, 16, 0), notes: 'Short-term window elapsed without a trigger.' },
  });

  // --------------------------------------------------- broader generated corpus

  console.log('▸ Generating the wider research corpus…');

  const otherTickers = ['HDFCBANK', 'ICICIBANK', 'INFY', 'BANKNIFTY', 'SPX', 'NDX', 'GOLD', 'COPPER', 'SILVER', 'USDINR', 'EURUSD', 'BTC'];
  const tfCodes = TIMEFRAMES.map((t) => t.code);
  const outcomeChoices = ['TARGET_HIT', 'STOP_HIT', 'INVALIDATED', 'EXPIRED', 'CLOSED_MANUALLY'];

  for (const ticker of otherTickers) {
    const inst = bySymbol[ticker]!;
    const ref = REF_PRICE[ticker]!;
    const nDiscussions = 2 + Math.floor(rand() * 2); // 2–3 each

    for (let k = 0; k < nDiscussions; k++) {
      const author = pick(users);
      const dayOffset = 5 + Math.floor(rand() * 85);
      const disc = await createDiscussion({
        ticker,
        title: pick(DISCUSSION_TITLE_TEMPLATES).replace('{t}', inst.name),
        date: daysAgo(dayOffset, 9 + Math.floor(rand() * 7), Math.floor(rand() * 59)),
        notes: rand() > 0.5 ? 'Standing desk review — levels, positioning and risk.' : undefined,
        createdById: author.id, createdByName: author.name,
      });

      // Any number of analysts may participate — that is the point.
      const participants = pickMany(users, 2 + Math.floor(rand() * 4));
      for (const analyst of participants) {
        const dir = rand() < 0.45 ? 'BULLISH' : rand() < 0.75 ? 'BEARISH' : 'NEUTRAL';
        const tradeable = rand() > 0.22; // most, but not all, carry levels
        const dp = ref < 10 ? 4 : 2;
        const entry = round(ref * (0.97 + rand() * 0.06), dp);
        const riskPct = 0.02 + rand() * 0.03;
        const rMultiple = 1.4 + rand() * 2.2;
        const sl = round(dir === 'BULLISH' ? entry * (1 - riskPct) : entry * (1 + riskPct), dp);
        const risk = Math.abs(entry - sl);
        const tgt = round(dir === 'BULLISH' ? entry + risk * rMultiple : entry - risk * rMultiple, dp);
        const thesisPool = dir === 'BULLISH' ? BULL_THESES : dir === 'BEARISH' ? BEAR_THESES : NEUTRAL_THESES;

        const createdAt = daysAgo(dayOffset, 9 + Math.floor(rand() * 7), Math.floor(rand() * 59));
        const versions: VersionSpec[] = [{
          direction: dir,
          timeframeCode: pick(tfCodes),
          conviction: 1 + Math.floor(rand() * 5),
          entry: tradeable && dir !== 'NEUTRAL' ? entry : null,
          stopLoss: tradeable && dir !== 'NEUTRAL' ? sl : null,
          target: tradeable && dir !== 'NEUTRAL' ? tgt : null,
          thesis: `${pick(thesisPool)} ${inst.name} specifically: levels are being tracked against the ${inst.exchange} session close.`,
          createdAt,
          withChart: rand() > 0.25,
        }];

        // ~30% of views carry a second (and sometimes third) version.
        if (rand() > 0.7 && dayOffset > 12) {
          const laterOffset = Math.max(dayOffset - (3 + Math.floor(rand() * 10)), 1);
          const flip = rand() > 0.6;
          const newDir = flip ? (dir === 'BULLISH' ? 'BEARISH' : dir === 'BEARISH' ? 'BULLISH' : 'BULLISH') : dir;
          const nEntry = round(entry * (0.99 + rand() * 0.03), dp);
          const nRisk = nEntry * (0.02 + rand() * 0.025);
          const nSl = round(newDir === 'BULLISH' ? nEntry - nRisk : nEntry + nRisk, dp);
          const nTgt = round(newDir === 'BULLISH' ? nEntry + nRisk * (1.5 + rand() * 2) : nEntry - nRisk * (1.5 + rand() * 2), dp);
          const newPool = newDir === 'BULLISH' ? BULL_THESES : newDir === 'BEARISH' ? BEAR_THESES : NEUTRAL_THESES;
          versions.push({
            direction: newDir,
            timeframeCode: versions[0]!.timeframeCode,
            conviction: 1 + Math.floor(rand() * 5),
            entry: versions[0]!.entry ? nEntry : null,
            stopLoss: versions[0]!.entry ? nSl : null,
            target: versions[0]!.entry ? nTgt : null,
            thesis: `${pick(newPool)} Revisiting after ${flip ? 'the structure changed against the original call' : 'a fresh look at the same structure'}.`,
            notes: flip ? 'Direction changed from the previous version.' : 'Levels refreshed; direction unchanged.',
            createdAt: daysAgo(laterOffset, 10 + Math.floor(rand() * 5), Math.floor(rand() * 59)),
            withChart: rand() > 0.35,
          });
        }

        const last = versions[versions.length - 1]!;
        const closed = rand() > 0.45 && dayOffset > 10;
        const status = closed ? pick(outcomeChoices) : null;
        const rr = last.entry && last.stopLoss && last.target
          ? Math.abs(last.target - last.entry) / Math.abs(last.entry - last.stopLoss)
          : null;
        const resultR =
          status === 'TARGET_HIT' ? (rr ? round(rr, 2) : round(1.5 + rand() * 1.5, 2))
          : status === 'STOP_HIT' ? -1
          : status === 'INVALIDATED' ? 0
          : status === 'CLOSED_MANUALLY' ? round((rand() - 0.35) * 2, 2)
          : null;

        await createView({
          discussionId: disc.id, instrumentId: inst.id, ticker,
          analystId: analyst.id, analystName: analyst.name,
          versions,
          outcome: status
            ? {
                status,
                resultR,
                outcomeDate: daysAgo(Math.max(dayOffset - (5 + Math.floor(rand() * 8)), 1), 14, Math.floor(rand() * 59)),
              }
            : null,
        });
      }

      if (rand() > 0.55) {
        await prisma.comment.create({
          data: {
            userId: pick(users).id, discussionId: disc.id,
            text: pick([
              'Agree with the structure but I would want to see volume confirm before sizing up.',
              'Watch the level on the weekly close rather than intraday — we get faked out otherwise.',
              'Macro backdrop argues the other way. Keeping size small here.',
              'Good call-out. Adding this to the watchlist for the morning meeting.',
              'The risk/reward only works if we get the pullback. Chasing here is a poor entry.',
            ]),
            createdAt: daysAgo(Math.max(dayOffset - 1, 0), 12, Math.floor(rand() * 59)),
          },
        });
      }
    }
  }

  // A few views filed today so the dashboard's "today" panel is never empty.
  console.log('▸ Today’s activity…');
  const todayD = await createDiscussion({
    ticker: 'HDFCBANK', title: 'HDFC Bank — morning meeting', date: daysAgo(0, 9, 15),
    notes: 'Opening desk review for the session.', createdById: sumit.id, createdByName: sumit.name,
  });
  await createView({
    discussionId: todayD.id, instrumentId: bySymbol.HDFCBANK!.id, ticker: 'HDFCBANK',
    analystId: sumit.id, analystName: sumit.name,
    versions: [{
      direction: 'BULLISH', timeframeCode: 'SWING', conviction: 4,
      entry: 1680, stopLoss: 1638, target: 1795,
      thesis: 'Consolidation above the 200-DMA is resolving upward with credit growth commentary improving. Clean risk under the consolidation low and a target at the prior high.',
      tags: ['Breakout', 'Moving Average'],
      createdAt: daysAgo(0, 9, 32),
    }],
  });
  await createView({
    discussionId: todayD.id, instrumentId: bySymbol.HDFCBANK!.id, ticker: 'HDFCBANK',
    analystId: priya.id, analystName: priya.name,
    versions: [{
      direction: 'NEUTRAL', timeframeCode: 'SHORT_TERM', conviction: 2,
      thesis: 'Structure is constructive but the stock has run into the top of its two-month range on declining volume. I want the breakout to prove itself before I put a number on it.',
      tags: ['Support/Resistance', 'Volume'],
      createdAt: daysAgo(0, 9, 48), withChart: false,
    }],
  });

  console.log('▸ Activity log…');
  activity.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  await prisma.activityLog.createMany({ data: activity });

  const counts = {
    organizations: await prisma.organization.count(),
    teams: await prisma.team.count(),
    analysts: await prisma.user.count(),
    instruments: await prisma.instrument.count(),
    discussions: await prisma.discussion.count(),
    views: await prisma.view.count(),
    versions: await prisma.viewVersion.count(),
    outcomes: await prisma.viewOutcome.count(),
    charts: await prisma.chartAttachment.count(),
    comments: await prisma.comment.count(),
    activity: await prisma.activityLog.count(),
  };
  console.log('\n✔ Seed complete');
  console.table(counts);
  void viewCount;
  void versionCount;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
