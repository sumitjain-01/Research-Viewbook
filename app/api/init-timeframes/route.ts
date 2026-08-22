import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

const TIMEFRAMES = [
  { name: '15 Min', code: '15MIN', typicalDays: 1, sortOrder: 0 },
  { name: '1 Hour', code: '1HR', typicalDays: 1, sortOrder: 1 },
  { name: '4 Hour', code: '4HR', typicalDays: 1, sortOrder: 2 },
  { name: '1 Day', code: '1D', typicalDays: 1, sortOrder: 3 },
  { name: '1 Week', code: '1W', typicalDays: 7, sortOrder: 4 },
  { name: '1 Month', code: '1M', typicalDays: 30, sortOrder: 5 },
  { name: '3 Month', code: '3M', typicalDays: 90, sortOrder: 6 },
  { name: '6 Month', code: '6M', typicalDays: 180, sortOrder: 7 },
  { name: '12 Month', code: '12M', typicalDays: 365, sortOrder: 8 },
];

export async function GET() {
  const created: string[] = [];
  const skipped: string[] = [];

  for (const tf of TIMEFRAMES) {
    const existing = await prisma.timeframe.findUnique({ where: { code: tf.code } });
    if (existing) {
      skipped.push(tf.code);
    } else {
      await prisma.timeframe.create({ data: tf });
      created.push(tf.code);
    }
  }

  // Deactivate old generic timeframes that are no longer needed
  const oldCodes = ['INTRADAY', 'SHORT_TERM', 'SWING', 'POSITIONAL', 'LONG_TERM'];
  const deactivated = await prisma.timeframe.updateMany({
    where: { code: { in: oldCodes }, status: 'ACTIVE' },
    data: { status: 'INACTIVE' },
  });

  return NextResponse.json({ created, skipped, deactivatedOld: deactivated.count });
}
