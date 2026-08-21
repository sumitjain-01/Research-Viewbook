'use server';

import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';

async function getSessionAnalystId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return (session?.user as any)?.id ?? null;
}

export interface StrategyResult {
  ok: boolean;
  error?: string;
  strategyId?: string;
}

export async function createStrategyAction(formData: FormData): Promise<StrategyResult> {
  const session = await getServerSession(authOptions);
  const analystId = (session?.user as any)?.id as string | null;
  if (!analystId) return { ok: false, error: 'You must be signed in to create a strategy' };

  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const notes = String(formData.get('notes') ?? '').trim();
  const isTeam = formData.get('isTeamStrategy') === '1';

  // Only admins can create team strategies
  if (isTeam && (session?.user as any)?.role !== 'ADMIN') {
    return { ok: false, error: 'Only admins can create team strategies' };
  }

  if (!name) return { ok: false, error: 'Strategy name is required' };
  if (name.length > 80) return { ok: false, error: 'Name too long (max 80 chars)' };

  const existing = await prisma.strategy.findFirst({
    where: { analystId, name, status: 'ACTIVE', isTeamStrategy: isTeam },
  });
  if (existing) return { ok: false, error: `A ${isTeam ? 'team' : ''} strategy with that name already exists` };

  const strategy = await prisma.strategy.create({
    data: { analystId, name, description: description || null, notes: notes || null, isTeamStrategy: isTeam },
  });

  revalidatePath('/my-views');
  revalidatePath('/analytics');
  revalidatePath('/admin');
  return { ok: true, strategyId: strategy.id };
}

export async function updateStrategyAction(formData: FormData): Promise<StrategyResult> {
  const analystId = await getSessionAnalystId();
  if (!analystId) return { ok: false, error: 'You must be signed in' };
  const id = String(formData.get('id') ?? '').trim();
  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const notes = String(formData.get('notes') ?? '').trim();

  if (!id) return { ok: false, error: 'Strategy ID required' };
  if (!name) return { ok: false, error: 'Strategy name is required' };

  // Only the owner can update their strategy
  const strategy = await prisma.strategy.findUnique({ where: { id }, select: { analystId: true } });
  if (!strategy || strategy.analystId !== analystId) return { ok: false, error: 'You can only edit your own strategies' };

  await prisma.strategy.update({
    where: { id },
    data: { name, description: description || null, notes: notes || null },
  });

  revalidatePath('/my-views');
  revalidatePath('/analytics');
  return { ok: true };
}

export async function archiveStrategyAction(id: string): Promise<StrategyResult> {
  const analystId = await getSessionAnalystId();
  if (!analystId) return { ok: false, error: 'You must be signed in' };
  const strategy = await prisma.strategy.findUnique({ where: { id }, select: { analystId: true } });
  if (!strategy || strategy.analystId !== analystId) return { ok: false, error: 'You can only archive your own strategies' };
  await prisma.strategy.update({ where: { id }, data: { status: 'ARCHIVED' } });
  revalidatePath('/my-views');
  revalidatePath('/analytics');
  return { ok: true };
}

export async function getStrategiesForAnalyst(analystId: string) {
  if (!analystId) return [];
  // Returns personal strategies + all team strategies
  return prisma.strategy.findMany({
    where: {
      status: 'ACTIVE',
      OR: [{ analystId }, { isTeamStrategy: true }],
    },
    orderBy: [{ isTeamStrategy: 'desc' }, { createdAt: 'asc' }],
    include: { _count: { select: { views: true } } },
  });
}

export async function getTeamStrategies() {
  return prisma.strategy.findMany({
    where: { isTeamStrategy: true, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
    include: {
      analyst: { select: { name: true } },
      _count: { select: { views: true } },
    },
  });
}

export async function getStrategyStats(analystId: string) {
  if (!analystId) return [];

  // Personal strategies (only this analyst's views) + team strategies (all analysts' views)
  const strategies = await prisma.strategy.findMany({
    where: {
      status: 'ACTIVE',
      OR: [{ analystId }, { isTeamStrategy: true }],
    },
    orderBy: [{ isTeamStrategy: 'desc' }, { createdAt: 'asc' }],
    include: {
      views: {
        include: {
          outcomes: { orderBy: { outcomeDate: 'desc' }, take: 1 },
        },
      },
    },
  });

  return strategies.map((s) => {
    const views = s.views;
    const total = views.length;
    const terminal = views.filter((v) =>
      ['TARGET_HIT', 'STOP_HIT', 'INVALIDATED', 'EXPIRED', 'CLOSED_MANUALLY'].includes(v.currentStatus),
    );
    const targetHit = terminal.filter((v) => v.currentStatus === 'TARGET_HIT').length;
    const stopHit = terminal.filter((v) => v.currentStatus === 'STOP_HIT').length;
    const winRate = terminal.length > 0 ? targetHit / terminal.length : null;
    const rsWithValues = views
      .map((v) => v.outcomes[0]?.resultR)
      .filter((r): r is number => r != null);
    const avgR = rsWithValues.length > 0 ? rsWithValues.reduce((a, b) => a + b, 0) / rsWithValues.length : null;

    const maeValues = views.map((v) => v.outcomes[0]?.mae).filter((m): m is number => m != null);
    const mfeValues = views.map((v) => v.outcomes[0]?.mfe).filter((m): m is number => m != null);
    const avgMae = maeValues.length > 0 ? maeValues.reduce((a, b) => a + b, 0) / maeValues.length : null;
    const avgMfe = mfeValues.length > 0 ? mfeValues.reduce((a, b) => a + b, 0) / mfeValues.length : null;

    return {
      id: s.id,
      analystId: s.analystId,
      name: s.name,
      description: s.description,
      isTeamStrategy: s.isTeamStrategy,
      total,
      active: views.filter((v) => ['PENDING', 'ACTIVE'].includes(v.currentStatus)).length,
      targetHit,
      stopHit,
      winRate,
      avgR,
      avgMae,
      avgMfe,
      decided: terminal.length,
    };
  });
}
