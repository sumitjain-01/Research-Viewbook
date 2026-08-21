'use client';

import * as React from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/primitives';
import { DIRECTIONS, OUTCOME_STATUSES } from '@/lib/domain';

export interface FilterOptions {
  instruments: Array<{ id: string; ticker: string; name: string }>;
  assetTypes: Array<{ id: string; name: string }>;
  timeframes: Array<{ id: string; name: string }>;
  setupTags: Array<{ id: string; name: string }>;
  analysts?: Array<{ id: string; name: string }>;
}

/**
 * URL-driven filters. Keeping state in the query string means a filtered list is
 * shareable, and the same structure can later back saved/natural-language queries.
 */
export function FilterBar({ options, showAnalyst = false }: { options: FilterOptions; showAnalyst?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.push(`${pathname}?${next.toString()}`);
  };

  const get = (key: string) => params.get(key) ?? '';
  const activeCount = [...params.keys()].length;

  return (
    <div className="flex flex-wrap items-end gap-2 px-4 pb-3 md:px-6">
      {showAnalyst && options.analysts ? (
        <Field label="Analyst">
          <Select value={get('analystId')} onChange={(e) => set('analystId', e.target.value)} className="h-8 w-[150px] text-xs">
            <option value="">All analysts</option>
            {options.analysts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
        </Field>
      ) : null}

      <Field label="Status">
        <Select value={get('status')} onChange={(e) => set('status', e.target.value)} className="h-8 w-[130px] text-xs">
          <option value="">Any status</option>
          {OUTCOME_STATUSES.map((s) => (
            <option key={s.code} value={s.code}>{s.label}</option>
          ))}
        </Select>
      </Field>

      <Field label="Direction">
        <Select value={get('direction')} onChange={(e) => set('direction', e.target.value)} className="h-8 w-[110px] text-xs">
          <option value="">Any</option>
          {DIRECTIONS.map((d) => (
            <option key={d} value={d}>{d.charAt(0) + d.slice(1).toLowerCase()}</option>
          ))}
        </Select>
      </Field>

      <Field label="Instrument">
        <Select value={get('instrumentId')} onChange={(e) => set('instrumentId', e.target.value)} className="h-8 w-[140px] text-xs">
          <option value="">All instruments</option>
          {options.instruments.map((i) => (
            <option key={i.id} value={i.id}>{i.ticker}</option>
          ))}
        </Select>
      </Field>

      <Field label="Asset type">
        <Select value={get('assetTypeId')} onChange={(e) => set('assetTypeId', e.target.value)} className="h-8 w-[130px] text-xs">
          <option value="">All types</option>
          {options.assetTypes.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </Select>
      </Field>

      <Field label="Timeframe">
        <Select value={get('timeframeId')} onChange={(e) => set('timeframeId', e.target.value)} className="h-8 w-[130px] text-xs">
          <option value="">All timeframes</option>
          {options.timeframes.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </Select>
      </Field>

      <Field label="Setup">
        <Select value={get('setupTagId')} onChange={(e) => set('setupTagId', e.target.value)} className="h-8 w-[150px] text-xs">
          <option value="">All setups</option>
          {options.setupTags.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </Select>
      </Field>

      <Field label="From">
        <Input type="date" value={get('from')} onChange={(e) => set('from', e.target.value)} className="h-8 w-[140px] text-xs" />
      </Field>
      <Field label="To">
        <Input type="date" value={get('to')} onChange={(e) => set('to', e.target.value)} className="h-8 w-[140px] text-xs" />
      </Field>

      {activeCount > 0 ? (
        <Button variant="ghost" size="sm" onClick={() => router.push(pathname)}>
          <X className="h-3.5 w-3.5" /> Clear
        </Button>
      ) : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label-xs mb-1 block">{label}</span>
      {children}
    </label>
  );
}
