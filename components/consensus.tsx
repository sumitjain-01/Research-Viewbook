import * as React from 'react';
import { cn } from '@/lib/utils';
import type { ConsensusCount } from '@/lib/domain';

/** Horizontal bull/neutral/bear distribution bar. Always proportional, never fixed. */
export function ConsensusBar({ consensus, className, height = 'md' }: { consensus: ConsensusCount; className?: string; height?: 'sm' | 'md' }) {
  const { bullishPct, neutralPct, bearishPct, total } = consensus;
  if (total === 0) {
    return <div className={cn('w-full rounded-full bg-muted', height === 'sm' ? 'h-1' : 'h-1.5', className)} />;
  }
  return (
    <div className={cn('flex w-full overflow-hidden rounded-full bg-muted', height === 'sm' ? 'h-1' : 'h-1.5', className)}>
      {bullishPct > 0 ? <div className="bg-bull" style={{ width: `${bullishPct}%` }} /> : null}
      {neutralPct > 0 ? <div className="bg-flat" style={{ width: `${neutralPct}%` }} /> : null}
      {bearishPct > 0 ? <div className="bg-bear" style={{ width: `${bearishPct}%` }} /> : null}
    </div>
  );
}

/** Compact "3 / 1 / 1" tally used in tables and lists. */
export function ConsensusTally({ consensus, className }: { consensus: ConsensusCount; className?: string }) {
  return (
    <span className={cn('tnum inline-flex items-center gap-2 text-xs', className)}>
      <span className="text-bull">{consensus.bullish}</span>
      <span className="text-border">·</span>
      <span className="text-flat">{consensus.neutral}</span>
      <span className="text-border">·</span>
      <span className="text-bear">{consensus.bearish}</span>
    </span>
  );
}

/**
 * Full consensus panel for the instrument page. Every number is derived from
 * the analysts who actually hold a view — nothing about "five analysts" is
 * assumed anywhere.
 */
export function ConsensusCard({
  consensus,
  activeViews,
  lastDiscussion,
  className,
}: {
  consensus: ConsensusCount;
  activeViews: number;
  lastDiscussion?: { title: string; date: Date } | null;
  className?: string;
}) {
  const leaning = consensus.leaning;
  const leadingPct =
    leaning === 'BULLISH' ? consensus.bullishPct : leaning === 'BEARISH' ? consensus.bearishPct : leaning === 'NEUTRAL' ? consensus.neutralPct : 0;

  return (
    <div className={cn('panel', className)}>
      <div className="panel-header">
        <h2 className="panel-title">Team consensus</h2>
        <span className="text-2xs text-muted-foreground">
          {consensus.total} analyst{consensus.total === 1 ? '' : 's'} with a live view
        </span>
      </div>
      <div className="p-4">
        {consensus.total === 0 ? (
          <p className="py-3 text-center text-xs text-muted-foreground">
            No current views for this instrument. Be the first to file one.
          </p>
        ) : (
          <>
            <div className="flex items-baseline gap-3">
              <span
                className={cn(
                  'text-2xl font-semibold leading-none tnum',
                  leaning === 'BULLISH' && 'text-bull',
                  leaning === 'BEARISH' && 'text-bear',
                  leaning === 'NEUTRAL' && 'text-flat',
                )}
              >
                {leaning ? `${Math.round(leadingPct)}%` : 'Split'}
              </span>
              <span className="text-sm text-muted-foreground">
                {leaning ? `${leaning.charAt(0)}${leaning.slice(1).toLowerCase()}` : 'no clear lean'}
              </span>
            </div>

            <ConsensusBar consensus={consensus} className="mt-3" />

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <Tally label="Bullish" count={consensus.bullish} pct={consensus.bullishPct} tone="bull" />
              <Tally label="Neutral" count={consensus.neutral} pct={consensus.neutralPct} tone="flat" />
              <Tally label="Bearish" count={consensus.bearish} pct={consensus.bearishPct} tone="bear" />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
              <div>
                <div className="label-xs">Active views</div>
                <div className="tnum mt-0.5 font-medium">{activeViews}</div>
              </div>
              <div>
                <div className="label-xs">Agreement</div>
                <div className="tnum mt-0.5 font-medium">{Math.round(consensus.agreement * 100)}%</div>
              </div>
              {lastDiscussion ? (
                <div className="col-span-2">
                  <div className="label-xs">Last discussion</div>
                  <div className="mt-0.5 truncate font-medium">
                    {lastDiscussion.title}
                    <span className="ml-2 font-normal text-muted-foreground">
                      {lastDiscussion.date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Tally({ label, count, pct, tone }: { label: string; count: number; pct: number; tone: 'bull' | 'bear' | 'flat' }) {
  return (
    <div className="rounded border border-border py-2">
      <div
        className={cn(
          'tnum text-lg font-semibold leading-none',
          tone === 'bull' && 'text-bull',
          tone === 'bear' && 'text-bear',
          tone === 'flat' && 'text-flat',
        )}
      >
        {count}
      </div>
      <div className="label-xs mt-1">{label}</div>
      <div className="tnum mt-0.5 text-2xs text-muted-foreground">{Math.round(pct)}%</div>
    </div>
  );
}
