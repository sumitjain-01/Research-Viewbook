import { PageHeader } from '@/components/app-shell';
import { Panel } from '@/components/ui/primitives';
import { NewDiscussionForm } from '@/components/new-discussion-form';
import { getInstrumentOptions } from '@/lib/queries';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New discussion — Research Viewbook' };

export default async function NewDiscussionPage({
  searchParams,
}: {
  searchParams: { instrumentId?: string };
}) {
  const instruments = await getInstrumentOptions();
  return (
    <>
      <PageHeader
        title="New discussion"
        description="A discussion is one team conversation about one instrument. Analysts then file their views against it."
      />
      <div className="p-4 md:p-6">
        <Panel className="max-w-2xl">
          <NewDiscussionForm
            instruments={instruments.map((i) => ({ id: i.id, ticker: i.ticker, name: i.name }))}
            defaultInstrumentId={searchParams.instrumentId}
          />
        </Panel>
      </div>
    </>
  );
}
