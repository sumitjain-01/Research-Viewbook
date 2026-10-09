import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// One-time fix: update NCC yahooTicker to NCC.NS and mark both views STOP_HIT
export async function GET() {
  const instrument = await prisma.instrument.findUnique({ where: { ticker: 'NCC' } });
  if (!instrument) return NextResponse.json({ error: 'NCC instrument not found' }, { status: 404 });

  await prisma.instrument.update({
    where: { ticker: 'NCC' },
    data: { yahooTicker: 'NCC.NS' },
  });

  const views = await prisma.view.findMany({
    where: { instrumentId: instrument.id, currentStatus: { in: ['ACTIVE', 'PENDING'] } },
    include: { currentVersion: { select: { stopLoss: true, stopLossType: true } } },
  });

  // Entry triggered Aug 25 (high 149 >= entries 148/148.05)
  // SL hit Oct 7: touch SL 129 (low 125.86 < 129); closing SL 127 (close 126.88 < 127)
  const stopHitDate = new Date('2026-10-07');
  let updated = 0;

  for (const v of views) {
    await prisma.view.update({ where: { id: v.id }, data: { currentStatus: 'STOP_HIT', updatedAt: new Date() } });
    await prisma.viewOutcome.create({
      data: {
        viewId: v.id,
        status: 'STOP_HIT',
        resultR: -1,
        outcomeDate: stopHitDate,
        notes: `NCC stop hit Oct 7 — low 125.86 < SL ${v.currentVersion?.stopLoss} (BSE data gap fixed, now using NCC.NS)`,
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
        description: `NCC stop hit Oct 7 (low 125.86 < SL ${v.currentVersion?.stopLoss})`,
        metadata: JSON.stringify({ status: 'STOP_HIT', resultR: -1, auto: true, note: 'BSE data gap fix' }),
      },
    });
    updated++;
  }

  return NextResponse.json({ yahooTickerFixed: 'NCC.NS', viewsMarkedStopHit: updated });
}
