'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Loader2, ArrowRight } from 'lucide-react';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Input, Label, Select, Textarea, FieldError } from '@/components/ui/primitives';
import { DirectionBadge, Badge } from '@/components/ui/badges';
import { ChartUploader, type UploadedChart } from '@/components/chart-uploader';
import { useCurrentAnalyst } from '@/components/providers';
import { createViewAction, updateViewAction } from '@/lib/actions/views';
import { DIRECTIONS, computeRiskReward, formatNumber, formatPrice } from '@/lib/domain';
import { cn, toDateInputValue } from '@/lib/utils';

export interface ViewEditorReference {
  instruments: Array<{ id: string; ticker: string; name: string; currency: string; assetType: string; yahooTicker?: string | null }>;
  timeframes: Array<{ id: string; name: string }>;
  setupTags: Array<{ id: string; name: string; category: string }>;
  strategies?: Array<{ id: string; analystId: string; name: string }>;
}

export interface ExistingView {
  id: string;
  instrumentId: string;
  ticker: string;
  analystId: string;
  analystName: string;
  strategyId?: string | null;
  version: {
    versionNumber: number;
    direction: string;
    timeframeId: string;
    conviction: number | null;
    entry: number | null;
    stopLoss: number | null;
    stopLossType: string | null;
    stopLossTimeframeId: string | null;
    target: number | null;
    thesis: string;
    notes: string | null;
    setupTagIds: string[];
  } | null;
}

/**
 * Client-side mirror of the server schema. The server re-validates everything —
 * this copy exists so the analyst sees errors before a round-trip.
 */
const numeric = (v: string) => {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

const formSchema = z.object({
  instrumentId: z.string(),
  instrumentQuery: z.string().optional(),
  discussionId: z.string(),
  newDiscussionTitle: z.string().optional(),
  discussionDate: z.string().optional(),
  direction: z.enum(DIRECTIONS),
  timeframeId: z.string().min(1, 'Choose a timeframe'),
  conviction: z.string(),
  entry: z.string(),
  stopLoss: z.string(),
  stopLossType: z.string().default('TOUCH'),
  stopLossTimeframeId: z.string().optional(),
  target: z.string(),
  thesis: z.string().trim().min(10, 'Thesis must be at least 10 characters'),
  notes: z.string().optional(),
  setupTagIds: z.array(z.string()),
})
  .superRefine((val, ctx) => {
    if (!val.instrumentId && (!val.instrumentQuery || !val.instrumentQuery.trim())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['instrumentId'], message: 'Type an instrument name or ticker' });
    }
  })
  // Mirrors lib/validation.ts so level mistakes surface before a round-trip.
  // The server re-runs the same rules and remains the authority.
  .superRefine((val, ctx) => {
    const entry = numeric(val.entry);
    const stop = numeric(val.stopLoss);
    const target = numeric(val.target);
    if (entry == null) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['entry'], message: 'Entry price is required' });
    if (stop == null) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['stopLoss'], message: 'Stop loss is required' });
    if (target == null) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['target'], message: 'Target is required' });
    if (entry == null) return;
    if (val.direction === 'BULLISH') {
      if (stop != null && stop >= entry) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['stopLoss'], message: 'For a bullish view the stop is normally below entry' });
      }
      if (target != null && target <= entry) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['target'], message: 'For a bullish view the target is normally above entry' });
      }
    }
    if (val.direction === 'BEARISH') {
      if (stop != null && stop <= entry) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['stopLoss'], message: 'For a bearish view the stop is normally above entry' });
      }
      if (target != null && target >= entry) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['target'], message: 'For a bearish view the target is normally below entry' });
      }
    }
  });

type FormValues = z.infer<typeof formSchema>;

interface ViewEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reference: ViewEditorReference;
  existing?: ExistingView | null;
  lockedInstrumentId?: string;
  defaultDiscussionId?: string;
  onSaved?: () => void;
}

/**
 * Dialog shell. The form itself is a separate component mounted only while the
 * dialog is open, so react-hook-form initialises with the existing version's
 * values already in hand rather than having to reset into fields that have not
 * mounted yet.
 */
export function ViewEditor(props: ViewEditorProps) {
  const { open, onOpenChange, existing } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        {open ? <ViewEditorForm key={existing?.id ?? 'new'} {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ViewEditorForm({
  onOpenChange,
  reference,
  existing,
  lockedInstrumentId,
  defaultDiscussionId,
  onSaved,
}: ViewEditorProps) {
  const router = useRouter();
  const { current } = useCurrentAnalyst();
  const isUpdate = Boolean(existing);

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [charts, setCharts] = React.useState<UploadedChart[]>([]);
  const [primaryIndex, setPrimaryIndex] = React.useState(0);
  const [discussions, setDiscussions] = React.useState<Array<{ id: string; title: string; discussionDate: string }>>([]);
  const [analystId, setAnalystId] = React.useState<string>('');
  const [strategyId, setStrategyId] = React.useState<string>(existing?.strategyId ?? '');
  const [yahooInstrument, setYahooInstrument] = React.useState<{ yahooTicker: string; currency: string } | null>(null);
  const [isMarketEntry, setIsMarketEntry] = React.useState(false);

  const lockedInstrument = lockedInstrumentId ? reference.instruments.find((i) => i.id === lockedInstrumentId) : null;

  const defaults: FormValues = React.useMemo(
    () => ({
      instrumentId: existing?.instrumentId ?? lockedInstrumentId ?? '',
      instrumentQuery: lockedInstrument ? `${lockedInstrument.ticker} — ${lockedInstrument.name}` : '',
      discussionId: defaultDiscussionId ?? '',
      newDiscussionTitle: '',
      discussionDate: toDateInputValue(new Date()),
      direction: (existing?.version?.direction as (typeof DIRECTIONS)[number]) ?? 'BULLISH',
      timeframeId: existing?.version?.timeframeId ?? reference.timeframes[0]?.id ?? '',
      conviction: existing?.version?.conviction != null ? String(existing.version.conviction) : '',
      entry: existing?.version?.entry != null ? String(existing.version.entry) : '',
      stopLoss: existing?.version?.stopLoss != null ? String(existing.version.stopLoss) : '',
      stopLossType: existing?.version?.stopLossType ?? 'TOUCH',
      stopLossTimeframeId: existing?.version?.stopLossTimeframeId ?? '',
      target: existing?.version?.target != null ? String(existing.version.target) : '',
      thesis: existing?.version?.thesis ?? '',
      notes: existing?.version?.notes ?? '',
      setupTagIds: existing?.version?.setupTagIds ?? [],
    }),
    [existing, lockedInstrumentId, defaultDiscussionId, reference.timeframes],
  );

  const {
    register, handleSubmit, control, watch, setValue,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: defaults });

  // Always use the logged-in analyst — no dropdown, no impersonation.
  React.useEffect(() => {
    setAnalystId(existing?.analystId ?? current?.id ?? '');
  }, [existing, current]);

  const instrumentId = watch('instrumentId');
  const direction = watch('direction');
  const entry = watch('entry');
  const stopLoss = watch('stopLoss');
  const target = watch('target');
  const discussionId = watch('discussionId');
  const setupTagIds = watch('setupTagIds');

  const instrument = reference.instruments.find((i) => i.id === instrumentId);

  // Load the instrument's discussions so a view can be attached to the meeting
  // that is actually happening.
  React.useEffect(() => {
    if (!instrumentId || isUpdate) return;
    let cancelled = false;
    fetch(`/api/discussions?instrumentId=${instrumentId}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (!cancelled) setDiscussions(d);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [instrumentId, isUpdate]);

  const rr = computeRiskReward({
    direction,
    entry: numeric(entry),
    stopLoss: numeric(stopLoss),
    target: numeric(target),
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    if (!analystId) {
      setServerError('Select which analyst is filing this view');
      return;
    }
    if (!charts.length) {
      setServerError('Upload at least one chart before saving');
      return;
    }
    setSaving(true);

    const fd = new FormData();
    fd.set('analystId', analystId);
    fd.set('direction', values.direction);
    fd.set('timeframeId', values.timeframeId);
    fd.set('conviction', values.conviction);
    fd.set('entry', values.entry);
    fd.set('stopLoss', values.stopLoss);
    fd.set('stopLossType', values.stopLossType ?? 'TOUCH');
    fd.set('stopLossTimeframeId', values.stopLossTimeframeId ?? '');
    fd.set('target', values.target);
    fd.set('thesis', values.thesis);
    fd.set('notes', values.notes ?? '');
    for (const t of values.setupTagIds) fd.append('setupTagIds', t);
    fd.set('strategyId', strategyId);
    if (yahooInstrument) {
      fd.set('instrumentYahooTicker', yahooInstrument.yahooTicker);
      fd.set('instrumentCurrency', yahooInstrument.currency);
    }
    if (isMarketEntry) fd.set('isMarketEntry', '1');
    if (charts.length) {
      fd.set('charts', JSON.stringify(charts));
      fd.set('primaryChartIndex', String(primaryIndex));
    }

    let result;
    if (isUpdate && existing) {
      fd.set('viewId', existing.id);
      result = await updateViewAction(fd);
    } else {
      fd.set('instrumentId', values.instrumentId || '');
      fd.set('instrumentQuery', values.instrumentQuery?.trim() ?? '');
      fd.set('discussionId', values.discussionId || 'NEW');
      fd.set('newDiscussionTitle', values.newDiscussionTitle ?? '');
      fd.set('discussionDate', values.discussionDate ?? '');
      result = await createViewAction(fd);
    }

    setSaving(false);
    if (!result.ok) {
      const first = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : undefined;
      setServerError(first ?? result.error ?? 'Could not save the view');
      return;
    }
    onOpenChange(false);
    onSaved?.();
    router.refresh();
    if (result.viewId && !isUpdate) router.push(`/views/${result.viewId}`);
  });

  const tagsByCategory = React.useMemo(() => {
    const map = new Map<string, typeof reference.setupTags>();
    for (const t of reference.setupTags) {
      if (!map.has(t.category)) map.set(t.category, []);
      map.get(t.category)!.push(t);
    }
    return [...map.entries()];
  }, [reference.setupTags]);

  const prev = existing?.version;

  return (
    <>
      <DialogHeader>
      <DialogTitle>
        {isUpdate ? `Update view — ${existing?.ticker}` : 'Add view'}
      </DialogTitle>
      <DialogDescription>
        {isUpdate
          ? `Saving creates version ${(prev?.versionNumber ?? 0) + 1}. Version ${prev?.versionNumber ?? 1} stays on the record exactly as it was filed.`
          : 'Direction, timeframe and thesis are required. Entry, stop and target are optional — a research-only view is a first-class record.'}
      </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="contents">
      <DialogBody className="space-y-4">
        {/* Instrument + discussion */}
        {!isUpdate ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="instrumentQuery">Instrument</Label>
              <InstrumentCombobox
                instruments={reference.instruments}
                value={instrumentId}
                query={watch('instrumentQuery') ?? ''}
                onSelect={(id) => { setValue('instrumentId', id, { shouldValidate: true }); setYahooInstrument(null); }}
                onQueryChange={(q) => setValue('instrumentQuery', q)}
                onYahooSelect={(result) => {
                  setValue('instrumentId', '', { shouldValidate: false });
                  setValue('instrumentQuery', `${result.ticker} — ${result.name}`);
                  setYahooInstrument({ yahooTicker: result.yahooTicker, currency: result.currency });
                }}
                disabled={Boolean(lockedInstrumentId)}
              />
              <input type="hidden" {...register('instrumentId')} />
              {!instrumentId && watch('instrumentQuery')?.trim() ? (
                <p className="mt-1 text-2xs text-amber-600 dark:text-amber-400">
                  New instrument — will be created as "{watch('instrumentQuery')?.trim().toUpperCase()}" when you save.
                </p>
              ) : null}
              <FieldError message={errors.instrumentId?.message} />
            </div>
            <div>
              <Label htmlFor="discussionId" hint="attach to a meeting">Discussion</Label>
              <Select id="discussionId" {...register('discussionId')}>
                <option value="">➕ Start a new discussion</option>
                {discussions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {new Date(d.discussionDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} — {d.title}
                  </option>
                ))}
              </Select>
            </div>
            {!discussionId ? (
              <>
                <div>
                  <Label htmlFor="newDiscussionTitle" hint="optional">New discussion title</Label>
                  <Input
                    id="newDiscussionTitle"
                    placeholder={instrument ? `${instrument.name} — research discussion` : 'Discussion title'}
                    {...register('newDiscussionTitle')}
                  />
                </div>
                <div>
                  <Label htmlFor="discussionDate">Discussion date</Label>
                  <Input id="discussionDate" type="date" {...register('discussionDate')} />
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        {/* Who is filing — locked to logged-in user */}
        <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            {current?.name?.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() ?? '?'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-none">{current?.name ?? 'Unknown'}</p>
            <p className="mt-0.5 text-2xs text-muted-foreground">{current?.title ?? current?.role ?? 'Analyst'} · filing as yourself</p>
          </div>
          {/* Strategy pill */}
          {(() => {
            const myStrategies = (reference.strategies ?? []).filter((s) => s.analystId === analystId);
            if (myStrategies.length === 0) return null;
            return (
              <div className="shrink-0">
                <Select
                  value={strategyId}
                  onChange={(e) => setStrategyId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">No strategy</option>
                  {myStrategies.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </div>
            );
          })()}
        </div>

        {/* Direction + Timeframe */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Direction</Label>
            <Controller
              control={control}
              name="direction"
              render={({ field }) => (
                <div className="flex gap-1">
                  {DIRECTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => field.onChange(d)}
                      className={cn(
                        'flex h-9 flex-1 items-center justify-center rounded-md border text-xs font-medium transition-colors',
                        field.value === d
                          ? d === 'BULLISH'
                            ? 'border-bull bg-bull/10 text-bull'
                            : d === 'BEARISH'
                              ? 'border-bear bg-bear/10 text-bear'
                              : 'border-flat bg-flat/10 text-flat'
                          : 'border-input text-muted-foreground hover:bg-accent',
                      )}
                    >
                      {d.charAt(0) + d.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              )}
            />
          </div>
          <div>
            <Label htmlFor="timeframeId">Timeframe</Label>
            <Select id="timeframeId" {...register('timeframeId')}>
              {reference.timeframes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            <FieldError message={errors.timeframeId?.message} />
          </div>
        </div>

        {/* Conviction row */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="conviction">Conviction</Label>
            <Select id="conviction" {...register('conviction', { validate: (v) => (v && v !== '') || 'Conviction is required' })}>
              <option value="">Select…</option>
              {[1, 2, 3, 4, 5].map((c) => (
                <option key={c} value={c}>{c} / 5</option>
              ))}
            </Select>
            <FieldError message={errors.conviction?.message} />
          </div>
        </div>

        {/* Levels */}
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="label-xs">Trade levels</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <Label htmlFor="entry">Entry / trigger</Label>
              <div className="flex gap-1">
                <Input id="entry" inputMode="decimal" placeholder="—" className="tnum" {...register('entry')} />
                <CmpButton
                  yahooTicker={instrument?.yahooTicker ?? (instrument?.ticker ? YAHOO_TICKER_MAP[instrument.ticker] : null) ?? yahooInstrument?.yahooTicker ?? null}
                  onPrice={(p) => { setValue('entry', String(p), { shouldValidate: true }); setIsMarketEntry(true); }}
                />
              </div>
              {!isUpdate && (
                <label className="mt-1 flex cursor-pointer items-center gap-1.5 text-2xs text-muted-foreground">
                  <input type="checkbox" checked={isMarketEntry} onChange={(e) => setIsMarketEntry(e.target.checked)} className="h-3 w-3" />
                  Already at entry (mark Active immediately)
                </label>
              )}
            </div>

            {/* Stop loss — level + type + timeframe grouped */}
            <div className="sm:col-span-1">
              <Label htmlFor="stopLoss">Stop loss</Label>
              <Input id="stopLoss" inputMode="decimal" placeholder="—" className="tnum" {...register('stopLoss')} />
              <FieldError message={errors.stopLoss?.message} />
              {/* SL type toggle + SL timeframe — shown when a stop is entered */}
              <div className="mt-1.5 flex gap-1.5">
                <Controller
                  control={control}
                  name="stopLossType"
                  render={({ field }) => (
                    <>
                      {(['TOUCH', 'CLOSING'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => field.onChange(t)}
                          className={cn(
                            'flex-1 rounded border px-1.5 py-1 text-2xs font-semibold transition-colors',
                            field.value === t
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border text-muted-foreground hover:bg-accent/40',
                          )}
                          title={t === 'TOUCH' ? 'Exit as soon as price touches the level' : 'Exit only on a candle close beyond the level'}
                        >
                          {t === 'TOUCH' ? 'Touch' : 'Close'}
                        </button>
                      ))}
                    </>
                  )}
                />
              </div>
              {/* SL timeframe — only matters for closing-basis stops */}
              <div className="mt-1.5">
                <Select
                  className="text-2xs"
                  {...register('stopLossTimeframeId')}
                  title="Timeframe on which the close is evaluated"
                >
                  <option value="">Same as trade TF</option>
                  {reference.timeframes.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} close</option>
                  ))}
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="target">Target</Label>
              <Input id="target" inputMode="decimal" placeholder="—" className="tnum" {...register('target')} />
              <FieldError message={errors.target?.message} />
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded border border-border bg-muted/40 px-3 py-2 text-2xs">
            {rr ? (
              <>
                <span className="text-muted-foreground">
                  Risk <span className="tnum text-foreground">{formatPrice(rr.risk, instrument?.currency)}</span>
                </span>
                <span className="text-muted-foreground">
                  Reward <span className="tnum text-foreground">{formatPrice(rr.reward, instrument?.currency)}</span>
                </span>
                <span className="text-muted-foreground">
                  R:R <span className="tnum font-semibold text-foreground">{formatNumber(rr.ratio)}</span>
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">
                R:R appears once entry, stop and target form a valid {direction.toLowerCase()} setup.
              </span>
            )}
          </div>
        </div>

        {/* Thesis */}
        <div>
          <Label htmlFor="thesis" hint="required — this is the research record">Thesis</Label>
          <Textarea
            id="thesis"
            rows={5}
            placeholder="Why do you hold this view? What confirms it, and what would invalidate it?"
            {...register('thesis')}
          />
          <FieldError message={errors.thesis?.message} />
        </div>

        {/* Setup tags */}
        <div>
          <Label>Setup tags</Label>
          <div className="space-y-2">
            {tagsByCategory.map(([category, tags]) => (
              <div key={category}>
                <div className="label-xs mb-1">{category}</div>
                <div className="flex flex-wrap gap-1">
                  {tags.map((t) => {
                    const on = setupTagIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setValue(
                            'setupTagIds',
                            on ? setupTagIds.filter((id) => id !== t.id) : [...setupTagIds, t.id],
                            { shouldDirty: true },
                          )
                        }
                        className={cn(
                          'rounded border px-1.5 py-0.5 text-2xs transition-colors',
                          on ? 'border-foreground/40 bg-foreground/10 text-foreground' : 'border-border text-muted-foreground hover:bg-accent',
                        )}
                      >
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Chart */}
        <div>
          <Label>Chart</Label>
          <ChartUploader charts={charts} onChange={setCharts} primaryIndex={primaryIndex} onPrimaryChange={setPrimaryIndex} />
        </div>

        <div>
          <Label htmlFor="notes" hint="optional">Notes</Label>
          <Textarea id="notes" rows={2} placeholder="Anything the desk should know that is not part of the thesis" {...register('notes')} />
        </div>

        {/* Before / after */}
        {isUpdate && prev ? (
          <div className="rounded-md border border-border bg-muted/30 p-3">
            <div className="label-xs mb-2">Previous → updated</div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <DirectionBadge direction={prev.direction} />
                <span className="tnum text-muted-foreground">
                  {prev.entry ?? '—'} / {prev.stopLoss ?? '—'} / {prev.target ?? '—'}
                </span>
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              <div className="flex items-center gap-1.5">
                <DirectionBadge direction={direction} />
                <span className="tnum">
                  {entry || '—'} / {stopLoss || '—'} / {target || '—'}
                </span>
              </div>
              <Badge variant="outline">v{prev.versionNumber} → v{prev.versionNumber + 1}</Badge>
            </div>
          </div>
        ) : null}

      </DialogBody>

      {/* Errors live in the footer, which never scrolls out of view. */}
      <DialogFooter className="sm:items-center sm:justify-between">
        <p className={cn('min-w-0 text-xs text-destructive', !serverError && 'invisible')}>
          {serverError ?? '—'}
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {isUpdate ? `Save as v${(prev?.versionNumber ?? 0) + 1}` : 'File view'}
          </Button>
        </div>
      </DialogFooter>
      </form>
    </>
  );
}

type YahooResult = { ticker: string; name: string; yahooTicker: string; type: string; exchange: string; currency: string };

function InstrumentCombobox({
  instruments,
  value,
  query,
  onSelect,
  onQueryChange,
  onYahooSelect,
  disabled,
}: {
  instruments: ViewEditorReference['instruments'];
  value: string;
  query: string;
  onSelect: (id: string) => void;
  onQueryChange: (q: string) => void;
  onYahooSelect: (result: YahooResult) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [yahooResults, setYahooResults] = React.useState<YahooResult[]>([]);
  const [yahooLoading, setYahooLoading] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const q = query.toLowerCase().trim();
  const localFiltered = q
    ? instruments.filter((i) => i.ticker.toLowerCase().includes(q) || i.name.toLowerCase().includes(q))
    : instruments;

  // Debounced Yahoo search when local results are few
  React.useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (q.length < 2) { setYahooResults([]); return; }
    debounceRef.current = setTimeout(async () => {
      setYahooLoading(true);
      try {
        const res = await fetch(`/api/yahoo-search?q=${encodeURIComponent(q)}`);
        const data: Array<{ symbol: string; name: string; type: string; exchange: string }> = await res.json();
        // Deduplicate against local instruments
        const localTickers = new Set(instruments.map((i) => i.yahooTicker).filter(Boolean));
        setYahooResults(
          data
            .filter((r) => !localTickers.has(r.symbol))
            .map((r) => ({
              ticker: r.symbol.replace(/\.(NS|BO|L|AX|TO)$/, ''),
              name: r.name,
              yahooTicker: r.symbol,
              type: r.type,
              exchange: r.exchange,
              currency: r.exchange?.includes('NS') || r.exchange?.includes('BO') ? 'INR' : 'USD',
            })),
        );
      } catch { setYahooResults([]); }
      finally { setYahooLoading(false); }
    }, 400);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [q]);

  const typeLabel: Record<string, string> = {
    EQUITY: 'Stock', INDEX: 'Index', ETF: 'ETF', FUTURE: 'Futures',
    CURRENCY: 'FX', CRYPTOCURRENCY: 'Crypto', MUTUALFUND: 'MF',
  };

  return (
    <div ref={ref} className="relative">
      <Input
        id="instrumentQuery"
        value={query}
        onChange={(e) => {
          onQueryChange(e.target.value);
          onSelect('');
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Type a ticker or name — e.g. GOLD, NIFTY, RELIANCE"
        disabled={disabled}
        className="font-mono"
        autoComplete="off"
      />
      {open && !disabled && q ? (
        <div className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-popover shadow-lg">
          {/* Local instruments from DB */}
          {localFiltered.slice(0, 8).map((i) => (
            <button
              key={i.id}
              type="button"
              onClick={() => { onSelect(i.id); onQueryChange(`${i.ticker} — ${i.name}`); setOpen(false); }}
              className={cn('flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-accent', value === i.id && 'bg-accent')}
            >
              <span className="w-24 shrink-0 font-mono font-semibold">{i.ticker}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{i.name}</span>
              <span className="shrink-0 rounded bg-muted px-1 py-0.5 text-2xs text-muted-foreground">{i.assetType}</span>
            </button>
          ))}

          {/* Divider + Yahoo results */}
          {(yahooResults.length > 0 || yahooLoading) ? (
            <>
              <div className="flex items-center gap-2 border-t border-border/60 px-3 py-1">
                <span className="text-2xs font-semibold text-muted-foreground/60 uppercase tracking-wider">Yahoo Finance</span>
                {yahooLoading ? <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" /> : null}
              </div>
              {yahooResults.map((r) => (
                <button
                  key={r.yahooTicker}
                  type="button"
                  onClick={() => { onYahooSelect(r); setOpen(false); }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-accent"
                >
                  <span className="w-24 shrink-0 font-mono font-semibold text-primary">{r.ticker}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.name}</span>
                  <span className="shrink-0 rounded bg-primary/10 px-1 py-0.5 text-2xs text-primary">{typeLabel[r.type] ?? r.type}</span>
                </button>
              ))}
            </>
          ) : localFiltered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-muted-foreground">
              {yahooLoading
                ? 'Searching Yahoo Finance…'
                : <><strong className="text-foreground">{query.trim().toUpperCase()}</strong> not found locally — searching Yahoo Finance…</>}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function QuickAddViewButton({
  reference,
  lockedInstrumentId,
  defaultDiscussionId,
  label = 'Add View',
  variant = 'default',
  size = 'sm',
  className,
}: {
  reference: ViewEditorReference;
  lockedInstrumentId?: string;
  defaultDiscussionId?: string;
  label?: string;
  variant?: 'default' | 'outline' | 'secondary' | 'ghost';
  size?: 'sm' | 'default' | 'xs';
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)} className={className}>
        <Plus className="h-3.5 w-3.5" />
        {label}
      </Button>
      <ViewEditor
        open={open}
        onOpenChange={setOpen}
        reference={reference}
        lockedInstrumentId={lockedInstrumentId}
        defaultDiscussionId={defaultDiscussionId}
      />
    </>
  );
}

export function UpdateViewButton({
  reference,
  existing,
  label = 'Update My View',
  variant = 'outline',
  size = 'xs',
}: {
  reference: ViewEditorReference;
  existing: ExistingView;
  label?: string;
  variant?: 'default' | 'outline' | 'secondary' | 'ghost';
  size?: 'sm' | 'default' | 'xs';
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <ViewEditor open={open} onOpenChange={setOpen} reference={reference} existing={existing} />
    </>
  );
}

const YAHOO_TICKER_MAP: Record<string, string> = {
  BANKNIFTY: '^NSEBANK', BTC: 'BTC-USD', COPPER: 'HG=F', CRUDE: 'CL=F',
  EURUSD: 'EURUSD=X', GOLD: 'GC=F', HDFCBANK: 'HDFCBANK.NS', ICICIBANK: 'ICICIBANK.NS',
  INFY: 'INFY.NS', NDX: '^NDX', NIFTY: '^NSEI', RELIANCE: 'RELIANCE.NS',
  SILVER: 'SI=F', SPX: '^GSPC', TCS: 'TCS.NS', USDINR: 'USDINR=X', ZEEL: 'ZEEL.BO',
};

function CmpButton({ yahooTicker, onPrice }: { yahooTicker: string | null | undefined; onPrice: (p: number) => void }) {
  const [loading, setLoading] = React.useState(false);
  if (!yahooTicker) return null;
  const fetchCmp = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/prices?tickers=${encodeURIComponent(yahooTicker)}`);
      const data = await res.json();
      const price = data[yahooTicker]?.price;
      if (price) onPrice(price);
    } catch { }
    setLoading(false);
  };
  return (
    <Button type="button" variant="outline" size="xs" onClick={fetchCmp} disabled={loading} className="shrink-0 self-end mb-px h-8 px-2 text-2xs">
      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : 'CMP'}
    </Button>
  );
}
