import Link from 'next/link';
import { PageHeader } from '@/components/app-shell';
import { Panel, EmptyState } from '@/components/ui/primitives';
import { prisma } from '@/lib/db';
import { getConsensusByInstrument } from '@/lib/queries';
import { InstrumentsTable } from '@/components/instruments-table';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Instruments — Research Viewbook' };

export default async function InstrumentsPage({
  searchParams,
}: {
  searchParams: { assetTypeId?: string; q?: string };
}) {
  const [assetTypes, instruments, consensusRows] = await Promise.all([
    prisma.assetType.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.instrument.findMany({
      where: {
        ...(searchParams.assetTypeId ? { assetTypeId: searchParams.assetTypeId } : {}),
        ...(searchParams.q
          ? { OR: [{ ticker: { contains: searchParams.q } }, { name: { contains: searchParams.q } }, { aliases: { contains: searchParams.q } }] }
          : {}),
      },
      include: {
        assetType: true,
        _count: { select: { views: true, discussions: true } },
      },
      orderBy: [{ status: 'asc' }, { ticker: 'asc' }],
    }),
    getConsensusByInstrument(),
  ]);

  const consensusMap = new Map(consensusRows.map((c) => [c.instrumentId, c]));

  return (
    <>
      <PageHeader
        title="Instruments"
        description={`${instruments.length} instrument${instruments.length === 1 ? '' : 's'} under coverage`}
      >
        <div className="flex items-center gap-1 overflow-x-auto px-4 pb-3 md:px-6">
          <FilterLink href="/instruments" label="All" active={!searchParams.assetTypeId} />
          {assetTypes.map((t) => (
            <FilterLink
              key={t.id}
              href={`/instruments?assetTypeId=${t.id}`}
              label={t.name}
              active={searchParams.assetTypeId === t.id}
            />
          ))}
        </div>
      </PageHeader>

      <div className="p-4 md:p-6">
        <Panel>
          {instruments.length === 0 ? (
            <EmptyState title="No instruments match these filters." description="Adjust the asset type filter, or add an instrument in Settings." />
          ) : (
            <InstrumentsTable instruments={instruments as any} consensusMap={consensusMap as any} />
          )}
        </Panel>
      </div>
    </>
  );
}

function FilterLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        'shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-2xs transition-colors',
        active ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-accent/50',
      )}
    >
      {label}
    </Link>
  );
}
