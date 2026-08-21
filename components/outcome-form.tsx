'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { useCurrentAnalyst } from '@/components/providers';
import { recordOutcomeAction } from '@/lib/actions/views';
import { OUTCOME_STATUSES, isTerminalStatus } from '@/lib/domain';
import { toDateInputValue } from '@/lib/utils';
import { cn } from '@/lib/utils';

export function RecordOutcomeButton({
  viewId,
  currentStatus,
  size = 'xs',
}: {
  viewId: string;
  currentStatus: string;
  size?: 'xs' | 'sm';
}) {
  const router = useRouter();
  const { current } = useCurrentAnalyst();
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState(currentStatus);

  const isClosing = isTerminalStatus(status) || status === 'CLOSED_MANUALLY';
  const isAlreadyTerminal = isTerminalStatus(currentStatus);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.set('viewId', viewId);
    fd.set('analystId', current?.id ?? '');
    const res = await recordOutcomeAction(fd);
    setSaving(false);
    if (!res.ok) { setError(res.error ?? 'Could not record the outcome'); return; }
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <Button
        variant="outline"
        size={size}
        onClick={() => { setStatus(currentStatus); setOpen(true); }}
      >
        {isAlreadyTerminal ? 'Update outcome' : 'Mark outcome'}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Record outcome</DialogTitle>
            <DialogDescription>
              Outcome log is append-only — earlier entries stay on the record.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="contents">
            <DialogBody className="space-y-4">
              {/* Status */}
              <div>
                <Label htmlFor="status">Status</Label>
                <Select
                  id="status"
                  name="status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {OUTCOME_STATUSES.map((s) => (
                    <option key={s.code} value={s.code}>{s.label}</option>
                  ))}
                </Select>
              </div>

              {/* Date + Result R */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="outcomeDate">Date</Label>
                  <Input id="outcomeDate" name="outcomeDate" type="date" defaultValue={toDateInputValue(new Date())} />
                </div>
                <div>
                  <Label htmlFor="resultR" hint="optional">Result (R)</Label>
                  <Input id="resultR" name="resultR" inputMode="decimal" placeholder="e.g. +2.5 or -1" className="tnum" />
                </div>
              </div>

              {/* MAE / MFE — only meaningful when closing a trade */}
              {isClosing ? (
                <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-3">
                  <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Excursion stats (optional)
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="mae" hint="in R">
                        MAE
                        <span className="ml-1 font-normal text-muted-foreground normal-case tracking-normal">Max adverse</span>
                      </Label>
                      <Input
                        id="mae"
                        name="mae"
                        inputMode="decimal"
                        placeholder="e.g. -0.5"
                        className="tnum"
                      />
                      <p className="mt-1 text-2xs text-muted-foreground">
                        Worst point the trade went against you (negative R)
                      </p>
                    </div>
                    <div>
                      <Label htmlFor="mfe" hint="in R">
                        MFE
                        <span className="ml-1 font-normal text-muted-foreground normal-case tracking-normal">Max favorable</span>
                      </Label>
                      <Input
                        id="mfe"
                        name="mfe"
                        inputMode="decimal"
                        placeholder="e.g. +3.2"
                        className="tnum"
                      />
                      <p className="mt-1 text-2xs text-muted-foreground">
                        Best point the trade went in your favour (positive R)
                      </p>
                    </div>
                  </div>
                  <p className="text-2xs text-muted-foreground/70 leading-relaxed">
                    MAE/MFE in R = price move ÷ initial risk per share. Helps spot if you're exiting too early (high MFE vs result) or holding losers too long (high MAE vs result).
                  </p>
                </div>
              ) : null}

              <div>
                <Label htmlFor="notes" hint="optional">Notes</Label>
                <Textarea id="notes" name="notes" rows={2} placeholder="What actually happened?" />
              </div>

              {error ? <p className="text-2xs text-destructive">{error}</p> : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button
                type="submit"
                disabled={saving}
                className={cn(status === 'CLOSED_MANUALLY' && 'bg-muted text-foreground hover:bg-muted/80')}
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {status === 'CLOSED_MANUALLY' ? 'Close trade' : 'Record'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
