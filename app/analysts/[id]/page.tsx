import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';

import { PageHeader } from '@/components/app-shell';
import { Panel, PanelHeader, Stat, EmptyState } from '@/components/ui/primitives';
import { Avatar, Badge, DirectionBadge, StatusBadge } from '@/components/ui/badges';
import { AvgRBarChart, CountBarChart, OutcomePie, PerformanceTable } from '@/components/analytics';
import { prisma } from '@/lib/db';
import { getAnalyst, getPerformance } from '@/lib/queries';
import { formatNumber, formatPct, formatPrice } from '@/lib/domain';
import { formatDate } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const a = await getAnalyst(params.id);
  return { title: a ? `${a.name} — Research Viewbook` : 'Analyst not found' };
}

export default async function AnalystPage({ params }: { params: { id: string } }) {
  const analyst = await getAnalyst(params.id);
  if (!analyst) notFound();

  const [perf, recentViews] = await Promise.all([
    getPerformance({ analystId: analyst.id }),
    prisma.view.findMany({
      where: { analystId: analyst.id },
      orderBy: { updatedAt: 'desc' },
      take: 15,
      include: { instrument: true, currentVersion: { include: { timeframe: true } } },
    }),
  ]);

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2.5">
            <Avatar name={analyst.name} color={analyst.avatarColor} size="lg" />
            {analyst.name}
            {analyst.status !== 'ACTIVE' ? <Badge variant="muted">Inactive</Badge> : null}
          </span>
        }
        description={
          <>
            {analyst.title ?? analyst.role} · {analyst.email} ·{' '}
            {analyst.memberships.length ? analyst.memberships.map((m) => m.team.name).join(', ') : 'No team assigned'}
          </>
        }
      />

      <div className="space-y-4 p-4 md:p-6">
        <Panel>
          <PanelHeader title="Record" subtitle="All views ever filed by this analyst, including from earlier discussions" />
          <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4 lg:grid-cols-8">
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
          </div>
          <p className="border-t border-border px-4 py-2 text-2xs text-muted-foreground">
            Sample sizes are shown beside every rate. With this few decided outcomes, treat the breakdowns below as
            descriptive, not predictive.
          </p>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-3">
          <Panel>
            <PanelHeader title="Views by direction" />
            <CountBarChart rows={perf.byDirection} colorBy="direction" />
          </Panel>
          <Panel>
            <PanelHeader title="Outcome distribution" />
            <OutcomePie rows={perf.byOutcome} />
          </Panel>
          <Panel>
            <PanelHeader title="Average R by setup" />
            <AvgRBarChart rows={perf.bySetup} />
          </Panel>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <PanelHeader title="By instrument" />
            <PerformanceTable rows={perf.byInstrument} dimensionLabel="Instrument" minSample={3} />
          </Panel>
          <Panel>
            <PanelHeader title="By asset type" />
            <PerformanceTable rows={perf.byAssetType} dimensionLabel="Asset type" minSample={3} />
          </Panel>
          <Panel>
            <PanelHeader title="By setup" />
            <PerformanceTable rows={perf.bySetup} dimensionLabel="Setup" minSample={3} />
          </Panel>
          <Panel>
            <PanelHeader title="By timeframe" />
            <PerformanceTable rows={perf.byTimeframe} dimensionLabel="Timeframe" minSample={3} />
          </Panel>
          <Panel>
            <PanelHeader title="By direction" />
            <PerformanceTable rows={perf.byDirection} dimensionLabel="Direction" minSample={3} />
          </Panel>
          <Panel>
            <PanelHeader title="By conviction" />
            <PerformanceTable rows={perf.byConviction} dimensionLabel="Conviction" minSample={3} />
          </Panel>
        </div>

        <Panel>
          <PanelHeader title="Recent views" />
          {recentViews.length === 0 ? (
            <EmptyState title="No views filed yet" description="This analyst has not filed a view." />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Instrument</th>
                    <th>Direction</th>
                    <th>Timeframe</th>
                    <th>Status</th>
                    <th className="text-right">Entry</th>
                    <th className="text-right">Stop</th>
                    <th className="text-right">Target</th>
                    <th className="text-right">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {recentViews.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <Link href={`/views/${v.id}`} className="font-mono text-xs font-semibold hover:underline">
                          {v.instrument.ticker}
                        </Link>
                      </td>
                      <td>{v.currentVersion ? <DirectionBadge direction={v.currentVersion.direction} /> : '—'}</td>
                      <td className="text-xs text-muted-foreground">{v.currentVersion?.timeframe.name ?? '—'}</td>
                      <td><StatusBadge status={v.currentStatus} /></td>
                      <td className="tnum text-right text-xs">{formatPrice(v.currentVersion?.entry, v.instrument.currency)}</td>
                      <td className="tnum text-right text-xs text-bear">{formatPrice(v.currentVersion?.stopLoss, v.instrument.currency)}</td>
                      <td className="tnum text-right text-xs text-bull">{formatPrice(v.currentVersion?.target, v.instrument.currency)}</td>
                      <td className="text-right text-2xs text-muted-foreground">{formatDate(v.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
