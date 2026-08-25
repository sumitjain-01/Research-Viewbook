import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Force all PENDING views to ACTIVE without needing candle history
export async function GET() {
  const updated = await prisma.view.updateMany({
    where: { currentStatus: 'PENDING' },
    data: { currentStatus: 'ACTIVE' },
  });

  // Log an outcome entry for each updated view
  const views = await prisma.view.findMany({
    where: { currentStatus: 'ACTIVE' },
    select: { id: true, instrumentId: true },
    take: 200,
  });

  for (const v of views) {
    const existing = await prisma.viewOutcome.findFirst({ where: { viewId: v.id, status: 'ACTIVE' } });
    if (!existing) {
      await prisma.viewOutcome.create({
        data: { viewId: v.id, status: 'ACTIVE', outcomeDate: new Date(), notes: 'Manually activated', createdById: null },
      });
    }
  }

  return NextResponse.json({ activated: updated.count });
}
