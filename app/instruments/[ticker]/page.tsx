import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';

import { InstrumentHeader } from '@/components/instrument-header';
import { ConsensusCard } from '@/components/consensus';
import { PriceChart } from '@/components/price-chart';
import { AnalystViewCard } from '@/components/view-cards';
import { ChangeLog, ConsensusHistory, DiscussionCard } from '@/components/timelines';
import { Panel, PanelHeader, EmptyState } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { QuickAddViewButton } from '@/components/view-editor';
import {
  getCurrentViewsForInstrument, getConsensusHistory, getInstrumentByTicker,
  getInstrumentChanges, getInstrumentDiscussions, getReferenceData, getInstrumentOptions,
} from '@/lib/queries';
import { computeConsensus, isTerminalStatus } from '@/lib/domain';
import { marketData } from '@/lib/market-data';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { ticker: string } }): Promise<Metadata> {
  const instrument = await getInstrumentByTicker(params.ticker);
  return { title: instrument ? `${instrument.ticker} — Research Viewbook` : 'Instrument not found' };
}

export default async function InstrumentPage({ params }: { params: { ticker: string } }) {
  const instrument = await getInstrumentByTicker(decodeURIComponent(params.ticker));
  if (!instrument) notFound();

  const [currentViews, discussions, changes, consensusHistory, reference, instruments, quote] = await Promise.all([
    getCurrentViewsForInstrument(instrument.id),
    getInstrumentDiscussions(instrument.id),
    getInstrumentChanges(instrument.id),
    getConsensusHistory(instrument.id),
    getReferenceData(),
    getInstrumentOptions(),
    marketData().getQuote(instrument.ticker),
  ]);

  const editorReference = {
    instruments: instruments.map((i) => ({ id: i.id, ticker: i.ticker, name: i.name, currency: i.currency, assetType: i.assetType.name })),
    timeframes: reference.timeframes.filter((t) => t.status === 'ACTIVE').map((t) => ({ id: t.id, name: t.name })),
    setupTags: reference.setupTags.filter((t) => t.status === 'ACTIVE').map((t) => ({ id: t.id, name: t.name, category: t.category })),
    strategies: reference.strategies,
  };

  const consensus = computeConsensus(currentViews.map((v) => v.currentVersion?.direction ?? 'NEUTRAL'));
  const activeViews = currentViews.filter((v) => !isTerminalStatus(v.currentStatus)).length;
  const lastDiscussion = discussions[0] ? { title: discussions[0].title, date: discussions[0].discussionDate } : null;

  // Overlay the levels of the strongest-conviction open tradeable view.
  const overlaySource = [...currentViews]
    .filter((v) => !isTerminalStatus(v.currentStatus) && v.currentVersion?.entry != null)
    .sort((a, b) => (b.currentVersion?.conviction ?? 0) - (a.currentVersion?.conviction ?? 0))[0];

  return (
    <>
      <InstrumentHeader
        instrument={instrument}
        quote={quote}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/discussions/new?instrumentId=${instrument.id}`}>New discussion</Link>
            </Button>
            <QuickAddViewButton reference={editorReference} lockedInstrumentId={instrument.id} label="Add my view" />
          </>
        }
      />

      <div className="space-y-4 p-4 md:p-6">
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="space-y-4">
            <ConsensusCard consensus={consensus} activeViews={activeViews} lastDiscussion={lastDiscussion} />
            <Panel>
              <PanelHeader title="Consensus history" subtitle="How the desk's position evolved" />
              <ConsensusHistory history={consensusHistory} />
            </Panel>
          </div>

          <div className="space-y-4">
            <PriceChart
              ticker={instrument.ticker}
              currency={instrument.currency}
              levels={
                overlaySource?.currentVersion
                  ? {
                      entry: overlaySource.currentVersion.entry,
                      stopLoss: overlaySource.currentVersion.stopLoss,
                      target: overlaySource.currentVersion.target,
                      label: `${overlaySource.analyst.name} · v${overlaySource.currentVersion.versionNumber}`,
                    }
                  : null
              }
            />

            <Panel>
              <PanelHeader title="What changed recently" subtitle="Generated from the version history" />
              <ChangeLog changes={changes} />
            </Panel>
          </div>
        </div>

        {/* Current views */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Current views</h2>
              <p className="text-xs text-muted-foreground">
                The latest view from each analyst who currently holds one — {currentViews.length} analyst
                {currentViews.length === 1 ? '' : 's'}.
              </p>
            </div>
            <QuickAddViewButton reference={editorReference} lockedInstrumentId={instrument.id} variant="outline" label="Add view" />
          </div>

          {currentViews.length === 0 ? (
            <Panel>
              <EmptyState
                title="No current views for this instrument."
                description="File the first view and it becomes the desk's record from here on."
                action={<QuickAddViewButton reference={editorReference} lockedInstrumentId={instrument.id} label="Add the first view" />}
              />
            </Panel>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {currentViews.map((v) => (
                <AnalystViewCard key={v.id} view={v} reference={editorReference} />
              ))}
            </div>
          )}
        </section>

        {/* Historical discussions */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Historical discussions</h2>
              <p className="text-xs text-muted-foreground">
                Every previous conversation, preserved exactly as it stood on the day.
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`/discussions/new?instrumentId=${instrument.id}`}>New discussion</Link>
            </Button>
          </div>

          {discussions.length === 0 ? (
            <Panel>
              <EmptyState title="No discussions yet" description="Open a discussion to start the record for this instrument." />
            </Panel>
          ) : (
            <div className="grid gap-2 md:grid-cols-2">
              {discussions.map((d) => (
                <DiscussionCard key={d.id} discussion={d} />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
