import { NextResponse } from 'next/server';
import { detectOutcomesForAllViews } from '@/lib/actions/detect-outcomes';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Run full lifecycle detection across all open views.
 * Activates entries that have been triggered, marks stop hits and target hits.
 * Safe to call repeatedly — the detector only moves views forward.
 *
 * Pass ?activatePending=1 to also bulk-activate any PENDING views that have no
 * price history (emergency override).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const activatePending = url.searchParams.get('activatePending') === '1';

  // Run the real lifecycle detection (entry trigger + stop/target resolution).
  const result = await detectOutcomesForAllViews();

  let forcedPending = 0;
  if (activatePending) {
    const updated = await prisma.view.updateMany({
      where: { currentStatus: 'PENDING' },
      data: { currentStatus: 'ACTIVE' },
    });
    forcedPending = updated.count;
  }

  return NextResponse.json({ ...result, forcedPending });
}
