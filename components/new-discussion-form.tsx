'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { useCurrentAnalyst } from '@/components/providers';
import { createDiscussionAction } from '@/lib/actions/views';
import { toDateInputValue } from '@/lib/utils';

export function NewDiscussionForm({
  instruments,
  defaultInstrumentId,
}: {
  instruments: Array<{ id: string; ticker: string; name: string }>;
  defaultInstrumentId?: string;
}) {
  const router = useRouter();
  const { current, analysts } = useCurrentAnalyst();
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [instrumentId, setInstrumentId] = React.useState(defaultInstrumentId ?? '');

  const instrument = instruments.find((i) => i.id === instrumentId);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.set('createdById', String(fd.get('createdById') || current?.id || ''));
    const res = await createDiscussionAction(fd);
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not create the discussion');
      return;
    }
    router.push(`/discussions/${res.discussionId}`);
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="space-y-4 p-4">
      <div>
        <Label htmlFor="instrumentId">Instrument</Label>
        <Select
          id="instrumentId"
          name="instrumentId"
          value={instrumentId}
          onChange={(e) => setInstrumentId(e.target.value)}
          required
        >
          <option value="">Select…</option>
          {instruments.map((i) => (
            <option key={i.id} value={i.id}>
              {i.ticker} — {i.name}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={200}
          placeholder={instrument ? `${instrument.name} — research discussion` : 'e.g. Reliance breakout discussion'}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="discussionDate">Date</Label>
          <Input id="discussionDate" name="discussionDate" type="date" defaultValue={toDateInputValue(new Date())} required />
        </div>
        <div>
          <Label htmlFor="createdById">Opened by</Label>
          <Select id="createdById" name="createdById" defaultValue={current?.id ?? ''}>
            {analysts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div>
        <Label htmlFor="notes" hint="optional">Notes</Label>
        <Textarea id="notes" name="notes" rows={3} placeholder="What prompted this discussion? What does the desk need to decide?" />
      </div>

      {error ? <p className="text-xs text-destructive">{error}</p> : null}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving || !instrumentId}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          Create discussion
        </Button>
      </div>
    </form>
  );
}
