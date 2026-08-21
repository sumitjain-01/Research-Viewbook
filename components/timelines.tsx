import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, MessagesSquare, GitCommitVertical, Activity as ActivityIcon } from 'lucide-react';

import { Badge, Avatar, DirectionBadge } from '@/components/ui/badges';
import { ConsensusBar, ConsensusTally } from '@/components/consensus';
import { ChartViewer } from '@/components/chart-viewer';
import { LevelRow } from '@/components/view-cards';
import { EmptyState } from '@/components/ui/primitives';
import { cn, formatDate, formatDateTime, relativeTime } from '@/lib/utils';
import type { ChangeEntry } from '@/lib/queries';
import type { ConsensusCount } from '@/lib/domain';

/** A single historical discussion in the instrument timeline. */
export function DiscussionCard({
  discussion,
  showInstrument = false,
}: {
  discussion: {
    id: string;
    title: string;
    notes: string | null;
    discussionDate: Date;
    createdBy: { name: string; avatarColor: string | null };
    instrument?: { ticker: string; name: string };
    views: unknown[];
    consensus: ConsensusCount;
    _count?: { comments: number };
  };
  showInstrument?: boolean;
}) {
  return (
    <Link
      href={`/discussions/${discussion.id}`}
      className="block rounded-md border border-border bg-card p-3 transition-colors hover:border-ring/40 hover:bg-accent/30"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-2xs text-muted-foreground">
            <span className="tnum font-medium text-foreground">{formatDate(discussion.discussionDate)}</span>
            {showInstrument && discussion.instrument ? (
              <span className="font-mono">{discussion.instrument.ticker}</span>
            ) : null}
            <span>·</span>
            <span>{discussion.views.length} view{discussion.views.length === 1 ? '' : 's'}</span>
            {discussion._count?.comments ? (
              <span className="flex items-center gap-0.5">
                <MessagesSquare className="h-3 w-3" />
                {discussion._count.comments}
              </span>
            ) : null}
          </div>
          <p className="mt-1 truncate text-sm font-medium">{discussion.title}</p>
          {discussion.notes ? <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{discussion.notes}</p> : null}
        </div>
        <div className="w-28 shrink-0 text-right">
          <ConsensusTally consensus={discussion.consensus} className="justify-end" />
          <ConsensusBar consensus={discussion.consensus} height="sm" className="mt-1.5" />
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-2xs text-muted-foreground">
        <Avatar name={discussion.createdBy.name} color={discussion.createdBy.avatarColor} size="sm" />
        opened by {discussion.createdBy.name}
      </div>
    </Link>
  );
}

/** "What changed recently" — derived entirely from the version chain. */
export function ChangeLog({ changes }: { changes: ChangeEntry[] }) {
  if (!changes.length) {
    return <EmptyState title="No historical activity" description="Changes to views on this instrument will appear here automatically." />;
  }
  return (
    <ol className="divide-y divide-border">
      {changes.map((c) => (
        <li key={`${c.kind}-${c.id}`} className="flex gap-3 px-4 py-2.5">
          <span
            className={cn(
              'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
              c.kind === 'DIRECTION' && 'bg-flat',
              c.kind === 'NEW' && 'bg-bull',
              c.kind === 'OUTCOME' && 'bg-bear',
              (c.kind === 'LEVELS' || c.kind === 'CHART') && 'bg-muted-foreground',
            )}
          />
          <div className="min-w-0 flex-1">
            <Link href={`/views/${c.viewId}`} className="text-xs font-medium hover:underline">
              {c.headline}
            </Link>
            {c.details.length ? (
              <p className="tnum mt-0.5 text-2xs text-muted-foreground">{c.details.join(' · ')}</p>
            ) : null}
          </div>
          <time className="shrink-0 text-2xs text-muted-foreground" title={formatDateTime(c.at)}>
            {relativeTime(c.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}

/** Full version chain for a view — every version stays readable forever. */
export function VersionHistory({
  versions,
  currency,
  currentVersionId,
}: {
  versions: Array<{
    id: string;
    versionNumber: number;
    direction: string;
    conviction: number | null;
    entry: number | null;
    stopLoss: number | null;
    target: number | null;
    thesis: string;
    notes: string | null;
    createdAt: Date;
    timeframe: { name: string };
    createdBy: { name: string; avatarColor: string | null };
    charts: Array<{ id: string; fileName: string; filePath: string; isPrimary: boolean }>;
    setupTags: Array<{ setupTag: { id: string; name: string } }>;
  }>;
  currency: string;
  currentVersionId?: string | null;
}) {
  if (!versions.length) return <EmptyState title="No versions recorded" />;

  return (
    <ol className="relative space-y-4 py-4 pl-4 pr-4">
      <span className="absolute bottom-4 left-[26px] top-6 w-px bg-border" aria-hidden />
      {versions.map((v, i) => {
        const previous = versions[i + 1]; // list is newest-first
        const flipped = previous && previous.direction !== v.direction;
        return (
          <li key={v.id} className="relative pl-8">
            <span className="absolute left-0 top-1 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card">
              <GitCommitVertical className="h-3 w-3 text-muted-foreground" />
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={v.id === currentVersionId ? 'info' : 'muted'}>
                v{v.versionNumber}
                {v.id === currentVersionId ? ' · current' : ''}
              </Badge>
              <DirectionBadge direction={v.direction} />
              <span className="text-2xs text-muted-foreground">{v.timeframe.name}</span>
              {v.conviction ? <span className="tnum text-2xs text-muted-foreground">conviction {v.conviction}/5</span> : null}
              <span className="ml-auto text-2xs text-muted-foreground">{formatDate(v.createdAt)}</span>
            </div>

            {flipped && previous ? (
              <div className="mt-1.5 flex items-center gap-1.5 text-2xs text-flat">
                <DirectionBadge direction={previous.direction} />
                <ArrowRight className="h-3 w-3" />
                <DirectionBadge direction={v.direction} />
                <span className="text-muted-foreground">direction changed</span>
              </div>
            ) : null}

            <div className="mt-2 grid gap-3 md:grid-cols-[1fr_220px]">
              <div className="min-w-0">
                <LevelRow version={v} currency={currency} />
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed">{v.thesis}</p>
                {v.notes ? <p className="mt-1.5 text-2xs italic text-muted-foreground">{v.notes}</p> : null}
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {v.setupTags.map((t) => (
                    <Badge key={t.setupTag.id} variant="outline">
                      {t.setupTag.name}
                    </Badge>
                  ))}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-2xs text-muted-foreground">
                  <Avatar name={v.createdBy.name} color={v.createdBy.avatarColor} size="sm" />
                  filed by {v.createdBy.name} · {formatDateTime(v.createdAt)}
                </div>
              </div>
              <ChartViewer charts={v.charts} height="h-24" title={`v${v.versionNumber} chart`} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Global activity feed. */
export function ActivityFeed({
  items,
  className,
}: {
  items: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    description: string;
    createdAt: Date;
    user: { name: string; avatarColor: string | null } | null;
  }>;
  className?: string;
}) {
  if (!items.length) {
    return <EmptyState title="No activity yet" description="View and discussion activity will appear here." icon={<ActivityIcon className="h-5 w-5" />} />;
  }
  const href = (item: { entityType: string; entityId: string }) =>
    item.entityType === 'VIEW' ? `/views/${item.entityId}` : item.entityType === 'DISCUSSION' ? `/discussions/${item.entityId}` : '#';

  return (
    <ol className={cn('divide-y divide-border', className)}>
      {items.map((item) => (
        <li key={item.id}>
          <Link href={href(item)} className="flex items-start gap-2.5 px-4 py-2 transition-colors hover:bg-accent/40">
            <span className="tnum w-11 shrink-0 pt-0.5 text-2xs text-muted-foreground">
              {new Date(item.createdAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
            </span>
            {item.user ? <Avatar name={item.user.name} color={item.user.avatarColor} size="sm" /> : null}
            <span className="min-w-0 flex-1 text-xs">{item.description}</span>
            <time className="shrink-0 text-2xs text-muted-foreground">{relativeTime(item.createdAt)}</time>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** Consensus evolution across a series of discussions. */
export function ConsensusHistory({
  history,
}: {
  history: Array<{ id: string; title: string; discussionDate: Date; consensus: ConsensusCount }>;
}) {
  if (!history.length) {
    return <EmptyState title="No discussions yet" description="Team consensus over time will be plotted here once the desk has met." />;
  }
  return (
    <div className="space-y-2 p-4">
      {history.map((h) => (
        <Link key={h.id} href={`/discussions/${h.id}`} className="flex items-center gap-3 rounded px-1 py-1 hover:bg-accent/40">
          <span className="tnum w-20 shrink-0 text-2xs text-muted-foreground">{formatDate(h.discussionDate)}</span>
          <ConsensusBar consensus={h.consensus} className="flex-1" />
          <ConsensusTally consensus={h.consensus} className="w-20 shrink-0 justify-end" />
        </Link>
      ))}
      <p className="pt-1 text-2xs text-muted-foreground">
        Each row is the desk&apos;s position as it stood on that date — later changes never rewrite it.
      </p>
    </div>
  );
}
