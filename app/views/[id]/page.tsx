import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';

import { PageHeader } from '@/components/app-shell';
import { Panel, PanelHeader, Stat, EmptyState } from '@/components/ui/primitives';
import { Badge, Avatar, ConvictionMeter, DirectionBadge, StatusBadge } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import { ChartViewer } from '@/components/chart-viewer';
import { PriceChart } from '@/components/price-chart';
import { VersionHistory, ActivityFeed } from '@/components/timelines';
import { CommentThread } from '@/components/comments';
import { ViewHeaderActions, OutcomePanelAction } from '@/components/view-actions';
import { getView, getViewActivity, getReferenceData, getInstrumentOptions } from '@/lib/queries';
import { computeRiskReward, formatNumber, formatPrice, formatR, outcomeStatus } from '@/lib/domain';
import { formatDate, formatDateTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const view = await getView(params.id);
  return {
    title: view ? `${view.instrument.ticker} — ${view.analyst.name} — Research Viewbook` : 'View not found',
  };
}

export default async function ViewDetailPage({ params }: { params: { id: string } }) {
  const view = await getView(params.id);
  if (!view) notFound();

  const [activity, reference, instruments] = await Promise.all([
    getViewActivity(view.id),
    getReferenceData(),
    getInstrumentOptions(),
  ]);

  const v = view.currentVersion;
  const rr = v ? computeRiskReward(v) : null;
  const latestOutcome = view.outcomes[0];

  const editorReference = {
    instruments: instruments.map((i) => ({ id: i.id, ticker: i.ticker, name: i.name, currency: i.currency, assetType: i.assetType.name })),
    timeframes: reference.timeframes.filter((t) => t.status === 'ACTIVE').map((t) => ({ id: t.id, name: t.name })),
    setupTags: reference.setupTags.filter((t) => t.status === 'ACTIVE').map((t) => ({ id: t.id, name: t.name, category: t.category })),
    strategies: reference.strategies,
  };

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            <Link href={`/instruments/${view.instrument.ticker}`} className="font-mono hover:underline">
              {view.instrument.ticker}
            </Link>
            <span className="text-muted-foreground">·</span>
            <Link href={`/analysts/${view.analyst.id}`} className="hover:underline">
              {view.analyst.name}
            </Link>
            {v ? <DirectionBadge direction={v.direction} size="md" /> : null}
            <StatusBadge status={view.currentStatus} />
          </span>
        }
        description={
          <>
            {view.instrument.name} · filed {formatDate(view.createdAt)} · version {v?.versionNumber ?? 1} of {view.versions.length}
            {view.discussion ? (
              <>
                {' '}
                ·{' '}
                <Link href={`/discussions/${view.discussion.id}`} className="hover:underline">
                  {view.discussion.title}
                </Link>
              </>
            ) : null}
          </>
        }
        actions={
          <ViewHeaderActions
            viewId={view.id}
            viewAnalystId={view.analystId}
            currentStatus={view.currentStatus}
            ticker={view.instrument.ticker}
            reference={editorReference}
            existing={v ? {
              id: view.id,
              instrumentId: view.instrumentId,
              ticker: view.instrument.ticker,
              analystId: view.analystId,
              analystName: view.analyst.name,
              strategyId: view.strategyId,
              version: {
                versionNumber: v.versionNumber,
                direction: v.direction,
                timeframeId: v.timeframeId,
                conviction: v.conviction,
                entry: v.entry,
                stopLoss: v.stopLoss,
                stopLossType: v.stopLossType ?? 'TOUCH',
                stopLossTimeframeId: v.stopLossTimeframeId ?? null,
                target: v.target,
                thesis: v.thesis,
                notes: v.notes,
                setupTagIds: v.setupTags.map((t) => t.setupTag.id),
              },
            } : undefined}
          />
        }
      />

      <div className="space-y-4 p-4 md:p-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            {/* Current version */}
            <Panel>
              <PanelHeader
                title={`Current view — v${v?.versionNumber ?? 1}`}
                subtitle={v ? `Filed ${formatDateTime(v.createdAt)} by ${v.createdBy.name}` : undefined}
                action={v?.marketRegime ? <Badge variant="outline">{v.marketRegime.name}</Badge> : null}
              />
              {!v ? (
                <EmptyState title="This view has no versions" />
              ) : (
                <div className="space-y-4 p-4">
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
                    <Stat label="Direction" value={<DirectionBadge direction={v.direction} size="md" />} />
                    <Stat label="Timeframe" value={<span className="text-sm">{v.timeframe.name}</span>} />
                    <Stat label="Conviction" value={<ConvictionMeter value={v.conviction} />} />
                    <Stat label="Entry" value={formatPrice(v.entry, view.instrument.currency)} />
                    <Stat
                      label={
                        v.stopLossType === 'CLOSING'
                          ? `Stop (close${v.stopLossTimeframe ? ` · ${v.stopLossTimeframe.name}` : ''})`
                          : 'Stop'
                      }
                      value={formatPrice(v.stopLoss, view.instrument.currency)}
                      tone="bear"
                    />
                    <Stat label="Target" value={formatPrice(v.target, view.instrument.currency)} tone="bull" />
                  </div>

                  {rr ? (
                    <div className="grid grid-cols-3 gap-4 rounded border border-border bg-muted/30 p-3">
                      <Stat label="Risk" value={formatPrice(rr.risk, view.instrument.currency)} />
                      <Stat label="Reward" value={formatPrice(rr.reward, view.instrument.currency)} />
                      <Stat label="R:R" value={formatNumber(rr.ratio)} />
                    </div>
                  ) : (
                    <div className="rounded border border-dashed border-border p-3 text-xs text-muted-foreground">
                      {v.entry == null && v.stopLoss == null && v.target == null
                        ? 'Research-only view — no trade levels were attached, so no risk/reward is calculated.'
                        : 'R:R is not calculated because the levels are incomplete or do not form a valid setup.'}
                    </div>
                  )}

                  <div>
                    <div className="label-xs mb-1.5">Thesis</div>
                    <p className="whitespace-pre-line text-sm leading-relaxed">{v.thesis}</p>
                  </div>

                  {v.notes ? (
                    <div>
                      <div className="label-xs mb-1.5">Notes</div>
                      <p className="whitespace-pre-line text-xs italic leading-relaxed text-muted-foreground">{v.notes}</p>
                    </div>
                  ) : null}

                  {v.setupTags.length ? (
                    <div>
                      <div className="label-xs mb-1.5">Setup tags</div>
                      <div className="flex flex-wrap gap-1">
                        {v.setupTags.map((t) => (
                          <Badge key={t.setupTag.id} variant="outline">
                            {t.setupTag.name}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <div className="label-xs mb-1.5">Chart</div>
                    <ChartViewer charts={v.charts} height="h-64" title={`${view.instrument.ticker} — v${v.versionNumber}`} />
                  </div>
                </div>
              )}
            </Panel>

            <PriceChart
              ticker={view.instrument.ticker}
              yahooTicker={view.instrument.yahooTicker ?? null}
              currency={view.instrument.currency}
              levels={v ? { entry: v.entry, stopLoss: v.stopLoss, target: v.target, label: `v${v.versionNumber}` } : null}
            />

            {/* Version history */}
            <Panel id="history">
              <PanelHeader
                title="Version history"
                subtitle={`${view.versions.length} version${view.versions.length === 1 ? '' : 's'} — every one preserved exactly as filed`}
              />
              <VersionHistory versions={view.versions} currency={view.instrument.currency} currentVersionId={view.currentVersionId} />
            </Panel>

            <Panel>
              <PanelHeader title="Comments" />
              <CommentThread comments={view.comments} viewId={view.id} />
            </Panel>
          </div>

          <div className="space-y-4">
            <Panel>
              <PanelHeader title="Analyst" />
              <div className="flex items-center gap-3 p-4">
                <Avatar name={view.analyst.name} color={view.analyst.avatarColor} size="lg" />
                <div className="min-w-0">
                  <Link href={`/analysts/${view.analyst.id}`} className="block truncate text-sm font-medium hover:underline">
                    {view.analyst.name}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">{view.analyst.title ?? view.analyst.role}</p>
                  {view.analyst.status !== 'ACTIVE' ? (
                    <Badge variant="muted" className="mt-1">Inactive — history preserved</Badge>
                  ) : null}
                </div>
              </div>
            </Panel>

            <Panel>
              <PanelHeader
                title="Outcome"
                action={<OutcomePanelAction viewId={view.id} viewAnalystId={view.analystId} currentStatus={view.currentStatus} />}
              />
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <StatusBadge status={view.currentStatus} />
                  {latestOutcome?.resultR != null ? (
                    <span className={`tnum text-sm font-bold ${latestOutcome.resultR >= 0 ? 'text-bull' : 'text-bear'}`}>
                      {formatR(latestOutcome.resultR)}
                    </span>
                  ) : null}
                </div>

                {/* MAE / MFE excursion stats */}
                {latestOutcome && (latestOutcome.mae != null || latestOutcome.mfe != null) ? (
                  <div className="grid grid-cols-2 divide-x divide-border/40 rounded-lg border border-border/60 bg-muted/20 text-center">
                    <div className="p-2.5">
                      <div className="label-xs mb-1">MAE</div>
                      <div className={`tnum text-sm font-bold ${latestOutcome.mae != null && latestOutcome.mae < 0 ? 'text-bear' : 'text-muted-foreground'}`}>
                        {latestOutcome.mae != null ? formatR(latestOutcome.mae) : '—'}
                      </div>
                      <div className="mt-0.5 text-2xs text-muted-foreground">max adverse</div>
                    </div>
                    <div className="p-2.5">
                      <div className="label-xs mb-1">MFE</div>
                      <div className={`tnum text-sm font-bold ${latestOutcome.mfe != null && latestOutcome.mfe > 0 ? 'text-bull' : 'text-muted-foreground'}`}>
                        {latestOutcome.mfe != null ? formatR(latestOutcome.mfe) : '—'}
                      </div>
                      <div className="mt-0.5 text-2xs text-muted-foreground">max favorable</div>
                    </div>
                  </div>
                ) : null}

                {view.outcomes.length > 1 ? (
                  <ol className="space-y-2 border-t border-border/60 pt-3">
                    {view.outcomes.map((o) => (
                      <li key={o.id} className="flex items-start justify-between gap-2 text-2xs">
                        <span>
                          <span className="font-medium">{outcomeStatus(o.status).label}</span>
                          {o.resultR != null && <span className={`ml-1.5 tnum font-semibold ${o.resultR >= 0 ? 'text-bull' : 'text-bear'}`}>{formatR(o.resultR)}</span>}
                          {o.mae != null && <span className="ml-1.5 text-muted-foreground">MAE {formatR(o.mae)}</span>}
                          {o.mfe != null && <span className="ml-1.5 text-muted-foreground">MFE {formatR(o.mfe)}</span>}
                          {o.notes ? <span className="block text-muted-foreground">{o.notes}</span> : null}
                        </span>
                        <span className="shrink-0 text-muted-foreground">{formatDate(o.outcomeDate)}</span>
                      </li>
                    ))}
                  </ol>
                ) : null}
                <p className="text-2xs text-muted-foreground/70">
                  Outcomes are append-only. Marking a new one keeps the earlier record intact.
                </p>
              </div>
            </Panel>

            <Panel>
              <PanelHeader title="Record" />
              <dl className="divide-y divide-border text-xs">
                <Row label="Instrument" value={`${view.instrument.ticker} — ${view.instrument.name}`} />
                <Row label="Asset type" value={view.instrument.assetType.name} />
                <Row label="Discussion" value={view.discussion?.title ?? '—'} />
                <Row label="Created" value={formatDateTime(view.createdAt)} />
                <Row label="Last updated" value={formatDateTime(view.updatedAt)} />
                <Row label="Versions" value={String(view.versions.length)} />
              </dl>
            </Panel>

            <Panel>
              <PanelHeader title="Activity log" />
              <ActivityFeed items={activity} />
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-2">
      <dt className="label-xs shrink-0">{label}</dt>
      <dd className="min-w-0 truncate text-right">{value}</dd>
    </div>
  );
}
