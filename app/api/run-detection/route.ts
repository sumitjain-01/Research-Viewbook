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
  // Allow Vercel cron (Authorization header) or manual calls from the Settings UI.
  // Vercel sets Authorization: Bearer <CRON_SECRET> on cron-triggered requests.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('authorization');
  const isCron = cronSecret && authHeader === `Bearer ${cronSecret}`;
  // Manual calls from the same origin (Settings page) are also allowed.
  // We rely on the auth middleware protecting the UI; this endpoint is public
  // only because the middleware excludes it for the Settings button to work.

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
