import Link from 'next/link';
import { ArrowUpRight, TrendingDown, TrendingUp, Target, ShieldAlert, Activity, BarChart2, Zap } from 'lucide-react';

import { PageHeader } from '@/components/app-shell';
import { Panel, PanelHeader, EmptyState } from '@/components/ui/primitives';
import { Badge, DirectionBadge, StatusBadge, ConvictionMeter } from '@/components/ui/badges';
import { ConsensusBar } from '@/components/consensus';
import { ActivityFeed } from '@/components/timelines';
import { Button } from '@/components/ui/button';
import { getDashboardData } from '@/lib/queries';
import { PendingViewNudges } from '@/components/pending-view-nudges';
import { formatPrice, formatNumber } from '@/lib/domain';
import { formatDate } from '@/lib/utils';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

function HeroStat({
  label,
  value,
  sub,
  tone,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  tone?: 'bull' | 'bear' | 'neutral' | 'primary';
  icon?: React.ElementType;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-5"
      style={{ boxShadow: '0 1px 3px hsl(220 30% 4% / 0.3)' }}
    >
      {/* top accent line */}
      <div className={cn(
        'absolute inset-x-0 top-0 h-[2px]',
        tone === 'bull' ? 'bg-bull' :
        tone === 'bear' ? 'bg-bear' :
        tone === 'primary' ? 'bg-primary' :
        'bg-border',
      )} />
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        {Icon ? <Icon className={cn(
          'h-4 w-4 shrink-0',
          tone === 'bull' ? 'text-bull' :
          tone === 'bear' ? 'text-bear' :
          tone === 'primary' ? 'text-primary' :
          'text-muted-foreground',
        )} /> : null}
      </div>
      <p className={cn(
        'tnum mt-2 text-3xl font-black tracking-tight',
        tone === 'bull' ? 'text-bull' :
        tone === 'bear' ? 'text-bear' :
        tone === 'primary' ? 'text-primary' :
        'text-foreground',
      )}>
        {value}
      </p>
      {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

export default async function DashboardPage() {
  const data = await getDashboardData();
  const s = data.teamStats;

  const consensusRows = [...data.consensus]
    .filter((c) => c.consensus.total >= 2)
    .sort((a, b) => b.consensus.agreement - a.consensus.agreement)
    .slice(0, 6);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Team overview · ${formatDate(new Date())}`}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/discussions/new">+ Start discussion</Link>
          </Button>
        }
      />

      <div className="space-y-6 p-4 md:p-6">
        {/* ── HERO STATS ── */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <HeroStat
            label="Total Views"
            value={s.totalViews}
            sub="all time"
            icon={BarChart2}
            tone="primary"
          />
          <HeroStat
            label="Active"
            value={s.activeViews}
            sub="open positions"
            icon={Activity}
            tone="neutral"
          />
          <HeroStat
            label="Win Rate"
            value={s.winRate != null ? `${s.winRate}%` : '—'}
            sub={s.winRate != null ? `${s.targetHit}W · ${s.stopHit}L` : 'No closed trades'}
            icon={Target}
            tone={s.winRate != null ? (s.winRate >= 50 ? 'bull' : 'bear') : 'neutral'}
          />
          <HeroStat
            label="Avg R"
            value={s.avgR != null ? `${s.avgR >= 0 ? '+' : ''}${formatNumber(s.avgR)}R` : '—'}
            sub="per closed trade"
            icon={Zap}
            tone={s.avgR != null ? (s.avgR >= 0 ? 'bull' : 'bear') : 'neutral'}
          />
          <HeroStat
            label="Target Hit"
            value={s.targetHit}
            sub="trades won"
            icon={TrendingUp}
            tone="bull"
          />
          <HeroStat
            label="Stop Hit"
            value={s.stopHit}
            sub="trades stopped"
            icon={ShieldAlert}
            tone="bear"
          />
        </div>

        {/* ── PENDING NUDGES ── */}
        <PendingViewNudges />

        {/* ── OPEN TRADES TABLE ── */}
        <Panel>
          <PanelHeader
            title="Open Trades"
            subtitle={`${s.activeViews} active positions across the desk`}
            action={
              <Button asChild variant="ghost" size="xs">
                <Link href="/my-views">All views <ArrowUpRight className="h-3 w-3" /></Link>
              </Button>
            }
          />
          {data.openViews.length === 0 ? (
            <EmptyState
              title="No open trades"
              description="File a view to start tracking a position."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/60 bg-muted/30">
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Instrument</th>
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Analyst</th>
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Direction</th>
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Timeframe</th>
                    <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Entry</th>
                    <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Stop</th>
                    <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Target</th>
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Conviction</th>
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {data.openViews.map((v) => {
                    const ver = v.currentVersion;
                    return (
                      <tr key={v.id} className="group transition-colors hover:bg-muted/30">
                        <td className="px-4 py-3">
                          <Link href={`/views/${v.id}`} className="flex flex-col hover:underline">
                            <span className="font-mono text-sm font-bold text-foreground">{v.instrument.ticker}</span>
                            <span className="text-2xs text-muted-foreground">{v.instrument.name}</span>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{v.analyst.name}</td>
                        <td className="px-4 py-3">
                          {ver ? <DirectionBadge direction={ver.direction} /> : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-muted/60 px-2 py-0.5 text-2xs font-semibold text-muted-foreground">
                            {ver?.timeframe.name ?? '—'}
                          </span>
                        </td>
                        <td className="tnum px-4 py-3 text-right text-xs font-medium text-foreground">
                          {formatPrice(ver?.entry ?? null, v.instrument.currency)}
                        </td>
                        <td className="tnum px-4 py-3 text-right text-xs font-semibold text-bear">
                          {formatPrice(ver?.stopLoss ?? null, v.instrument.currency)}
                        </td>
                        <td className="tnum px-4 py-3 text-right text-xs font-semibold text-bull">
                          {formatPrice(ver?.target ?? null, v.instrument.currency)}
                        </td>
                        <td className="px-4 py-3">
                          <ConvictionMeter value={ver?.conviction ?? null} />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={v.currentStatus} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* ── APPROACHING LEVELS ── */}
        {data.approaching.length > 0 ? (
          <Panel>
            <PanelHeader
              title="⚡ Approaching a level"
              subtitle="Open views close to their target or stop"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/60 bg-muted/30">
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Instrument</th>
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Analyst</th>
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Direction</th>
                    <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Target</th>
                    <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Stop</th>
                    <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Near</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {data.approaching.map(({ view, near }) => (
                    <tr key={view.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <Link href={`/views/${view.id}`} className="font-mono text-sm font-bold hover:underline">{view.instrument.ticker}</Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{view.analyst.name}</td>
                      <td className="px-4 py-3"><DirectionBadge direction={view.currentVersion!.direction} /></td>
                      <td className="tnum px-4 py-3 text-right text-xs text-bull">{formatPrice(view.currentVersion!.target, view.instrument.currency)}</td>
                      <td className="tnum px-4 py-3 text-right text-xs text-bear">{formatPrice(view.currentVersion!.stopLoss, view.instrument.currency)}</td>
                      <td className="px-4 py-3">
                        {near === 'TARGET'
                          ? <Badge variant="bull"><TrendingUp className="h-3 w-3" /> Target</Badge>
                          : <Badge variant="bear"><TrendingDown className="h-3 w-3" /> Stop</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : null}

        {/* ── BOTTOM ROW ── */}
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          {/* Consensus */}
          <Panel>
            <PanelHeader
              title="Team Consensus"
              subtitle="Instruments covered by 2+ analysts"
              action={
                <Button asChild variant="ghost" size="xs">
                  <Link href="/instruments">All <ArrowUpRight className="h-3 w-3" /></Link>
                </Button>
              }
            />
            {consensusRows.length === 0 ? (
              <EmptyState title="No shared coverage yet" description="Once two or more analysts file a view on the same instrument, consensus shows here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border/60 bg-muted/30">
                      <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Instrument</th>
                      <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Lean</th>
                      <th className="px-4 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground w-[160px]">Distribution</th>
                      <th className="px-4 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Analysts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {consensusRows.map((c) => (
                      <tr key={c.instrumentId} className="hover:bg-muted/30">
                        <td className="px-4 py-3">
                          <Link href={`/instruments/${c.ticker}`} className="flex flex-col hover:underline">
                            <span className="font-mono text-sm font-bold">{c.ticker}</span>
                            <span className="text-2xs text-muted-foreground">{c.name}</span>
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          {c.consensus.leaning ? <DirectionBadge direction={c.consensus.leaning} /> : <Badge variant="muted">Split</Badge>}
                        </td>
                        <td className="px-4 py-3"><ConsensusBar consensus={c.consensus} /></td>
                        <td className="tnum px-4 py-3 text-right text-xs">{c.consensus.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {/* Activity */}
          <Panel>
            <PanelHeader title="Recent Activity" />
            <ActivityFeed items={data.activity} />
          </Panel>
        </div>
      </div>
    </>
  );
}

export const metadata = { title: 'Dashboard — Research Viewbook' };
