import Link from 'next/link';
import { PageHeader } from '@/components/app-shell';
import { Panel, EmptyState } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { DiscussionCard } from '@/components/timelines';
import { prisma } from '@/lib/db';
import { computeConsensus } from '@/lib/domain';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Discussions — Research Viewbook' };

export default async function DiscussionsPage({
  searchParams,
}: {
  searchParams: { instrumentId?: string };
}) {
  const [discussions, instruments] = await Promise.all([
    prisma.discussion.findMany({
      where: searchParams.instrumentId ? { instrumentId: searchParams.instrumentId } : {},
      orderBy: { discussionDate: 'desc' },
      take: 100,
      include: {
        createdBy: true,
        instrument: true,
        views: { select: { currentVersion: { select: { direction: true } } } },
        _count: { select: { comments: true } },
      },
    }),
    prisma.instrument.findMany({ where: { status: 'ACTIVE' }, orderBy: { ticker: 'asc' }, select: { id: true, ticker: true } }),
  ]);

  const withConsensus = discussions.map((d) => ({
    ...d,
    consensus: computeConsensus(d.views.map((v) => v.currentVersion?.direction ?? 'NEUTRAL')),
  }));

  // Grouped by day so a research meeting reads as a single block.
  const groups = new Map<string, typeof withConsensus>();
  for (const d of withConsensus) {
    const key = d.discussionDate.toISOString().slice(0, 10);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(d);
  }

  return (
    <>
      <PageHeader
        title="Discussions"
        description={`${discussions.length} team conversation${discussions.length === 1 ? '' : 's'}`}
        actions={
          <Button asChild size="sm">
            <Link href="/discussions/new">New discussion</Link>
          </Button>
        }
      >
        <div className="flex items-center gap-1 overflow-x-auto px-4 pb-3 md:px-6">
          <Link
            href="/discussions"
            className={cn(
              'shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-2xs transition-colors',
              !searchParams.instrumentId ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-accent/50',
            )}
          >
            All instruments
          </Link>
          {instruments.map((i) => (
            <Link
              key={i.id}
              href={`/discussions?instrumentId=${i.id}`}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 font-mono text-2xs transition-colors',
                searchParams.instrumentId === i.id ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-accent/50',
              )}
            >
              {i.ticker}
            </Link>
          ))}
        </div>
      </PageHeader>

      <div className="space-y-5 p-4 md:p-6">
        {withConsensus.length === 0 ? (
          <Panel>
            <EmptyState
              title="No discussions yet"
              description="Open a discussion to start the record for an instrument."
              action={
                <Button asChild size="sm">
                  <Link href="/discussions/new">New discussion</Link>
                </Button>
              }
            />
          </Panel>
        ) : (
          [...groups.entries()].map(([day, items]) => (
            <section key={day}>
              <h2 className="label-xs mb-2">
                {new Date(day).toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
                <span className="ml-2 normal-case tracking-normal text-muted-foreground">
                  {items.length} discussion{items.length === 1 ? '' : 's'}
                </span>
              </h2>
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {items.map((d) => (
                  <DiscussionCard key={d.id} discussion={d} showInstrument />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </>
  );
}
