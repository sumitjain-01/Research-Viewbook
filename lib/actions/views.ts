'use server';

import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { viewVersionSchema } from '@/lib/validation';
import { computeRiskReward, impliedResultR } from '@/lib/domain';
import { detectOutcomeForView } from '@/lib/actions/detect-outcomes';

async function getSessionAnalystId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return (session?.user as any)?.id ?? null;
}

/**
 * Write layer for research records.
 *
 * The single most important invariant in this application lives here: a
 * ViewVersion is written once and never updated. "Editing a view" always means
 * appending a new version and re-pointing View.currentVersionId at it.
 */

export interface ActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  viewId?: string;
  discussionId?: string;
}

function parseVersion(formData: FormData) {
  const raw = {
    direction: String(formData.get('direction') ?? ''),
    timeframeId: String(formData.get('timeframeId') ?? ''),
    conviction: formData.get('conviction'),
    entry: formData.get('entry'),
    stopLoss: formData.get('stopLoss'),
    stopLossType: formData.get('stopLossType') ? String(formData.get('stopLossType')) : 'TOUCH',
    stopLossTimeframeId: formData.get('stopLossTimeframeId') ? String(formData.get('stopLossTimeframeId')) : null,
    target: formData.get('target'),
    thesis: String(formData.get('thesis') ?? ''),
    notes: formData.get('notes') ? String(formData.get('notes')) : null,
    setupTagIds: formData.getAll('setupTagIds').map(String).filter(Boolean),
    marketRegimeId: formData.get('marketRegimeId') ? String(formData.get('marketRegimeId')) : null,
  };
  return viewVersionSchema.safeParse(raw);
}

async function logActivity(entry: {
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  instrumentId?: string;
  description: string;
  metadata?: unknown;
}) {
  await prisma.activityLog.create({
    data: {
      userId: entry.userId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      instrumentId: entry.instrumentId ?? null,
      description: entry.description,
      metadata: entry.metadata ? JSON.stringify(entry.metadata) : null,
    },
  });
}

async function attachCharts(viewVersionId: string, formData: FormData) {
  // The client uploads through /api/upload first and sends back the stored
  // metadata as JSON, so this action never touches the filesystem.
  const raw = formData.get('charts');
  if (!raw) return;
  let parsed: Array<{ fileName: string; filePath: string; mimeType: string; fileSize: number }> = [];
  try {
    parsed = JSON.parse(String(raw));
  } catch {
    return;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return;

  const primaryIndex = Number(formData.get('primaryChartIndex') ?? 0);
  await prisma.chartAttachment.createMany({
    data: parsed
      .filter((c) => typeof c?.filePath === 'string' && (c.filePath.startsWith('/uploads/charts/') || c.filePath.startsWith('https://')))
      .map((c, i) => ({
        viewVersionId,
        fileName: c.fileName,
        filePath: c.filePath,
        mimeType: c.mimeType,
        fileSize: c.fileSize,
        isPrimary: i === (Number.isFinite(primaryIndex) ? primaryIndex : 0),
      })),
  });
}

// ------------------------------------------------------------- create a view

export async function createViewAction(formData: FormData): Promise<ActionResult> {
  const analystId = await getSessionAnalystId();
  if (!analystId) return { ok: false, error: 'You must be signed in to file a view' };

  let instrumentId = String(formData.get('instrumentId') ?? '');
  const instrumentQuery = String(formData.get('instrumentQuery') ?? '').trim();
  let discussionId = String(formData.get('discussionId') ?? '');
  if (!instrumentId && !instrumentQuery) return { ok: false, error: 'Type an instrument name or ticker' };

  const parsed = parseVersion(formData);
  if (!parsed.success) {
    return { ok: false, error: 'Please correct the highlighted fields', fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }
  const data = parsed.data;

  const analyst = await prisma.user.findUnique({ where: { id: analystId } });
  if (!analyst) return { ok: false, error: 'Analyst not found' };

  // Auto-create instrument if the user typed a new name/ticker
  if (!instrumentId && instrumentQuery) {
    const org = await prisma.organization.findFirst();
    if (!org) return { ok: false, error: 'Create an organization in Settings first' };

    // Try to find by ticker match first (case-insensitive)
    const existing = await prisma.instrument.findFirst({
      where: { ticker: { equals: instrumentQuery.toUpperCase() } },
    });
    if (existing) {
      instrumentId = existing.id;
    } else {
      // Derive ticker from query — use first word if it looks like "TICKER — Name",
      // otherwise use the whole string uppercased
      const dashIdx = instrumentQuery.indexOf('—');
      const ticker = dashIdx > 0
        ? instrumentQuery.slice(0, dashIdx).trim().toUpperCase()
        : instrumentQuery.toUpperCase().replace(/[^A-Z0-9&. ]/g, '').trim().split(/\s+/)[0] || instrumentQuery.toUpperCase();
      const name = dashIdx > 0
        ? instrumentQuery.slice(dashIdx + 1).trim() || ticker
        : instrumentQuery;

      const defaultAssetType = await prisma.assetType.findFirst({ where: { status: 'ACTIVE' }, orderBy: { sortOrder: 'asc' } });
      if (!defaultAssetType) return { ok: false, error: 'Add at least one Asset Type in Settings first' };

      const yahooTicker = String(formData.get('instrumentYahooTicker') ?? '').trim() || null;
      const instrumentCurrency = String(formData.get('instrumentCurrency') ?? '').trim() || 'INR';
      const created = await prisma.instrument.create({
        data: {
          ticker,
          name,
          organizationId: org.id,
          assetTypeId: defaultAssetType.id,
          currency: instrumentCurrency,
          yahooTicker,
        },
      });
      instrumentId = created.id;
      revalidatePath('/instruments');
      revalidatePath('/settings');
    }
  }

  const instrument = await prisma.instrument.findUnique({ where: { id: instrumentId } });
  if (!instrument) return { ok: false, error: 'Instrument not found' };

  // No discussion chosen — open one so the view always has a meeting context.
  if (!discussionId || discussionId === 'NEW') {
    const title = String(formData.get('newDiscussionTitle') ?? '').trim() || `${instrument.name} — research discussion`;
    const dateRaw = String(formData.get('discussionDate') ?? '');
    const date = dateRaw ? new Date(dateRaw) : new Date();
    if (Number.isNaN(date.getTime())) return { ok: false, error: 'Invalid discussion date' };
    const created = await prisma.discussion.create({
      data: { instrumentId, title, discussionDate: date, createdById: analystId },
    });
    discussionId = created.id;
    await logActivity({
      userId: analystId, action: 'DISCUSSION_CREATED', entityType: 'DISCUSSION', entityId: created.id,
      instrumentId, description: `${analyst.name} opened discussion “${title}” on ${instrument.ticker}`,
    });
  } else {
    const disc = await prisma.discussion.findUnique({ where: { id: discussionId } });
    if (!disc || disc.instrumentId !== instrumentId) {
      return { ok: false, error: 'That discussion does not belong to this instrument' };
    }
  }

  const strategyId = String(formData.get('strategyId') ?? '').trim() || null;

  const view = await prisma.view.create({
    data: { discussionId, instrumentId, analystId, strategyId: strategyId || null },
  });

  const version = await prisma.viewVersion.create({
    data: {
      viewId: view.id,
      versionNumber: 1,
      direction: data.direction,
      timeframeId: data.timeframeId,
      conviction: data.conviction,
      entry: data.entry,
      stopLoss: data.stopLoss,
      stopLossType: data.stopLossType ?? 'TOUCH',
      stopLossTimeframeId: data.stopLossTimeframeId || null,
      target: data.target,
      thesis: data.thesis,
      notes: data.notes ?? null,
      marketRegimeId: data.marketRegimeId || null,
      createdById: analystId,
    },
  });

  if (data.setupTagIds.length) {
    await prisma.viewVersionSetupTag.createMany({
      data: data.setupTagIds.map((setupTagId) => ({ viewVersionId: version.id, setupTagId })),
    });
  }
  await attachCharts(version.id, formData);

  // A complete tradeable setup starts PENDING unless the analyst marks it as a
  // market/CMP entry (already triggered). Research-only views are always ACTIVE.
  const isTradeable = data.entry != null && data.stopLoss != null && data.target != null;
  const isMarketEntry = formData.get('isMarketEntry') === '1';
  const initialStatus = isTradeable && !isMarketEntry ? 'PENDING' : 'ACTIVE';

  await prisma.view.update({ where: { id: view.id }, data: { currentVersionId: version.id, currentStatus: initialStatus } });
  await prisma.viewOutcome.create({
    data: { viewId: view.id, status: initialStatus, outcomeDate: new Date(), createdById: analystId },
  });

  await logActivity({
    userId: analystId, action: 'VIEW_CREATED', entityType: 'VIEW', entityId: view.id,
    instrumentId,
    description: `${analyst.name} created a ${data.direction.toLowerCase()} view on ${instrument.ticker}`,
    metadata: { direction: data.direction, entry: data.entry, stopLoss: data.stopLoss, target: data.target },
  });

  // Replay price history immediately so a view that is already triggered (or
  // already resolved) shows the truth without waiting for the daily job.
  // Auto-detection disabled — analysts mark outcomes manually via the view page.
  // (Mock price provider was incorrectly triggering TARGET_HIT on new views.)

  revalidatePath('/');
  revalidatePath(`/instruments/${instrument.ticker}`);
  revalidatePath(`/discussions/${discussionId}`);
  revalidatePath('/my-views');
  return { ok: true, viewId: view.id, discussionId };
}

// ------------------------------------------------------------- update a view

/**
 * Appends a new version. The previous version row is read for the change log
 * and then left completely untouched.
 */
export async function updateViewAction(formData: FormData): Promise<ActionResult> {
  const viewId = String(formData.get('viewId') ?? '');
  if (!viewId) return { ok: false, error: 'Missing view' };
  const editorId = await getSessionAnalystId();
  if (!editorId) return { ok: false, error: 'You must be signed in to update a view' };
  // Verify ownership — only the view's analyst can update it
  const viewOwner = await prisma.view.findUnique({ where: { id: viewId }, select: { analystId: true } });
  if (!viewOwner || viewOwner.analystId !== editorId) return { ok: false, error: 'You can only update your own views' };

  const parsed = parseVersion(formData);
  if (!parsed.success) {
    return { ok: false, error: 'Please correct the highlighted fields', fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }
  const data = parsed.data;

  const view = await prisma.view.findUnique({
    where: { id: viewId },
    include: {
      currentVersion: true,
      instrument: true,
      analyst: true,
      versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
    },
  });
  if (!view) return { ok: false, error: 'View not found' };

  const editor = await prisma.user.findUnique({ where: { id: editorId } });
  if (!editor) return { ok: false, error: 'Analyst not found' };

  const previous = view.versions[0] ?? view.currentVersion;
  const nextNumber = (previous?.versionNumber ?? 0) + 1;

  const version = await prisma.viewVersion.create({
    data: {
      viewId,
      versionNumber: nextNumber,
      direction: data.direction,
      timeframeId: data.timeframeId,
      conviction: data.conviction,
      entry: data.entry,
      stopLoss: data.stopLoss,
      stopLossType: data.stopLossType ?? 'TOUCH',
      stopLossTimeframeId: data.stopLossTimeframeId || null,
      target: data.target,
      thesis: data.thesis,
      notes: data.notes ?? null,
      marketRegimeId: data.marketRegimeId || null,
      previousVersionId: previous?.id ?? null,
      createdById: editorId,
    },
  });

  if (data.setupTagIds.length) {
    await prisma.viewVersionSetupTag.createMany({
      data: data.setupTagIds.map((setupTagId) => ({ viewVersionId: version.id, setupTagId })),
    });
  }
  await attachCharts(version.id, formData);

  const updateStrategyId = String(formData.get('strategyId') ?? '').trim();
  await prisma.view.update({
    where: { id: viewId },
    data: {
      currentVersionId: version.id,
      updatedAt: new Date(),
      ...(updateStrategyId !== '' ? { strategyId: updateStrategyId || null } : {}),
    },
  });

  const changes: string[] = [];
  if (previous) {
    if (previous.direction !== data.direction) changes.push(`${previous.direction} → ${data.direction}`);
    if (previous.entry !== data.entry) changes.push(`entry ${previous.entry ?? '—'} → ${data.entry ?? '—'}`);
    if (previous.stopLoss !== data.stopLoss) changes.push(`stop ${previous.stopLoss ?? '—'} → ${data.stopLoss ?? '—'}`);
    if (previous.target !== data.target) changes.push(`target ${previous.target ?? '—'} → ${data.target ?? '—'}`);
  }

  await logActivity({
    userId: editorId,
    action: previous && previous.direction !== data.direction ? 'DIRECTION_CHANGED' : 'VIEW_UPDATED',
    entityType: 'VIEW',
    entityId: viewId,
    instrumentId: view.instrumentId,
    description: `${editor.name} updated the ${view.instrument.ticker} view to v${nextNumber}${changes.length ? ` (${changes.join(', ')})` : ''}`,
    metadata: { versionNumber: nextNumber, changes },
  });

  revalidatePath('/');
  revalidatePath(`/instruments/${view.instrument.ticker}`);
  revalidatePath(`/views/${viewId}`);
  revalidatePath(`/discussions/${view.discussionId}`);
  revalidatePath('/my-views');
  return { ok: true, viewId };
}

// ------------------------------------------------------------------- outcome

export async function recordOutcomeAction(formData: FormData): Promise<ActionResult> {
  const viewId = String(formData.get('viewId') ?? '');
  const status = String(formData.get('status') ?? '');
  const userId = await getSessionAnalystId() ?? '';
  const notes = formData.get('notes') ? String(formData.get('notes')) : null;
  const dateRaw = String(formData.get('outcomeDate') ?? '');
  const resultRRaw = String(formData.get('resultR') ?? '').trim();
  const maeRaw = String(formData.get('mae') ?? '').trim();
  const mfeRaw = String(formData.get('mfe') ?? '').trim();

  if (!viewId || !status) return { ok: false, error: 'Status is required' };

  const view = await prisma.view.findUnique({
    where: { id: viewId },
    include: { currentVersion: true, instrument: true, analyst: true },
  });
  if (!view) return { ok: false, error: 'View not found' };

  const outcomeDate = dateRaw ? new Date(dateRaw) : new Date();
  if (Number.isNaN(outcomeDate.getTime())) return { ok: false, error: 'Invalid outcome date' };

  let resultR: number | null = resultRRaw === '' ? null : Number(resultRRaw);
  if (resultR != null && !Number.isFinite(resultR)) return { ok: false, error: 'Result R must be a number' };
  if (resultR == null) {
    // Derive it from the levels when we honestly can; otherwise leave it blank.
    resultR = impliedResultR(status, computeRiskReward(view.currentVersion ?? { direction: 'NEUTRAL' }));
  }

  const mae = maeRaw === '' ? null : Number(maeRaw);
  const mfe = mfeRaw === '' ? null : Number(mfeRaw);

  await prisma.viewOutcome.create({
    data: {
      viewId, status, resultR, outcomeDate, notes, createdById: userId || null,
      mae: mae != null && Number.isFinite(mae) ? mae : null,
      mfe: mfe != null && Number.isFinite(mfe) ? mfe : null,
    },
  });
  await prisma.view.update({ where: { id: viewId }, data: { currentStatus: status, updatedAt: new Date() } });

  if (userId) {
    const actor = await prisma.user.findUnique({ where: { id: userId } });
    await logActivity({
      userId,
      action: 'OUTCOME_RECORDED',
      entityType: 'VIEW',
      entityId: viewId,
      instrumentId: view.instrumentId,
      description: `${actor?.name ?? 'Someone'} marked ${view.instrument.ticker} ${status.replace(/_/g, ' ').toLowerCase()}`,
      metadata: { status, resultR },
    });
  }

  revalidatePath('/');
  revalidatePath(`/instruments/${view.instrument.ticker}`);
  revalidatePath(`/views/${viewId}`);
  revalidatePath('/my-views');
  return { ok: true, viewId };
}

// --------------------------------------------------------------- discussions

export async function createDiscussionAction(formData: FormData): Promise<ActionResult> {
  const instrumentId = String(formData.get('instrumentId') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  const dateRaw = String(formData.get('discussionDate') ?? '');
  const notes = formData.get('notes') ? String(formData.get('notes')) : null;
  const createdById = String(formData.get('createdById') ?? '');

  if (!instrumentId) return { ok: false, error: 'Instrument is required' };
  if (title.length < 3) return { ok: false, error: 'Give the discussion a title' };
  if (!createdById) return { ok: false, error: 'Select the analyst opening this discussion' };

  const date = dateRaw ? new Date(dateRaw) : new Date();
  if (Number.isNaN(date.getTime())) return { ok: false, error: 'Invalid date' };

  const [instrument, user] = await Promise.all([
    prisma.instrument.findUnique({ where: { id: instrumentId } }),
    prisma.user.findUnique({ where: { id: createdById } }),
  ]);
  if (!instrument) return { ok: false, error: 'Instrument not found' };
  if (!user) return { ok: false, error: 'Analyst not found' };

  const discussion = await prisma.discussion.create({
    data: { instrumentId, title, discussionDate: date, notes, createdById },
  });

  await logActivity({
    userId: createdById, action: 'DISCUSSION_CREATED', entityType: 'DISCUSSION', entityId: discussion.id,
    instrumentId, description: `${user.name} opened discussion “${title}” on ${instrument.ticker}`,
  });

  revalidatePath('/');
  revalidatePath('/discussions');
  revalidatePath(`/instruments/${instrument.ticker}`);
  return { ok: true, discussionId: discussion.id };
}

export async function addCommentAction(formData: FormData): Promise<ActionResult> {
  const text = String(formData.get('text') ?? '').trim();
  const userId = String(formData.get('userId') ?? '');
  const discussionId = formData.get('discussionId') ? String(formData.get('discussionId')) : null;
  const viewId = formData.get('viewId') ? String(formData.get('viewId')) : null;

  if (!text) return { ok: false, error: 'Comment cannot be empty' };
  if (text.length > 2000) return { ok: false, error: 'Comment is too long' };
  if (!userId) return { ok: false, error: 'Select a current analyst first' };
  if (!discussionId && !viewId) return { ok: false, error: 'Comment must belong to a discussion or view' };

  await prisma.comment.create({ data: { text, userId, discussionId, viewId } });

  if (discussionId) revalidatePath(`/discussions/${discussionId}`);
  if (viewId) revalidatePath(`/views/${viewId}`);
  return { ok: true };
}

export async function getPendingViewNudges(analystId: string): Promise<{
  instrumentId: string;
  ticker: string;
  name: string | null;
  analystNames: string[];
  latestViewId: string;
}[]> {
  if (!analystId) return [];

  // Instruments with at least one open view by someone other than analystId
  const openViewsByOthers = await prisma.view.findMany({
    where: {
      analystId: { not: analystId },
      currentStatus: { in: ['PENDING', 'ACTIVE'] },
    },
    select: {
      id: true,
      instrument: { select: { id: true, ticker: true, name: true } },
      analyst: { select: { name: true } },
      createdAt: true,
    },
  });

  // Instruments where current analyst already has an open view
  const myOpenInstrumentIds = new Set(
    (await prisma.view.findMany({
      where: { analystId, currentStatus: { in: ['PENDING', 'ACTIVE'] } },
      select: { instrumentId: true },
    })).map((v) => v.instrumentId),
  );

  // Group by instrument, filter out ones the current analyst already covered
  const byInstrument = new Map<string, typeof openViewsByOthers>();
  for (const v of openViewsByOthers) {
    if (myOpenInstrumentIds.has(v.instrument.id)) continue;
    if (!byInstrument.has(v.instrument.id)) byInstrument.set(v.instrument.id, []);
    byInstrument.get(v.instrument.id)!.push(v);
  }

  return [...byInstrument.entries()].map(([instrumentId, views]) => ({
    instrumentId,
    ticker: views[0].instrument.ticker,
    name: views[0].instrument.name,
    analystNames: [...new Set(views.map((v) => v.analyst.name))],
    latestViewId: views.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0].id,
  }));
}
