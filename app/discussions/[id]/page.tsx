import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { History } from 'lucide-react';

import { PageHeader } from '@/components/app-shell';
import { Panel, PanelHeader, EmptyState } from '@/components/ui/primitives';
import { Badge, Avatar } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import { ConsensusCard } from '@/components/consensus';
import { AnalystViewCard } from '@/components/view-cards';
import { CommentThread } from '@/components/comments';
import { QuickAddViewButton } from '@/components/view-editor';
import { getDiscussion, getConsensusAt, getReferenceData, getInstrumentOptions } from '@/lib/queries';
import { formatDate, formatDateTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const d = await getDiscussion(params.id);
  return { title: d ? `${d.title} — Research Viewbook` : 'Discussion not found' };
}

export default async function DiscussionPage({ params }: { params: { id: string } }) {
  const discussion = await getDiscussion(params.id);
  if (!discussion) notFound();

  const [reference, instruments] = await Promise.all([getReferenceData(), getInstrumentOptions()]);

  // The snapshot: consensus as it stood at the end of the discussion day.
  const cutoff = new Date(discussion.discussionDate);
  cutoff.setHours(23, 59, 59, 999);
  const snapshotConsensus = await getConsensusAt(discussion.instrumentId, cutoff);

  const editorReference = {
    instruments: instruments.map((i) => ({ id: i.id, ticker: i.ticker, name: i.name, currency: i.currency, assetType: i.assetType.name })),
    timeframes: reference.timeframes.filter((t) => t.status === 'ACTIVE').map((t) => ({ id: t.id, name: t.name })),
    setupTags: reference.setupTags.filter((t) => t.status === 'ACTIVE').map((t) => ({ id: t.id, name: t.name, category: t.category })),
    strategies: reference.strategies,
  };

  const participants = [...new Map(discussion.views.map((v) => [v.analystId, v.analyst])).values()];
  const isHistorical = cutoff.getTime() < Date.now() - 24 * 60 * 60 * 1000;

  /*
   * The snapshot rule: show each view as it stood at the end of the discussion
   * day, not as it stands today. A version filed weeks later must never be
   * painted onto an old meeting — that is the whole point of the record.
   */
  const snapshotViews = discussion.views.map((v) => {
    const asOf = [...v.versions]
      .filter((ver) => ver.createdAt <= cutoff)
      .sort((a, b) => b.versionNumber - a.versionNumber)[0];
    const latest = v.versions[v.versions.length - 1];
    const version = asOf ?? v.currentVersion;
    return {
      view: { ...v, currentVersion: version ?? null },
      supersededBy: latest && version && latest.versionNumber > version.versionNumber ? latest.versionNumber : null,
    };
  });

  return (
    <>
      <PageHeader
        title={discussion.title}
        description={
          <>
            <Link href={`/instruments/${discussion.instrument.ticker}`} className="font-mono hover:underline">
              {discussion.instrument.ticker}
            </Link>{' '}
            · {formatDate(discussion.discussionDate)} · opened by {discussion.createdBy.name}
          </>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/instruments/${discussion.instrument.ticker}`}>Instrument page</Link>
            </Button>
            <QuickAddViewButton
              reference={editorReference}
              lockedInstrumentId={discussion.instrumentId}
              defaultDiscussionId={discussion.id}
              label="Add my view"
            />
          </>
        }
      />

      <div className="space-y-4 p-4 md:p-6">
        {isHistorical ? (
          <div className="flex items-start gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <History className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              This is a historical snapshot from {formatDate(discussion.discussionDate)}. Everything below shows what the
              desk thought on that day — later changes are recorded as new versions and never overwrite this record.
            </span>
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="space-y-4">
            <ConsensusCard
              consensus={snapshotConsensus}
              activeViews={discussion.views.length}
              lastDiscussion={{ title: discussion.title, date: discussion.discussionDate }}
            />

            <Panel>
              <PanelHeader title="Participants" subtitle={`${participants.length} analyst${participants.length === 1 ? '' : 's'}`} />
              {participants.length === 0 ? (
                <EmptyState title="No views filed yet" description="Analysts who file a view against this discussion appear here." />
              ) : (
                <ul className="divide-y divide-border">
                  {participants.map((p) => (
                    <li key={p.id}>
                      <Link href={`/analysts/${p.id}`} className="flex items-center gap-2 px-4 py-2 hover:bg-accent/40">
                        <Avatar name={p.name} color={p.avatarColor} size="md" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">{p.name}</span>
                          <span className="block truncate text-2xs text-muted-foreground">{p.title ?? p.role}</span>
                        </span>
                        {p.status !== 'ACTIVE' ? <Badge variant="muted">Inactive</Badge> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            {discussion.notes ? (
              <Panel>
                <PanelHeader title="Meeting notes" />
                <p className="whitespace-pre-line p-4 text-xs leading-relaxed">{discussion.notes}</p>
              </Panel>
            ) : null}
          </div>

          <div className="space-y-4">
            <section>
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Views filed in this discussion</h2>
                  <p className="text-xs text-muted-foreground">
                    {discussion.views.length} view{discussion.views.length === 1 ? '' : 's'} · each analyst&apos;s levels, thesis and
                    chart exactly as they stood on {formatDate(discussion.discussionDate)}
                  </p>
                </div>
              </div>

              {discussion.views.length === 0 ? (
                <Panel>
                  <EmptyState
                    title="No views in this discussion yet"
                    description="Add the first one — direction, timeframe and a thesis are all that is required."
                    action={
                      <QuickAddViewButton
                        reference={editorReference}
                        lockedInstrumentId={discussion.instrumentId}
                        defaultDiscussionId={discussion.id}
                        label="Add a view"
                      />
                    }
                  />
                </Panel>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {snapshotViews.map(({ view, supersededBy }) => (
                    <AnalystViewCard
                      key={view.id}
                      view={view}
                      reference={editorReference}
                      historical={{ asOf: cutoff, supersededBy }}
                    />
                  ))}
                </div>
              )}
            </section>

            <Panel>
              <PanelHeader title="Discussion thread" subtitle={`${discussion.comments.length} comment${discussion.comments.length === 1 ? '' : 's'}`} />
              <CommentThread comments={discussion.comments} discussionId={discussion.id} />
            </Panel>

            <p className="text-2xs text-muted-foreground">
              Discussion opened {formatDateTime(discussion.createdAt)}.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
