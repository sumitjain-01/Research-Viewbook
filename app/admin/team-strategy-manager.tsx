'use client';

import * as React from 'react';
import { Plus, Trash2, Users } from 'lucide-react';
import { Panel, PanelHeader, Label, Input, Textarea } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { createStrategyAction, archiveStrategyAction } from '@/lib/actions/strategies';
import { cn } from '@/lib/utils';

type TeamStrategy = { id: string; name: string; description: string | null; viewCount: number };

export function TeamStrategyManager({ initialStrategies }: { initialStrategies: TeamStrategy[] }) {
  const [strategies, setStrategies] = React.useState(initialStrategies);
  const [adding, setAdding] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.set('isTeamStrategy', '1');
    const res = await createStrategyAction(fd);
    setSaving(false);
    if (!res.ok) { setError(res.error ?? 'Failed'); return; }
    // Reload
    const name = String(fd.get('name'));
    const description = String(fd.get('description') ?? '');
    setStrategies((prev) => [...prev, { id: res.strategyId!, name, description: description || null, viewCount: 0 }]);
    setAdding(false);
    (e.target as HTMLFormElement).reset();
  }

  async function handleArchive(s: TeamStrategy) {
    if (!confirm(`Remove team strategy "${s.name}"? Views tagged with it will remain but won't be linked to this strategy.`)) return;
    await archiveStrategyAction(s.id);
    setStrategies((prev) => prev.filter((x) => x.id !== s.id));
  }

  return (
    <Panel>
      <PanelHeader
        title="Team Strategies"
        subtitle="Shared strategies visible to all analysts — anyone can tag their views under these"
        action={
          !adding ? (
            <Button size="xs" onClick={() => setAdding(true)}>
              <Plus className="h-3.5 w-3.5" /> Add team strategy
            </Button>
          ) : null
        }
      />

      <div className="divide-y divide-border/60">
        {adding ? (
          <form onSubmit={handleAdd} className="space-y-3 p-4">
            <p className="text-xs font-semibold text-primary">New team strategy</p>
            <div>
              <Label htmlFor="ts-name">Name</Label>
              <Input id="ts-name" name="name" required maxLength={80} placeholder="e.g. Breakout Momentum, RSI Reversal" />
            </div>
            <div>
              <Label htmlFor="ts-desc" hint="optional">Description</Label>
              <Textarea id="ts-desc" name="description" rows={2} placeholder="Entry logic, conditions, setup rules…" />
            </div>
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : 'Create strategy'}</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>Cancel</Button>
            </div>
          </form>
        ) : null}

        {strategies.length === 0 && !adding ? (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            No team strategies yet. Add one above to let all analysts tag their views with it.
          </div>
        ) : (
          strategies.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Users className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <p className="font-semibold text-sm">{s.name}</p>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-2xs text-muted-foreground">{s.viewCount} views</span>
                </div>
                {s.description ? <p className="mt-0.5 text-xs text-muted-foreground">{s.description}</p> : null}
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                className="shrink-0 text-muted-foreground hover:text-destructive"
                onClick={() => handleArchive(s)}
                title="Remove strategy"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))
        )}
      </div>
    </Panel>
  );
}
