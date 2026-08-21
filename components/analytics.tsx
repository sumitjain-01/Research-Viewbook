'use client';

import * as React from 'react';
import {
  Bar, BarChart, Cell, CartesianGrid, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';
import { formatNumber, formatPct, outcomeStatus } from '@/lib/domain';
import type { PerformanceRow } from '@/lib/queries';

const AXIS = { fontSize: 10, fill: 'hsl(var(--muted-foreground))' };

/**
 * Category labels are analyst names, setup names and instrument tickers — all
 * user data of unpredictable length. Angle them whenever they would collide
 * rather than assuming a fixed count fits.
 */
function axisLayout(data: Array<{ name: string }>) {
  const longest = data.reduce((m, d) => Math.max(m, d.name.length), 0);
  const crowded = data.length > 4 || longest > 9;
  return crowded
    ? { angle: -30, textAnchor: 'end' as const, height: Math.min(40 + longest * 3, 84), interval: 0 }
    : { angle: 0, textAnchor: 'middle' as const, height: 24, interval: 0 };
}
const TOOLTIP = {
  contentStyle: {
    background: 'hsl(var(--popover))',
    border: '1px solid hsl(var(--border))',
    borderRadius: 6,
    fontSize: 11,
  },
};

const DIRECTION_COLOR: Record<string, string> = {
  BULLISH: 'hsl(var(--bull))',
  BEARISH: 'hsl(var(--bear))',
  NEUTRAL: 'hsl(var(--flat))',
};

const OUTCOME_COLOR: Record<string, string> = {
  ACTIVE: 'hsl(var(--muted-foreground))',
  TARGET_HIT: 'hsl(var(--bull))',
  STOP_HIT: 'hsl(var(--bear))',
  INVALIDATED: 'hsl(var(--flat))',
  EXPIRED: 'hsl(var(--border))',
  CLOSED_MANUALLY: 'hsl(var(--ring))',
};

export function CountBarChart({
  rows,
  height = 220,
  colorBy,
  label = 'Views',
}: {
  rows: PerformanceRow[];
  height?: number;
  colorBy?: 'direction' | 'none';
  label?: string;
}) {
  if (!rows.length) return <EmptyChart />;
  const data = rows.slice(0, 12).map((r) => ({ name: r.label, value: r.total, key: r.key }));
  return (
    <div style={{ height }} className="p-3">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: -18 }}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={{ stroke: 'hsl(var(--border))' }} {...axisLayout(data)} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip {...TOOLTIP} formatter={(v: number) => [v, label]} />
          <Bar dataKey="value" radius={[2, 2, 0, 0]} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.key} fill={colorBy === 'direction' ? DIRECTION_COLOR[d.key] ?? 'hsl(var(--ring))' : 'hsl(var(--ring))'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function OutcomePie({ rows, height = 220 }: { rows: PerformanceRow[]; height?: number }) {
  if (!rows.length) return <EmptyChart />;
  const data = rows.map((r) => ({ name: outcomeStatus(r.key).label, value: r.total, key: r.key }));
  return (
    <div style={{ height }} className="p-3">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie isAnimationActive={false} data={data} dataKey="value" nameKey="name" innerRadius="48%" outerRadius="78%" paddingAngle={1} stroke="hsl(var(--card))">
            {data.map((d) => (
              <Cell key={d.key} fill={OUTCOME_COLOR[d.key] ?? 'hsl(var(--ring))'} />
            ))}
          </Pie>
          <Tooltip {...TOOLTIP} />
          <Legend wrapperStyle={{ fontSize: 10 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AvgRBarChart({ rows, height = 220 }: { rows: PerformanceRow[]; height?: number }) {
  const data = rows.filter((r) => r.avgR != null).slice(0, 12).map((r) => ({ name: r.label, value: Number(r.avgR!.toFixed(2)), n: r.closed }));
  if (!data.length) return <EmptyChart message="No closed views with an R result yet." />;
  return (
    <div style={{ height }} className="p-3">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: -18 }}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={{ stroke: 'hsl(var(--border))' }} {...axisLayout(data)} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} />
          <Tooltip {...TOOLTIP} formatter={(v: number, _n, p) => [`${v > 0 ? '+' : ''}${v}R`, `avg over ${(p?.payload as { n: number })?.n ?? 0} closed`]} />
          <Bar dataKey="value" radius={[2, 2, 0, 0]} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.name} fill={d.value >= 0 ? 'hsl(var(--bull))' : 'hsl(var(--bear))'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function EmptyChart({ message = 'Not enough data yet.' }: { message?: string }) {
  return <div className="flex h-[180px] items-center justify-center text-xs text-muted-foreground">{message}</div>;
}

/**
 * Performance table. Sample size sits next to every rate on purpose — a 100%
 * win rate on two views is not a result, and the table says so.
 */
export function PerformanceTable({
  rows,
  dimensionLabel,
  minSample = 5,
}: {
  rows: PerformanceRow[];
  dimensionLabel: string;
  minSample?: number;
}) {
  if (!rows.length) {
    return <p className="px-4 py-6 text-center text-xs text-muted-foreground">No data for this dimension yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>{dimensionLabel}</th>
            <th className="text-right">Views</th>
            <th className="text-right">Closed</th>
            <th className="text-right">Target hit</th>
            <th className="text-right">Stop hit</th>
            <th className="text-right">Win rate</th>
            <th className="text-right">Avg R</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const counted = r.targetHit + r.stopHit + r.invalidated;
            const thin = counted < minSample;
            return (
              <tr key={r.key}>
                <td className="text-xs font-medium">{r.label}</td>
                <td className="tnum text-right text-xs">{r.total}</td>
                <td className="tnum text-right text-xs text-muted-foreground">{r.closed}</td>
                <td className="tnum text-right text-xs text-bull">{r.targetHit}</td>
                <td className="tnum text-right text-xs text-bear">{r.stopHit}</td>
                <td className={cn('tnum text-right text-xs', thin && 'text-muted-foreground')}>
                  {r.winRate != null ? formatPct(r.winRate) : '—'}
                  <span className="ml-1 text-2xs text-muted-foreground">n={counted}</span>
                </td>
                <td className={cn('tnum text-right text-xs', r.avgR != null && (r.avgR >= 0 ? 'text-bull' : 'text-bear'), thin && 'opacity-70')}>
                  {r.avgR != null ? `${r.avgR > 0 ? '+' : ''}${formatNumber(r.avgR)}R` : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-border px-3 py-2 text-2xs text-muted-foreground">
        Rates are computed over closed views with a decided outcome (target, stop or invalidated). Rows with fewer than{' '}
        {minSample} such views are shown dimmed — treat them as anecdotes, not evidence.
      </p>
    </div>
  );
}
