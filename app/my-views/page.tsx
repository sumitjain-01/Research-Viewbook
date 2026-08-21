import { PageHeader } from '@/components/app-shell';
import { Panel, EmptyState } from '@/components/ui/primitives';
import { FilterBar } from '@/components/filter-bar';
import { MyViewsList } from '@/components/my-views-list';
import { StrategyManager } from '@/components/strategy-manager';
import { getFilteredViews, getReferenceData, getInstrumentOptions, getAnalysts, type ViewFilters } from '@/lib/queries';
import { getStrategyStats } from '@/lib/actions/strategies';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Views — Research Viewbook' };

export default async function MyViewsPage({ searchParams }: { searchParams: ViewFilters }) {
  const [views, reference, instruments, analysts] = await Promise.all([
    getFilteredViews(searchParams),
    getReferenceData(),
    getInstrumentOptions(),
    getAnalysts({ includeInactive: true }),
  ]);

  const options = {
    instruments: instruments.map((i) => ({ id: i.id, ticker: i.ticker, name: i.name })),
    assetTypes: reference.assetTypes.map((a) => ({ id: a.id, name: a.name })),
    timeframes: reference.timeframes.map((t) => ({ id: t.id, name: t.name })),
    setupTags: reference.setupTags.map((t) => ({ id: t.id, name: t.name })),
    analysts: analysts.map((a) => ({ id: a.id, name: a.name })),
  };

  // Strategies are per-analyst; we preload all for SSR and the client filters by current analyst.
  const allAnalystIds = analysts.map((a) => a.id);
  const allStats = (await Promise.all(allAnalystIds.map((id) => getStrategyStats(id)))).flat();

  const anyFilter = Object.values(searchParams).some(Boolean);

  return (
    <>
      <PageHeader title="My Views" description="Every view you have filed, with the full filter set applied to the current record.">
        <FilterBar options={options} showAnalyst />
      </PageHeader>

      <div className="space-y-4 p-4 md:p-6">
        <StrategyManager initialStats={allStats} />

        <Panel>
          {views.length === 0 ? (
            <EmptyState
              title={anyFilter ? 'No views match these filters.' : "You haven't added any views yet."}
              description={
                anyFilter
                  ? 'Try widening the date range or clearing a filter.'
                  : 'Use Add View in the top bar — direction, timeframe and a thesis are all that is required.'
              }
            />
          ) : (
            <MyViewsList views={views} />
          )}
        </Panel>
      </div>
    </>
  );
}
