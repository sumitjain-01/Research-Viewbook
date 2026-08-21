import Link from 'next/link';
import { PageHeader } from '@/components/app-shell';
import { Panel, PanelHeader, EmptyState, Input } from '@/components/ui/primitives';
import { Badge, DirectionBadge } from '@/components/ui/badges';
import { search } from '@/lib/queries';
import { formatDate, relativeTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Search — Research Viewbook' };

export default async function SearchPage({ searchParams }: { searchParams: { q?: string } }) {
  const q = (searchParams.q ?? '').slice(0, 100);
  const results = q ? await search(q) : null;
  const empty = results && !results.instruments.length && !results.discussions.length && !results.views.length && !results.analysts.length;

  return (
    <>
      <PageHeader
        title="Search"
        description="Full-page search across instruments, discussions, views and analysts. Press ⌘K anywhere for the fast path."
      >
        <form className="px-4 pb-3 md:px-6" action="/search">
          <Input name="q" defaultValue={q} placeholder="RELIANCE, Crude Oil, Nifty 50, an analyst name…" className="max-w-xl" autoFocus />
        </form>
      </PageHeader>

      <div className="space-y-4 p-4 md:p-6">
        {!results ? (
          <Panel>
            <EmptyState
              title="Search the research record"
              description="Tickers, instrument names and aliases all match — CRUDE finds Crude Oil, SPX finds the S&P 500."
            />
          </Panel>
        ) : empty ? (
          <Panel>
            <EmptyState title={`No matches for “${q}”`} description="Try a ticker, an instrument name or an alias." />
          </Panel>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {results.instruments.length ? (
              <Panel>
                <PanelHeader title="Instruments" />
                <ul className="divide-y divide-border">
                  {results.instruments.map((i) => (
                    <li key={i.id}>
                      <Link href={`/instruments/${i.ticker}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent/40">
                        <span className="w-24 shrink-0 font-mono text-xs font-semibold">{i.ticker}</span>
                        <span className="min-w-0 flex-1 truncate text-xs">{i.name}</span>
                        <Badge variant="outline">{i.assetType}</Badge>
                        <span className="tnum shrink-0 text-2xs text-muted-foreground">{i.viewCount} views</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}

            {results.discussions.length ? (
              <Panel>
                <PanelHeader title="Discussions" />
                <ul className="divide-y divide-border">
                  {results.discussions.map((d) => (
                    <li key={d.id}>
                      <Link href={`/discussions/${d.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent/40">
                        <span className="w-24 shrink-0 font-mono text-xs">{d.ticker}</span>
                        <span className="min-w-0 flex-1 truncate text-xs">{d.title}</span>
                        <span className="shrink-0 text-2xs text-muted-foreground">{formatDate(d.date)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}

            {results.views.length ? (
              <Panel>
                <PanelHeader title="Views" />
                <ul className="divide-y divide-border">
                  {results.views.map((v) => (
                    <li key={v.id}>
                      <Link href={`/views/${v.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent/40">
                        <span className="w-24 shrink-0 font-mono text-xs">{v.ticker}</span>
                        <span className="min-w-0 flex-1 truncate text-xs">{v.analyst}</span>
                        <DirectionBadge direction={v.direction} />
                        <span className="shrink-0 text-2xs text-muted-foreground">{relativeTime(v.updatedAt)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}

            {results.analysts.length ? (
              <Panel>
                <PanelHeader title="Analysts" />
                <ul className="divide-y divide-border">
                  {results.analysts.map((a) => (
                    <li key={a.id}>
                      <Link href={`/analysts/${a.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent/40">
                        <span className="min-w-0 flex-1 truncate text-xs">{a.name}</span>
                        <span className="shrink-0 text-2xs text-muted-foreground">{a.title ?? '—'}</span>
                        {a.status !== 'ACTIVE' ? <Badge variant="muted">Inactive</Badge> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
