/**
 * Daily outcome detection job.
 *
 * Replays every open, tradeable view against real price history and advances it
 * through PENDING → ACTIVE (triggered) → TARGET_HIT / STOP_HIT. Safe to run as
 * often as you like — it only ever moves a view forward, so re-running is a
 * no-op once everything is up to date.
 *
 * Run manually:   npm run detect:outcomes
 * Schedule daily: see README (cron example).
 */
import { detectOutcomesForAllViews } from '../lib/actions/detect-outcomes';

async function main() {
  const started = Date.now();
  const summary = await detectOutcomesForAllViews();
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  console.log(
    `[detect-outcomes] scanned ${summary.scanned} open views in ${secs}s — ` +
      `${summary.changed} changed (${summary.triggered} triggered, ${summary.targetHit} target-hit, ${summary.stopHit} stop-hit)`,
  );
}

main()
  .catch((e) => {
    console.error('[detect-outcomes] failed:', e);
    process.exit(1);
  })
  .finally(() => process.exit(0));
