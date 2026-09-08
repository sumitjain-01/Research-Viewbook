'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { marketData } from '@/lib/market-data';
import {
  computeRiskReward,
  detectLifecycle,
  impliedResultR,
  isTerminalStatus,
  OPEN_STATUS_CODES,
  type DetectorCandle,
} from '@/lib/domain';

/**
 * Automatic outcome detection.
 *
 * Every open view with a complete tradeable setup (entry, stop, target) is
 * replayed against its instrument's real price history from the day it was
 * filed. The lifecycle it lands in — PENDING → ACTIVE (triggered) → TARGET_HIT /
 * STOP_HIT — is written to the append-only ViewOutcome log, exactly the table
 * the manual UI writes to. The detector only ever moves a view *forward* through
 * its lifecycle, so re-running it is safe and idempotent.
 */

const RANK: Record<string, number> = { PENDING: 0, ACTIVE: 1, TARGET_HIT: 2, STOP_HIT: 2 };

interface Transition {
  status: string;
  date: Date;
  resultR: number | null;
  note: string;
}

async function appendTransitions(viewId: string, instrumentId: string, transitions: Transition[]) {
  for (const t of transitions) {
    await prisma.viewOutcome.create({
      data: {
        viewId,
        status: t.status,
        resultR: t.resultR,
        outcomeDate: t.date,
        notes: t.note,
        createdById: null, // system-generated
      },
    });
    await prisma.view.update({
      where: { id: viewId },
      data: { currentStatus: t.status, updatedAt: new Date() },
    });
    await prisma.activityLog.create({
      data: {
        userId: null,
        action: t.status === 'ACTIVE' ? 'ENTRY_TRIGGERED' : 'OUTCOME_DETECTED',
        entityType: 'VIEW',
        entityId: viewId,
        instrumentId,
        description: t.note,
        metadata: JSON.stringify({ status: t.status, resultR: t.resultR, auto: true }),
      },
    });
  }
}

type ManagedView = {
  id: string;
  instrumentId: string;
  currentStatus: string;
  createdAt: Date;
  instrument: { ticker: string; yahooTicker: string | null };
  currentVersion: {
    direction: string;
    entry: number | null;
    stopLoss: number | null;
    stopLossType: string | null;
    target: number | null;
  } | null;
};

/**
 * Evaluate one already-loaded view. Returns the list of transitions appended
 * (empty when nothing changed). Shared by the batch and single-view entry points
 * so the logic lives in one place.
 */
async function evaluate(view: ManagedView): Promise<Transition[]> {
  const ver = view.currentVersion;
  if (!ver || ver.entry == null || ver.stopLoss == null || ver.target == null) return [];
  if (isTerminalStatus(view.currentStatus)) return [];

  // Prefer the stored Yahoo ticker; fall back to the internal ticker (yahoo-provider has its own fallback map).
  const resolvedTicker = view.instrument.yahooTicker ?? view.instrument.ticker;
  const candles = await marketData().getHistorySince(resolvedTicker, view.createdAt);
  if (!candles.length) return [];

  const detectorCandles: DetectorCandle[] = candles.map((c) => ({ date: c.date, high: c.high, low: c.low, close: c.close }));
  const result = detectLifecycle({
    direction: ver.direction,
    entry: ver.entry,
    stopLoss: ver.stopLoss,
    stopLossType: ver.stopLossType,
    target: ver.target,
    candles: detectorCandles,
  });
  if (!result) return [];

  const currentRank = RANK[view.currentStatus] ?? 0;
  const detectedRank = RANK[result.status] ?? 0;
  if (detectedRank <= currentRank) return []; // never move backward

  const rr = computeRiskReward(ver);
  const ticker = view.instrument.ticker;
  const transitions: Transition[] = [];

  // Fill in each lifecycle stage the view has passed through but not yet logged.
  if (currentRank < 1 && detectedRank >= 1 && result.triggeredOn) {
    transitions.push({
      status: 'ACTIVE',
      date: new Date(result.triggeredOn),
      resultR: null,
      note: `${ticker} entry ${ver.entry} triggered on ${result.triggeredOn} — position now live`,
    });
  }
  if (detectedRank >= 2 && result.resolvedOn) {
    const resultR = impliedResultR(result.status, rr);
    transitions.push({
      status: result.status,
      date: new Date(result.resolvedOn),
      resultR,
      note:
        result.status === 'TARGET_HIT'
          ? `${ticker} target ${ver.target} hit on ${result.resolvedOn}`
          : `${ticker} stop ${ver.stopLoss} hit on ${result.resolvedOn}`,
    });
  }

  await appendTransitions(view.id, view.instrumentId, transitions);
  return transitions;
}

const MANAGED_INCLUDE = {
  instrument: { select: { ticker: true, yahooTicker: true } },
  currentVersion: { select: { direction: true, entry: true, stopLoss: true, stopLossType: true, target: true } },
} as const;

/**
 * Run detection across every open, tradeable view. Returns a summary so the CLI
 * script and the UI button can report what happened.
 */
export async function detectOutcomesForAllViews(): Promise<{
  scanned: number;
  changed: number;
  triggered: number;
  targetHit: number;
  stopHit: number;
}> {
  const views = await prisma.view.findMany({
    where: {
      currentStatus: { in: OPEN_STATUS_CODES },
      currentVersion: { entry: { not: null }, stopLoss: { not: null }, target: { not: null } },
    },
    include: MANAGED_INCLUDE,
  });

  let changed = 0;
  let triggered = 0;
  let targetHit = 0;
  let stopHit = 0;

  for (const view of views) {
    const transitions = await evaluate(view as ManagedView);
    if (transitions.length) changed++;
    for (const t of transitions) {
      if (t.status === 'ACTIVE') triggered++;
      if (t.status === 'TARGET_HIT') targetHit++;
      if (t.status === 'STOP_HIT') stopHit++;
    }
  }

  // No-op outside a request (e.g. the CLI job) — guard so the script never dies.
  try {
    revalidatePath('/');
    revalidatePath('/analytics');
  } catch {
    /* not in a Next request context */
  }
  return { scanned: views.length, changed, triggered, targetHit, stopHit };
}

/** Detect the lifecycle for a single view — used inline right after it is filed. */
export async function detectOutcomeForView(viewId: string): Promise<void> {
  const view = await prisma.view.findUnique({ where: { id: viewId }, include: MANAGED_INCLUDE });
  if (!view) return;
  try {
    await evaluate(view as ManagedView);
  } catch {
    // Detection is best-effort; a data miss must never block filing a view.
  }
}
