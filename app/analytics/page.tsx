import Link from 'next/link';
import { PageHeader } from '@/components/app-shell';
import { Panel, PanelHeader, Stat } from '@/components/ui/primitives';
import { AvgRBarChart, CountBarChart, OutcomePie, PerformanceTable } from '@/components/analytics';
import { ConsensusBar, ConsensusTally } from '@/components/consensus';
import { DirectionBadge, Badge } from '@/components/ui/badges';
import { prisma } from '@/lib/db';
import { getConsensusByInstrument, getPerformance, getTeamUserIds } from '@/lib/queries';
import { formatNumber, formatPct } from '@/lib/domain';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Team Analytics — Research Viewbook' };

export default async function AnalyticsPage({ searchParams }: { searchParams: { teamId?: string } }) {
  const teamId = searchParams.teamId || null;
  const [teams, teamUserIds] = await Promise.all([
    prisma.team.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' } }),
    getTeamUserIds(teamId),
  ]);

  const [perf, discussionCount, consensusRows] = await Promise.all([
    getPerformance({ teamUserIds }),
    prisma.discussion.count(),
    getConsensusByInstrument(teamUserIds),
  ]);

  const disagreements = [...consensusRows]
    .filter((c) => c.consensus.total >= 2)
    .sort((a, b) => b.consensus.disagreement - a.consensus.disagreement)
    .slice(0, 10);

  return (
    <>
      <PageHeader
        title="Team Analytics"
        description="Every number is derived from the research record — nothing is stored pre-aggregated."
      >
        <div className="flex items-center gap-1 overflow-x-auto px-4 pb-3 md:px-6">
          <TeamLink href="/analytics" label="All teams" active={!teamId} />
          {teams.map((t) => (
            <TeamLink key={t.id} href={`/analytics?teamId=${t.id}`} label={t.name} active={teamId === t.id} />
          ))}
        </div>
      </PageHeader>

      <div className="space-y-4 p-4 md:p-6">
        <Panel>
          <PanelHeader title="Desk totals" subtitle={teamId ? teams.find((t) => t.id === teamId)?.name : 'All teams'} />
          <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-6 xl:grid-cols-9">
            <Stat label="Total views" value={perf.totals.total} />
            <Stat label="Active" value={perf.totals.active} />
            <Stat label="Target hit" value={perf.totals.targetHit} tone="bull" />
            <Stat label="Stop hit" value={perf.totals.stopHit} tone="bear" />
            <Stat label="Invalidated" value={perf.totals.invalidated} />
            <Stat label="Expired" value={perf.totals.expired} />
            <Stat
              label="Win rate"
              value={perf.totals.winRate != null ? formatPct(perf.totals.winRate) : '—'}
              hint={`n=${perf.totals.targetHit + perf.totals.stopHit + perf.totals.invalidated} decided`}
            />
            <Stat
              label="Average R"
              value={perf.totals.avgR != null ? `${perf.totals.avgR > 0 ? '+' : ''}${formatNumber(perf.totals.avgR)}R` : '—'}
              tone={perf.totals.avgR != null ? (perf.totals.avgR >= 0 ? 'bull' : 'bear') : undefined}
            />
            <Stat label="Discussions" value={discussionCount} />
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-3">
          <Panel>
            <PanelHeader title="Views by direction" />
            <CountBarChart rows={perf.byDirection} colorBy="direction" />
          </Panel>
          <Panel>
            <PanelHeader title="Views by analyst" />
            <CountBarChart rows={perf.byAnalyst} />
          </Panel>
          <Panel>
            <PanelHeader title="Outcome distribution" />
            <OutcomePie rows={perf.byOutcome} />
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel>
            <PanelHeader title="Average R by analyst" subtitle="Closed views with a recorded R" />
            <AvgRBarChart rows={perf.byAnalyst} />
          </Panel>
          <Panel>
            <PanelHeader title="Biggest disagreements" subtitle="Where the desk is most split right now" />
            {disagreements.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-muted-foreground">No instruments with two or more live views.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Instrument</th>
                      <th>Lean</th>
                      <th className="w-[140px]">Split</th>
                      <th>B / N / Br</th>
                      <th className="text-right">Analysts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {disagreements.map((c) => (
                      <tr key={c.instrumentId}>
                        <td>
                          <Link href={`/instruments/${c.ticker}`} className="font-mono text-xs font-semibold hover:underline">
                            {c.ticker}
                          </Link>
                        </td>
                        <td>{c.consensus.leaning ? <DirectionBadge direction={c.consensus.leaning} /> : <Badge variant="muted">Split</Badge>}</td>
                        <td><ConsensusBar consensus={c.consensus} /></td>
                        <td><ConsensusTally consensus={c.consensus} /></td>
                        <td className="tnum text-right text-xs">{c.consensus.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <PanelHeader title="Performance by setup" subtitle="Which setups actually work" />
            <PerformanceTable rows={perf.bySetup} dimensionLabel="Setup" />
          </Panel>
          <Panel>
            <PanelHeader title="Performance by asset type" />
            <PerformanceTable rows={perf.byAssetType} dimensionLabel="Asset type" />
          </Panel>
          <Panel>
            <PanelHeader title="Performance by timeframe" />
            <PerformanceTable rows={perf.byTimeframe} dimensionLabel="Timeframe" />
          </Panel>
          <Panel>
            <PanelHeader title="Performance by conviction" subtitle="Do high-conviction calls actually do better?" />
            <PerformanceTable rows={perf.byConviction} dimensionLabel="Conviction" />
          </Panel>
          <Panel>
            <PanelHeader title="Performance by analyst" />
            <PerformanceTable rows={perf.byAnalyst} dimensionLabel="Analyst" />
          </Panel>
          <Panel>
            <PanelHeader title="Performance by instrument" />
            <PerformanceTable rows={perf.byInstrument.slice(0, 20)} dimensionLabel="Instrument" />
          </Panel>
        </div>
      </div>
    </>
  );
}

function TeamLink({ href, label, active }: { href: string; label: string; active: boolean }) {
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
