import * as React from 'react';
import Link from 'next/link';
import { Clock, GitBranch, MessagesSquare } from 'lucide-react';

import { Badge, Avatar, ConvictionMeter, DirectionBadge, StatusBadge } from '@/components/ui/badges';
import { ChartViewer } from '@/components/chart-viewer';
import { UpdateViewButton, type ViewEditorReference } from '@/components/view-editor';
import { Button } from '@/components/ui/button';
import { computeRiskReward, formatNumber, formatPrice } from '@/lib/domain';
import { cn, formatDate, relativeTime } from '@/lib/utils';

/** Shape the cards need — kept structural so any query can feed them. */
export interface ViewCardData {
  id: string;
  analystId: string;
  currentStatus: string;
  createdAt: Date;
  updatedAt: Date;
  analyst: { id: string; name: string; avatarColor: string | null; status: string; title: string | null };
  instrument: { id: string; ticker: string; name: string; currency: string };
  discussion?: { id: string; title: string; discussionDate: Date } | null;
  currentVersion:
    | {
        id: string;
        versionNumber: number;
        direction: string;
        conviction: number | null;
        entry: number | null;
        stopLoss: number | null;
        stopLossType: string | null;
        stopLossTimeframeId: string | null;
        target: number | null;
        thesis: string;
        createdAt: Date;
        timeframe: { name: string };
        timeframeId: string;
        notes: string | null;
        charts: Array<{ id: string; fileName: string; filePath: string; isPrimary: boolean }>;
        setupTags: Array<{ setupTag: { id: string; name: string } }>;
      }
    | null;
}

export function LevelRow({
  version,
  currency,
  className,
}: {
  version: { direction: string; entry: number | null; stopLoss: number | null; target: number | null };
  currency: string;
  className?: string;
}) {
  const rr = computeRiskReward(version);
  const tradeable = version.entry != null || version.stopLoss != null || version.target != null;

  if (!tradeable) {
    return (
      <div className={cn('rounded border border-dashed border-border px-2.5 py-1.5 text-2xs text-muted-foreground', className)}>
        Research-only view — no trade levels attached
      </div>
    );
  }

  return (
    <div className={cn('grid grid-cols-4 gap-2 rounded border border-border bg-muted/30 px-2.5 py-1.5', className)}>
      <Level label="Entry" value={formatPrice(version.entry, currency)} />
      <Level label="Stop" value={formatPrice(version.stopLoss, currency)} tone="bear" />
      <Level label="Target" value={formatPrice(version.target, currency)} tone="bull" />
      <Level label="R:R" value={rr ? formatNumber(rr.ratio) : '—'} />
    </div>
  );
}

function Level({ label, value, tone }: { label: string; value: string; tone?: 'bull' | 'bear' }) {
  return (
    <div className="min-w-0">
      <div className="label-xs">{label}</div>
      <div className={cn('tnum truncate text-xs font-medium', tone === 'bull' && 'text-bull', tone === 'bear' && 'text-bear')}>{value}</div>
    </div>
  );
}

/**
 * One analyst's current view. Rendered in a responsive grid, so five analysts
 * and fifty analysts both look right.
 */
export function AnalystViewCard({
  view,
  reference,
  showInstrument = false,
  historical,
}: {
  view: ViewCardData;
  reference: ViewEditorReference;
  showInstrument?: boolean;
  /**
   * Set when the card is showing a point-in-time snapshot rather than the
   * analyst's live view. The card then reads as a historical record: it never
   * offers to edit from a stale version, and it says so when the analyst has
   * moved on since.
   */
  historical?: { asOf: Date; supersededBy?: number | null };
}) {
  const v = view.currentVersion;
  if (!v) return null;

  return (
    <article className="flex flex-col rounded-md border border-border bg-card">
      <header className="flex items-start justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar name={view.analyst.name} color={view.analyst.avatarColor} size="md" />
          <div className="min-w-0">
            <Link href={`/analysts/${view.analyst.id}`} className="block truncate text-sm font-medium hover:underline">
              {view.analyst.name}
              {view.analyst.status !== 'ACTIVE' ? <span className="ml-1.5 text-2xs text-muted-foreground">(inactive)</span> : null}
            </Link>
            <div className="flex items-center gap-1.5 text-2xs text-muted-foreground">
              {showInstrument ? (
                <Link href={`/instruments/${view.instrument.ticker}`} className="font-mono hover:underline">
                  {view.instrument.ticker}
                </Link>
              ) : null}
              <span>{v.timeframe.name}</span>
              <span>·</span>
              <span>v{v.versionNumber}</span>
              {historical ? <span>· as filed</span> : null}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <DirectionBadge direction={v.direction} />
          {view.currentStatus !== 'ACTIVE' ? <StatusBadge status={view.currentStatus} /> : null}
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-2.5 p-3">
        <LevelRow version={v} currency={view.instrument.currency} />

        <div className="flex items-center justify-between">
          <ConvictionMeter value={v.conviction} />
          {v.setupTags.length ? (
            <div className="flex flex-wrap justify-end gap-1">
              {v.setupTags.slice(0, 3).map((t) => (
                <Badge key={t.setupTag.id} variant="outline">
                  {t.setupTag.name}
                </Badge>
              ))}
              {v.setupTags.length > 3 ? <Badge variant="outline">+{v.setupTags.length - 3}</Badge> : null}
            </div>
          ) : null}
        </div>

        <p className="line-clamp-4 text-xs leading-relaxed text-foreground/90">{v.thesis}</p>

        <ChartViewer charts={v.charts} height="h-28" title={`${view.instrument.ticker} — ${view.analyst.name} v${v.versionNumber}`} />

        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-2xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" /> Filed {formatDate(view.createdAt)}
          </span>
          <span>Updated {relativeTime(v.createdAt)}</span>
          {view.discussion ? (
            <Link href={`/discussions/${view.discussion.id}`} className="flex items-center gap-1 hover:underline">
              <MessagesSquare className="h-3 w-3" /> {view.discussion.title}
            </Link>
          ) : null}
        </div>
      </div>

      <footer className="flex items-center gap-1.5 border-t border-border px-3 py-2">
        <Button asChild variant="outline" size="xs">
          <Link href={`/views/${view.id}`}>View Details</Link>
        </Button>
        <Button asChild variant="ghost" size="xs">
          <Link href={`/views/${view.id}#history`}>
            <GitBranch className="h-3 w-3" /> History
          </Link>
        </Button>
        <div className="ml-auto">
          {historical ? (
            <span className="text-2xs text-muted-foreground">
              {historical.supersededBy
                ? `Superseded — now at v${historical.supersededBy}`
                : 'Still the analyst’s current view'}
            </span>
          ) : (
          <UpdateViewButton
            reference={reference}
            existing={{
              id: view.id,
              instrumentId: view.instrument.id,
              ticker: view.instrument.ticker,
              analystId: view.analystId,
              analystName: view.analyst.name,
              version: {
                versionNumber: v.versionNumber,
                direction: v.direction,
                timeframeId: v.timeframeId,
                conviction: v.conviction,
                entry: v.entry,
                stopLoss: v.stopLoss,
                stopLossType: v.stopLossType ?? 'TOUCH',
                stopLossTimeframeId: v.stopLossTimeframeId ?? null,
                target: v.target,
                thesis: v.thesis,
                notes: v.notes,
                setupTagIds: v.setupTags.map((t) => t.setupTag.id),
              },
            }}
            label="Update"
          />
          )}
        </div>
      </footer>
    </article>
  );
}

/** Dense row used on My Views and filtered lists. */
export function ViewRow({ view }: { view: ViewCardData }) {
  const v = view.currentVersion;
  if (!v) return null;
  const rr = computeRiskReward(v);
  return (
    <tr>
      <td>
        <Link href={`/instruments/${view.instrument.ticker}`} className="font-mono text-xs font-semibold hover:underline">
          {view.instrument.ticker}
        </Link>
      </td>
      <td>
        <DirectionBadge direction={v.direction} />
      </td>
      <td className="text-xs text-muted-foreground">{v.timeframe.name}</td>
      <td>
        <StatusBadge status={view.currentStatus} />
      </td>
      <td className="tnum text-xs">{formatPrice(v.entry, view.instrument.currency)}</td>
      <td className="tnum text-xs text-bear">{formatPrice(v.stopLoss, view.instrument.currency)}</td>
      <td className="tnum text-xs text-bull">{formatPrice(v.target, view.instrument.currency)}</td>
      <td className="tnum text-xs">{rr ? formatNumber(rr.ratio) : '—'}</td>
      <td className="max-w-[320px]">
        <p className="line-clamp-2 text-xs text-muted-foreground">{v.thesis}</p>
      </td>
      <td className="whitespace-nowrap text-2xs text-muted-foreground">{formatDate(v.createdAt)}</td>
      <td>
        <Button asChild variant="ghost" size="xs">
          <Link href={`/views/${view.id}`}>Open</Link>
        </Button>
      </td>
    </tr>
  );
}
