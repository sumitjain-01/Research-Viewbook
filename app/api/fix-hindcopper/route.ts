import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// One-time fix: update HINDCOPPER yahooTicker to .NS and mark STOP_HIT
export async function GET() {
  // Fix the yahooTicker in DB
  const instrument = await prisma.instrument.findUnique({ where: { ticker: 'HINDCOPPER' } });
  if (!instrument) return NextResponse.json({ error: 'HINDCOPPER instrument not found' }, { status: 404 });

  await prisma.instrument.update({
    where: { ticker: 'HINDCOPPER' },
    data: { yahooTicker: 'HINDCOPPER.NS' },
  });

  // Find ALL HINDCOPPER views regardless of status for diagnostics
  const allViews = await prisma.view.findMany({
    where: { instrumentId: instrument.id },
    include: { currentVersion: { select: { stopLoss: true } } },
  });

  // Find open views to update
  const views = await prisma.view.findMany({
    where: { instrumentId: instrument.id, currentStatus: { in: ['ACTIVE', 'PENDING'] } },
    include: { currentVersion: { select: { stopLoss: true } } },
  });

  const stopHitDate = new Date('2026-09-07'); // confirmed close 509.10 < SL 515
  let updated = 0;

  for (const v of views) {
    const sl = v.currentVersion?.stopLoss;
    if (sl == null) continue;

    await prisma.view.update({ where: { id: v.id }, data: { currentStatus: 'STOP_HIT', updatedAt: new Date() } });
    await prisma.viewOutcome.create({
      data: {
        viewId: v.id,
        status: 'STOP_HIT',
        resultR: -1,
        outcomeDate: stopHitDate,
        notes: `HINDCOPPER stop ${sl} hit — Sep 7 close 509.10 below SL (closing basis). Yahoo ticker corrected to HINDCOPPER.NS`,
        createdById: null,
      },
    });
    await prisma.activityLog.create({
      data: {
        userId: null,
        action: 'OUTCOME_DETECTED',
        entityType: 'VIEW',
        entityId: v.id,
        instrumentId: instrument.id,
        description: `HINDCOPPER stop hit Sep 7 (close 509.10 < SL ${sl})`,
        metadata: JSON.stringify({ status: 'STOP_HIT', resultR: -1, auto: true, note: 'BSE data gap fix' }),
      },
    });
    updated++;
  }

  return NextResponse.json({
    yahooTickerFixed: 'HINDCOPPER.NS',
    viewsMarkedStopHit: updated,
    allViewStatuses: allViews.map(v => ({ id: v.id, status: v.currentStatus, sl: v.currentVersion?.stopLoss })),
  });
}
