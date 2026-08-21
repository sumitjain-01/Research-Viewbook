'use client';

import * as React from 'react';
import { Plus, Pencil, Archive, X, Users } from 'lucide-react';
import { useCurrentAnalyst } from './providers';
import { createStrategyAction, updateStrategyAction, archiveStrategyAction, getStrategyStats } from '@/lib/actions/strategies';
import { Panel, PanelHeader, EmptyState, Input, Textarea, Label } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { formatNumber, formatPct } from '@/lib/domain';
import { cn } from '@/lib/utils';

type StrategyStats = Awaited<ReturnType<typeof getStrategyStats>>[number];

function StatPill({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'bull' | 'bear' | 'neutral' }) {
  return (
    <div className="min-w-0 text-center">
      <div className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground/60">{label}</div>
      <div className={cn(
        'tnum mt-0.5 text-base font-bold',
        tone === 'bull' && 'text-bull',
        tone === 'bear' && 'text-bear',
      )}>{value}</div>
    </div>
  );
}

function StrategyForm({
  analystId,
  editing,
  onDone,
}: {
  analystId: string;
  editing?: StrategyStats | null;
  onDone: () => void;
}) {
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const fd = new FormData(e.currentTarget);
    fd.set('analystId', analystId);
    const result = editing
      ? await updateStrategyAction(fd)
      : await createStrategyAction(fd);
    setSaving(false);
    if (!result.ok) { setError(result.error ?? 'Could not save'); return; }
    onDone();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{editing ? 'Edit strategy' : 'New strategy'}</p>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onDone}><X className="h-3.5 w-3.5" /></Button>
      </div>
      {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
      <div>
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" defaultValue={editing?.name ?? ''} placeholder="e.g. RSI Reversal, Breakout Swing" required maxLength={80} />
      </div>
      <div>
        <Label htmlFor="description" hint="optional">What is this strategy about?</Label>
        <Textarea id="description" name="description" defaultValue={editing?.description ?? ''} placeholder="Entry logic, conditions, market context…" rows={2} />
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onDone}>Cancel</Button>
        <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add strategy'}</Button>
      </div>
    </form>
  );
}

export function StrategyManager({ initialStats }: { initialStats: StrategyStats[] }) {
  const { current, ready } = useCurrentAnalyst();
  const [stats, setStats] = React.useState<StrategyStats[]>(initialStats);
  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState<StrategyStats | null>(null);

  const reload = React.useCallback(async () => {
    if (!current) return;
    const { getStrategyStats } = await import('@/lib/actions/strategies');
    setStats(await getStrategyStats(current.id));
    setAdding(false);
    setEditing(null);
  }, [current?.id]);

  // Filter to current analyst's strategies once client knows who's logged in
  React.useEffect(() => {
    if (ready && current) {
      setStats(initialStats.filter((s) => s.analystId === current.id));
    }
  }, [ready, current?.id, initialStats]);

  if (!ready || !current) return null;

  return (
    <Panel>
      <PanelHeader
        title="My Strategies"
        subtitle="Tag views with a strategy to track its performance over time"
        action={
          !adding && !editing ? (
            <Button size="xs" onClick={() => setAdding(true)}>
              <Plus className="h-3.5 w-3.5" /> Add strategy
            </Button>
          ) : null
        }
      />
      <div className="space-y-3 p-4">
        {adding ? (
          <StrategyForm analystId={current.id} onDone={reload} />
        ) : null}

        {stats.filter((s) => !s.isTeamStrategy).length === 0 && !adding ? (
          <EmptyState
            title="No personal strategies yet"
            description="Add a strategy — like RSI Reversal or Breakout — and tag your views to measure which setups actually work for you."
            action={<Button size="sm" onClick={() => setAdding(true)}><Plus className="h-3.5 w-3.5" /> Add your first strategy</Button>}
          />
        ) : (
          stats.map((s) => (
            <div key={s.id}>
              {editing?.id === s.id ? (
                <StrategyForm analystId={current.id} editing={s} onDone={reload} />
              ) : (
                <div className="group rounded-xl border border-border bg-card transition-all hover:border-border/80 hover:shadow-sm">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3 p-4 pb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {s.isTeamStrategy ? (
                          <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-2xs font-semibold text-primary">
                            <Users className="h-3 w-3" /> Team
                          </span>
                        ) : null}
                        <p className="font-semibold">{s.name}</p>
                      </div>
                      {s.description ? <p className="mt-0.5 text-xs text-muted-foreground">{s.description}</p> : null}
                    </div>
                    {/* Only show edit/archive for personal strategies */}
                    {!s.isTeamStrategy ? (
                      <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <Button variant="ghost" size="icon-sm" onClick={() => { setEditing(s); setAdding(false); }}><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={async () => {
                            if (!confirm(`Archive "${s.name}"?`)) return;
                            await archiveStrategyAction(s.id);
                            reload();
                          }}
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {/* Stats strip */}
                  <div className="grid grid-cols-4 divide-x divide-border/50 border-t border-border/50 bg-muted/20 sm:grid-cols-7">
                    <div className="p-3">
                      <StatPill label="Views" value={s.total} />
                    </div>
                    <div className="p-3">
                      <StatPill label="Active" value={s.active} />
                    </div>
                    <div className="p-3">
                      <StatPill
                        label="Win %"
                        value={s.winRate != null ? formatPct(s.winRate) : '—'}
                        tone={s.winRate != null ? (s.winRate >= 0.5 ? 'bull' : 'bear') : undefined}
                      />
                    </div>
                    <div className="p-3">
                      <StatPill
                        label="Avg R"
                        value={s.avgR != null ? `${s.avgR >= 0 ? '+' : ''}${formatNumber(s.avgR)}R` : '—'}
                        tone={s.avgR != null ? (s.avgR >= 0 ? 'bull' : 'bear') : undefined}
                      />
                    </div>
                    <div className="p-3">
                      <StatPill
                        label="Avg MAE"
                        value={s.avgMae != null ? `${formatNumber(s.avgMae)}R` : '—'}
                        tone={s.avgMae != null ? 'bear' : undefined}
                      />
                    </div>
                    <div className="p-3">
                      <StatPill
                        label="Avg MFE"
                        value={s.avgMfe != null ? `+${formatNumber(s.avgMfe)}R` : '—'}
                        tone={s.avgMfe != null ? 'bull' : undefined}
                      />
                    </div>
                    <div className="p-3">
                      <StatPill label="Decided" value={s.decided} />
                    </div>
                  </div>

                  {/* Progress bar: wins vs losses */}
                  {s.decided > 0 ? (
                    <div className="h-1 overflow-hidden rounded-b-xl">
                      <div
                        className="h-full bg-bull transition-all"
                        style={{ width: `${(s.targetHit / s.decided) * 100}%` }}
                      />
                    </div>
                  ) : (
                    <div className="h-1 rounded-b-xl bg-border/30" />
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </Panel>
  );
}
