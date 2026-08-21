import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from './db';
import { computeConsensus, computeRiskReward, isTerminalStatus, outcomeStatus, OPEN_STATUS_CODES, TERMINAL_STATUS_CODES, type Direction } from './domain';
import { marketData } from './market-data';

/**
 * Read layer. Pages call these; they never build Prisma queries inline, which
 * keeps the historical-integrity rules (always read the version chain, never
 * collapse it) in one place.
 */

export const viewVersionInclude = Prisma.validator<Prisma.ViewVersionInclude>()({
  timeframe: true,
  stopLossTimeframe: true,
  createdBy: true,
  marketRegime: true,
  charts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
  setupTags: { include: { setupTag: true } },
});

export const viewInclude = Prisma.validator<Prisma.ViewInclude>()({
  analyst: true,
  instrument: { include: { assetType: true } },
  discussion: true,
  currentVersion: { include: viewVersionInclude },
  outcomes: { orderBy: { outcomeDate: 'desc' } },
});

// ------------------------------------------------------------------ reference

export async function getReferenceData() {
  const [assetTypes, timeframes, setupTags, teams, regimes, strategies] = await Promise.all([
    prisma.assetType.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.timeframe.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.setupTag.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
    prisma.team.findMany({ orderBy: { name: 'asc' } }),
    prisma.marketRegime.findMany({ orderBy: { name: 'asc' } }),
    prisma.strategy.findMany({ where: { status: 'ACTIVE' }, orderBy: { createdAt: 'asc' }, select: { id: true, analystId: true, name: true } }),
  ]);
  return { assetTypes, timeframes, setupTags, teams, regimes, strategies };
}

export async function getAnalysts(opts: { includeInactive?: boolean } = {}) {
  return prisma.user.findMany({
    where: opts.includeInactive ? {} : { status: 'ACTIVE' },
    orderBy: [{ status: 'asc' }, { name: 'asc' }],
    include: { memberships: { include: { team: true } } },
  });
}

export async function getInstrumentOptions() {
  return prisma.instrument.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { ticker: 'asc' },
    include: { assetType: true },
  });
}

// ----------------------------------------------------------------- instrument

export async function getInstrumentByTicker(ticker: string) {
  return prisma.instrument.findFirst({
    where: { ticker: ticker.toUpperCase() },
    include: { assetType: true },
  });
}

/**
 * Current views = the most recent view of each analyst on this instrument,
 * regardless of which discussion it was filed in. This is deliberately a
 * per-analyst reduction, not a per-discussion one: the desk wants "what does
 * each person think now", and the count adapts to however many analysts exist.
 */
export async function getCurrentViewsForInstrument(instrumentId: string) {
  const views = await prisma.view.findMany({
    where: { instrumentId },
    include: viewInclude,
    orderBy: { updatedAt: 'desc' },
  });

  const latestByAnalyst = new Map<string, (typeof views)[number]>();
  for (const v of views) {
    const at = v.currentVersion?.createdAt ?? v.updatedAt;
    const existing = latestByAnalyst.get(v.analystId);
    const existingAt = existing?.currentVersion?.createdAt ?? existing?.updatedAt;
    if (!existing || (existingAt && at > existingAt)) latestByAnalyst.set(v.analystId, v);
  }

  return [...latestByAnalyst.values()].sort((a, b) => {
    const at = a.currentVersion?.createdAt ?? a.updatedAt;
    const bt = b.currentVersion?.createdAt ?? b.updatedAt;
    return bt.getTime() - at.getTime();
  });
}

export async function getInstrumentDiscussions(instrumentId: string) {
  const discussions = await prisma.discussion.findMany({
    where: { instrumentId },
    orderBy: { discussionDate: 'desc' },
    include: {
      createdBy: true,
      views: { include: { currentVersion: true, analyst: true } },
      _count: { select: { comments: true } },
    },
  });

  return discussions.map((d) => ({
    ...d,
    consensus: computeConsensus(d.views.map((v) => v.currentVersion?.direction ?? 'NEUTRAL')),
  }));
}

/**
 * Consensus at a point in time: for each analyst, the last version they had
 * filed on or before `at`. This is what makes historical snapshots honest —
 * we never paint today's opinions onto an old date.
 */
export async function getConsensusAt(instrumentId: string, at: Date) {
  const versions = await prisma.viewVersion.findMany({
    where: { view: { instrumentId }, createdAt: { lte: at } },
    orderBy: { createdAt: 'asc' },
    select: { direction: true, createdAt: true, view: { select: { analystId: true } } },
  });
  const byAnalyst = new Map<string, string>();
  for (const v of versions) byAnalyst.set(v.view.analystId, v.direction);
  return computeConsensus([...byAnalyst.values()]);
}

export async function getConsensusHistory(instrumentId: string) {
  const discussions = await prisma.discussion.findMany({
    where: { instrumentId },
    orderBy: { discussionDate: 'asc' },
    select: { id: true, title: true, discussionDate: true },
  });
  const out = [];
  for (const d of discussions) {
    // End of the discussion day, so views filed during the meeting are included.
    const cutoff = new Date(d.discussionDate);
    cutoff.setHours(23, 59, 59, 999);
    out.push({ ...d, consensus: await getConsensusAt(instrumentId, cutoff) });
  }
  return out;
}

export async function getDiscussion(id: string) {
  return prisma.discussion.findUnique({
    where: { id },
    include: {
      instrument: { include: { assetType: true } },
      createdBy: true,
      views: {
        include: { ...viewInclude, versions: { include: viewVersionInclude, orderBy: { versionNumber: 'asc' } } },
        orderBy: { createdAt: 'asc' },
      },
      comments: { include: { user: true }, orderBy: { createdAt: 'asc' } },
    },
  });
}

export async function getView(id: string) {
  return prisma.view.findUnique({
    where: { id },
    include: {
      ...viewInclude,
      versions: { include: viewVersionInclude, orderBy: { versionNumber: 'desc' } },
      comments: { include: { user: true }, orderBy: { createdAt: 'asc' } },
    },
  });
}

export async function getViewActivity(viewId: string) {
  return prisma.activityLog.findMany({
    where: { entityType: 'VIEW', entityId: viewId },
    orderBy: { createdAt: 'desc' },
    include: { user: true },
  });
}

// ------------------------------------------------------------- what changed

export interface ChangeEntry {
  id: string;
  at: Date;
  analyst: string;
  analystId: string;
  viewId: string;
  headline: string;
  details: string[];
  kind: 'DIRECTION' | 'LEVELS' | 'NEW' | 'OUTCOME' | 'CHART';
}

/**
 * Derives the "what changed recently" feed directly from the version chain and
 * the outcome log — nothing is written specially for it, so it can never drift
 * out of sync with the research record.
 */
export async function getInstrumentChanges(instrumentId: string, limit = 12): Promise<ChangeEntry[]> {
  const versions = await prisma.viewVersion.findMany({
    where: { view: { instrumentId } },
    orderBy: { createdAt: 'desc' },
    take: 60,
    include: {
      view: { include: { analyst: true, instrument: true } },
      previousVersion: true,
      charts: true,
    },
  });

  const entries: ChangeEntry[] = [];
  const fmt = (n: number | null | undefined, cur: string) =>
    n == null ? '—' : `${cur === 'INR' ? '₹' : cur === 'USD' ? '$' : ''}${n.toLocaleString('en-US')}`;

  for (const v of versions) {
    const cur = v.view.instrument.currency;
    const prev = v.previousVersion;
    if (!prev) {
      entries.push({
        id: v.id,
        at: v.createdAt,
        analyst: v.view.analyst.name,
        analystId: v.view.analystId,
        viewId: v.viewId,
        kind: 'NEW',
        headline: `${v.view.analyst.name} opened a ${v.direction.toLowerCase()} view`,
        details: v.entry != null ? [`Entry ${fmt(v.entry, cur)} · Stop ${fmt(v.stopLoss, cur)} · Target ${fmt(v.target, cur)}`] : ['Research-only view — no trade levels'],
      });
      continue;
    }

    const details: string[] = [];
    if (prev.entry !== v.entry) details.push(`Entry ${fmt(prev.entry, cur)} → ${fmt(v.entry, cur)}`);
    if (prev.stopLoss !== v.stopLoss) details.push(`SL ${fmt(prev.stopLoss, cur)} → ${fmt(v.stopLoss, cur)}`);
    if (prev.target !== v.target) details.push(`Target ${fmt(prev.target, cur)} → ${fmt(v.target, cur)}`);
    if (prev.conviction !== v.conviction) details.push(`Conviction ${prev.conviction ?? '—'} → ${v.conviction ?? '—'}`);
    if (prev.timeframeId !== v.timeframeId) details.push('Timeframe changed');
    if (prev.thesis !== v.thesis) details.push('Thesis rewritten');
    if (v.charts.length) details.push(`${v.charts.length} chart${v.charts.length > 1 ? 's' : ''} attached`);

    const flipped = prev.direction !== v.direction;
    entries.push({
      id: v.id,
      at: v.createdAt,
      analyst: v.view.analyst.name,
      analystId: v.view.analystId,
      viewId: v.viewId,
      kind: flipped ? 'DIRECTION' : 'LEVELS',
      headline: flipped
        ? `${v.view.analyst.name} changed ${prev.direction.toLowerCase()} → ${v.direction.toLowerCase()}`
        : `${v.view.analyst.name} updated their view (v${v.versionNumber})`,
      details,
    });
  }

  const outcomes = await prisma.viewOutcome.findMany({
    where: { view: { instrumentId }, status: { in: TERMINAL_STATUS_CODES } },
    orderBy: { outcomeDate: 'desc' },
    take: 20,
    include: { view: { include: { analyst: true } } },
  });
  for (const o of outcomes) {
    entries.push({
      id: o.id,
      at: o.outcomeDate,
      analyst: o.view.analyst.name,
      analystId: o.view.analystId,
      viewId: o.viewId,
      kind: 'OUTCOME',
      headline: `${o.view.analyst.name} marked ${outcomeStatus(o.status).label}`,
      details: o.resultR != null ? [`Result ${o.resultR > 0 ? '+' : ''}${o.resultR.toFixed(2)}R`] : [],
    });
  }

  return entries.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}

// -------------------------------------------------------------------- search

export interface SearchResults {
  instruments: Array<{ id: string; ticker: string; name: string; assetType: string; sector: string | null; viewCount: number }>;
  discussions: Array<{ id: string; title: string; date: Date; ticker: string }>;
  views: Array<{ id: string; ticker: string; analyst: string; direction: string; updatedAt: Date }>;
  analysts: Array<{ id: string; name: string; title: string | null; status: string }>;
}

export async function search(qRaw: string): Promise<SearchResults> {
  const q = qRaw.trim();
  if (!q) return { instruments: [], discussions: [], views: [], analysts: [] };

  // SQLite `contains` is case-insensitive for ASCII with the default collation
  // only for LIKE, which Prisma uses here — good enough and index-friendly.
  const instruments = await prisma.instrument.findMany({
    where: {
      status: 'ACTIVE',
      OR: [{ ticker: { contains: q } }, { name: { contains: q } }, { aliases: { contains: q } }],
    },
    include: { assetType: true, _count: { select: { views: true } } },
    take: 8,
  });

  // Prefix matches on the ticker rank first — typing "REL" should hit RELIANCE.
  const upper = q.toUpperCase();
  instruments.sort((a, b) => {
    const rank = (i: typeof a) =>
      i.ticker === upper ? 0 : i.ticker.startsWith(upper) ? 1 : i.name.toUpperCase().startsWith(upper) ? 2 : 3;
    return rank(a) - rank(b) || a.ticker.localeCompare(b.ticker);
  });

  const instrumentIds = instruments.map((i) => i.id);

  const [discussions, views, analysts] = await Promise.all([
    prisma.discussion.findMany({
      where: { OR: [{ title: { contains: q } }, { instrument: { ticker: { contains: q } } }, { instrumentId: { in: instrumentIds } }] },
      orderBy: { discussionDate: 'desc' },
      take: 6,
      include: { instrument: true },
    }),
    prisma.view.findMany({
      where: { OR: [{ instrumentId: { in: instrumentIds } }, { analyst: { name: { contains: q } } }] },
      orderBy: { updatedAt: 'desc' },
      take: 6,
      include: { analyst: true, instrument: true, currentVersion: true },
    }),
    prisma.user.findMany({
      where: { OR: [{ name: { contains: q } }, { email: { contains: q } }] },
      take: 4,
    }),
  ]);

  return {
    instruments: instruments.map((i) => ({
      id: i.id, ticker: i.ticker, name: i.name, assetType: i.assetType.name,
      sector: i.sector, viewCount: i._count.views,
    })),
    discussions: discussions.map((d) => ({ id: d.id, title: d.title, date: d.discussionDate, ticker: d.instrument.ticker })),
    views: views.map((v) => ({
      id: v.id, ticker: v.instrument.ticker, analyst: v.analyst.name,
      direction: v.currentVersion?.direction ?? 'NEUTRAL', updatedAt: v.updatedAt,
    })),
    analysts: analysts.map((a) => ({ id: a.id, name: a.name, title: a.title, status: a.status })),
  };
}

// ----------------------------------------------------------------- dashboard

export async function getDashboardData(teamId?: string | null) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  // Team scoping is applied to the analysts whose work we count, so "All Teams"
  // and a specific desk share exactly one code path.
  let analystFilter: { analystId?: { in: string[] } } = {};
  let userIds: string[] | null = null;
  if (teamId) {
    const memberships = await prisma.teamMembership.findMany({ where: { teamId }, select: { userId: true } });
    userIds = memberships.map((m) => m.userId);
    analystFilter = { analystId: { in: userIds } };
  }

  const [viewsToday, versionsToday, discussionsToday, recentDiscussions, recentChanges, activity] =
    await Promise.all([
      prisma.view.count({ where: { createdAt: { gte: startOfDay }, ...analystFilter } }),
      prisma.viewVersion.count({
        where: { createdAt: { gte: startOfDay }, versionNumber: { gt: 1 }, ...(userIds ? { createdById: { in: userIds } } : {}) },
      }),
      prisma.discussion.count({ where: { discussionDate: { gte: startOfDay }, ...(userIds ? { createdById: { in: userIds } } : {}) } }),
      prisma.discussion.findMany({
        where: userIds ? { createdById: { in: userIds } } : {},
        orderBy: { discussionDate: 'desc' },
        take: 6,
        include: { instrument: true, createdBy: true, views: { select: { currentVersion: { select: { direction: true } } } } },
      }),
      prisma.viewVersion.findMany({
        where: userIds ? { createdById: { in: userIds } } : {},
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { view: { include: { analyst: true, instrument: true } }, previousVersion: true, timeframe: true },
      }),
      prisma.activityLog.findMany({
        where: userIds ? { userId: { in: userIds } } : {},
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: { user: true },
      }),
    ]);

  const openViews = await prisma.view.findMany({
    where: { currentStatus: { in: OPEN_STATUS_CODES }, ...analystFilter },
    include: { analyst: true, instrument: true, currentVersion: { include: { timeframe: true } } },
    orderBy: { updatedAt: 'desc' },
  });

  // Consensus per instrument, from each analyst's latest view.
  const consensusByInstrument = await getConsensusByInstrument(userIds);

  // Proximity to target/stop uses the mock quote layer; when a real provider is
  // wired in this block needs no changes.
  const tickers = [...new Set(openViews.map((v) => v.instrument.ticker))];
  const quotes = await marketData().getQuotes(tickers);

  const approaching = openViews
    .map((v) => {
      const ver = v.currentVersion;
      const q = quotes[v.instrument.ticker];
      if (!ver || !q || ver.entry == null || ver.target == null || ver.stopLoss == null) return null;
      const span = Math.abs(ver.target - ver.stopLoss);
      if (span <= 0) return null;
      const toTarget = Math.abs(ver.target - q.price) / span;
      const toStop = Math.abs(ver.stopLoss - q.price) / span;
      const nearest = Math.min(toTarget, toStop);
      if (nearest > 0.18) return null;
      return { view: v, price: q.price, near: toTarget < toStop ? ('TARGET' as const) : ('STOP' as const), distance: nearest };
    })
    .filter(Boolean)
    .sort((a, b) => a!.distance - b!.distance)
    .slice(0, 6) as Array<{ view: (typeof openViews)[number]; price: number; near: 'TARGET' | 'STOP'; distance: number }>;

  // Lightweight team-level totals for the hero stats strip
  const allViews = await prisma.view.findMany({
    where: analystFilter,
    select: {
      currentStatus: true,
      outcomes: { orderBy: { outcomeDate: 'desc' }, take: 1, select: { resultR: true, status: true } },
    },
  });
  const decidedStatuses = ['TARGET_HIT', 'STOP_HIT', 'INVALIDATED', 'EXPIRED', 'CLOSED_MANUALLY'];
  let totalViews = 0, targetHit = 0, stopHit = 0, rSum = 0, rCount = 0;
  for (const v of allViews) {
    totalViews++;
    if (v.currentStatus === 'TARGET_HIT') targetHit++;
    if (v.currentStatus === 'STOP_HIT') stopHit++;
    const o = v.outcomes[0];
    if (o && decidedStatuses.includes(o.status) && o.resultR != null) {
      rSum += o.resultR; rCount++;
    }
  }
  const decided = targetHit + stopHit;
  const teamStats = {
    totalViews,
    activeViews: openViews.length,
    targetHit,
    stopHit,
    winRate: decided > 0 ? Math.round((targetHit / decided) * 100) : null,
    avgR: rCount > 0 ? rSum / rCount : null,
    totalR: rSum,
  };

  return {
    today: { views: viewsToday, updates: versionsToday, discussions: discussionsToday },
    recentDiscussions: recentDiscussions.map((d) => ({
      ...d,
      consensus: computeConsensus(d.views.map((v) => v.currentVersion?.direction ?? 'NEUTRAL')),
    })),
    recentChanges,
    activity,
    openViews: openViews.slice(0, 20),
    openViewCount: openViews.length,
    consensus: consensusByInstrument,
    approaching,
    teamStats,
  };
}

export interface InstrumentConsensus {
  instrumentId: string;
  ticker: string;
  name: string;
  assetType: string;
  consensus: ReturnType<typeof computeConsensus>;
  lastActivity: Date;
}

export async function getConsensusByInstrument(userIds: string[] | null = null): Promise<InstrumentConsensus[]> {
  const views = await prisma.view.findMany({
    where: userIds ? { analystId: { in: userIds } } : {},
    include: {
      instrument: { include: { assetType: true } },
      currentVersion: { select: { direction: true, createdAt: true } },
    },
  });

  // Latest view per (instrument, analyst) — never double-count an analyst who
  // has spoken in five different discussions.
  const latest = new Map<string, { direction: string; at: Date; instrument: (typeof views)[number]['instrument'] }>();
  for (const v of views) {
    if (!v.currentVersion) continue;
    const key = `${v.instrumentId}:${v.analystId}`;
    const prev = latest.get(key);
    if (!prev || v.currentVersion.createdAt > prev.at) {
      latest.set(key, { direction: v.currentVersion.direction, at: v.currentVersion.createdAt, instrument: v.instrument });
    }
  }

  const grouped = new Map<string, { directions: string[]; instrument: (typeof views)[number]['instrument']; last: Date }>();
  for (const [key, val] of latest) {
    const instrumentId = key.split(':')[0]!;
    const g = grouped.get(instrumentId);
    if (g) {
      g.directions.push(val.direction);
      if (val.at > g.last) g.last = val.at;
    } else {
      grouped.set(instrumentId, { directions: [val.direction], instrument: val.instrument, last: val.at });
    }
  }

  return [...grouped.entries()]
    .map(([instrumentId, g]) => ({
      instrumentId,
      ticker: g.instrument.ticker,
      name: g.instrument.name,
      assetType: g.instrument.assetType.name,
      consensus: computeConsensus(g.directions),
      lastActivity: g.last,
    }))
    .sort((a, b) => b.lastActivity.getTime() - a.lastActivity.getTime());
}

// ----------------------------------------------------------------- analytics

export interface PerformanceRow {
  key: string;
  label: string;
  total: number;
  closed: number;
  targetHit: number;
  stopHit: number;
  invalidated: number;
  winRate: number | null;
  avgR: number | null;
}

function emptyRow(key: string, label: string): PerformanceRow {
  return { key, label, total: 0, closed: 0, targetHit: 0, stopHit: 0, invalidated: 0, winRate: null, avgR: null };
}

function finalise(rows: Map<string, PerformanceRow>, rTotals: Map<string, number[]>) {
  return [...rows.values()]
    .map((r) => {
      const rs = rTotals.get(r.key) ?? [];
      const counted = r.targetHit + r.stopHit + r.invalidated;
      return {
        ...r,
        winRate: counted > 0 ? (r.targetHit / counted) * 100 : null,
        avgR: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
      };
    })
    .sort((a, b) => b.total - a.total);
}

/**
 * One analytics primitive, sliced by whatever dimension is requested. Adding a
 * new dimension is a new `keyFn`, not new query code — which is what keeps the
 * analytics honest when setups, timeframes or analysts change.
 */
export async function getPerformance(opts: {
  analystId?: string;
  teamUserIds?: string[] | null;
} = {}) {
  const where: Record<string, unknown> = {};
  if (opts.analystId) where.analystId = opts.analystId;
  else if (opts.teamUserIds) where.analystId = { in: opts.teamUserIds };

  const views = await prisma.view.findMany({
    where,
    include: {
      analyst: true,
      instrument: { include: { assetType: true } },
      currentVersion: { include: { timeframe: true, setupTags: { include: { setupTag: true } } } },
      outcomes: { orderBy: { outcomeDate: 'desc' }, take: 1 },
    },
  });

  const dims: Record<string, { rows: Map<string, PerformanceRow>; r: Map<string, number[]> }> = {
    analyst: { rows: new Map(), r: new Map() },
    direction: { rows: new Map(), r: new Map() },
    setup: { rows: new Map(), r: new Map() },
    assetType: { rows: new Map(), r: new Map() },
    timeframe: { rows: new Map(), r: new Map() },
    conviction: { rows: new Map(), r: new Map() },
    instrument: { rows: new Map(), r: new Map() },
    outcome: { rows: new Map(), r: new Map() },
  };

  const totals = { total: 0, active: 0, targetHit: 0, stopHit: 0, invalidated: 0, expired: 0, closedManually: 0, rSum: 0, rCount: 0 };

  const bump = (dim: string, key: string, label: string, status: string, resultR: number | null) => {
    const d = dims[dim]!;
    if (!d.rows.has(key)) d.rows.set(key, emptyRow(key, label));
    const row = d.rows.get(key)!;
    row.total++;
    if (isTerminalStatus(status)) row.closed++;
    if (status === 'TARGET_HIT') row.targetHit++;
    if (status === 'STOP_HIT') row.stopHit++;
    if (status === 'INVALIDATED') row.invalidated++;
    if (resultR != null) {
      if (!d.r.has(key)) d.r.set(key, []);
      d.r.get(key)!.push(resultR);
    }
  };

  for (const v of views) {
    const ver = v.currentVersion;
    if (!ver) continue;
    const outcome = v.outcomes[0];
    const status = v.currentStatus;
    const resultR = outcome && isTerminalStatus(outcome.status) ? outcome.resultR : null;

    totals.total++;
    if (!isTerminalStatus(status)) totals.active++;
    if (status === 'TARGET_HIT') totals.targetHit++;
    if (status === 'STOP_HIT') totals.stopHit++;
    if (status === 'INVALIDATED') totals.invalidated++;
    if (status === 'EXPIRED') totals.expired++;
    if (status === 'CLOSED_MANUALLY') totals.closedManually++;
    if (resultR != null) {
      totals.rSum += resultR;
      totals.rCount++;
    }

    bump('analyst', v.analystId, v.analyst.name, status, resultR);
    bump('direction', ver.direction, ver.direction, status, resultR);
    bump('assetType', v.instrument.assetTypeId, v.instrument.assetType.name, status, resultR);
    bump('timeframe', ver.timeframeId, ver.timeframe.name, status, resultR);
    bump('instrument', v.instrumentId, v.instrument.ticker, status, resultR);
    bump('outcome', status, status, status, resultR);
    bump('conviction', String(ver.conviction ?? 0), ver.conviction ? `Conviction ${ver.conviction}` : 'Not stated', status, resultR);
    for (const t of ver.setupTags) bump('setup', t.setupTagId, t.setupTag.name, status, resultR);
  }

  const counted = totals.targetHit + totals.stopHit + totals.invalidated;
  return {
    totals: {
      ...totals,
      avgR: totals.rCount ? totals.rSum / totals.rCount : null,
      winRate: counted ? (totals.targetHit / counted) * 100 : null,
      closed: totals.total - totals.active,
    },
    byAnalyst: finalise(dims.analyst!.rows, dims.analyst!.r),
    byDirection: finalise(dims.direction!.rows, dims.direction!.r),
    bySetup: finalise(dims.setup!.rows, dims.setup!.r),
    byAssetType: finalise(dims.assetType!.rows, dims.assetType!.r),
    byTimeframe: finalise(dims.timeframe!.rows, dims.timeframe!.r),
    byConviction: finalise(dims.conviction!.rows, dims.conviction!.r).sort((a, b) => a.key.localeCompare(b.key)),
    byInstrument: finalise(dims.instrument!.rows, dims.instrument!.r),
    byOutcome: finalise(dims.outcome!.rows, dims.outcome!.r),
  };
}

export async function getTeamUserIds(teamId?: string | null) {
  if (!teamId) return null;
  const rows = await prisma.teamMembership.findMany({ where: { teamId }, select: { userId: true } });
  return rows.map((r) => r.userId);
}

export async function getAnalyst(id: string) {
  return prisma.user.findUnique({
    where: { id },
    include: { memberships: { include: { team: true } }, organization: true },
  });
}

// --------------------------------------------------------------- view filters

export interface ViewFilters {
  analystId?: string;
  status?: string;
  direction?: string;
  instrumentId?: string;
  assetTypeId?: string;
  timeframeId?: string;
  setupTagId?: string;
  from?: string;
  to?: string;
}

export async function getFilteredViews(filters: ViewFilters) {
  const where: Record<string, unknown> = {};
  if (filters.analystId) where.analystId = filters.analystId;
  if (filters.status) where.currentStatus = filters.status;
  if (filters.instrumentId) where.instrumentId = filters.instrumentId;
  if (filters.assetTypeId) where.instrument = { assetTypeId: filters.assetTypeId };

  const versionWhere: Record<string, unknown> = {};
  if (filters.direction) versionWhere.direction = filters.direction;
  if (filters.timeframeId) versionWhere.timeframeId = filters.timeframeId;
  if (filters.setupTagId) versionWhere.setupTags = { some: { setupTagId: filters.setupTagId } };
  if (Object.keys(versionWhere).length) where.currentVersion = versionWhere;

  if (filters.from || filters.to) {
    const range: Record<string, Date> = {};
    if (filters.from) range.gte = new Date(filters.from);
    if (filters.to) {
      const to = new Date(filters.to);
      to.setHours(23, 59, 59, 999);
      range.lte = to;
    }
    where.updatedAt = range;
  }

  return prisma.view.findMany({
    where,
    include: { ...viewInclude, discussion: true },
    orderBy: { updatedAt: 'desc' },
    take: 200,
  });
}

export function riskRewardOf(version: { direction: string; entry: number | null; stopLoss: number | null; target: number | null } | null) {
  if (!version) return null;
  return computeRiskReward(version);
}

export function directionOf(v: { currentVersion?: { direction: string } | null }): Direction {
  return (v.currentVersion?.direction ?? 'NEUTRAL') as Direction;
}
