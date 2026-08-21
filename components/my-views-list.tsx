'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { ViewRow, type ViewCardData } from '@/components/view-cards';
import { EmptyState } from '@/components/ui/primitives';
import { useCurrentAnalyst } from '@/components/providers';

/**
 * Scopes the server-filtered list to the current analyst unless an explicit
 * analyst filter is set. Once real auth exists this collapses into the server query.
 */
export function MyViewsList({ views }: { views: ViewCardData[] }) {
  const { current, ready } = useCurrentAnalyst();
  const params = useSearchParams();
  const explicitAnalyst = params.get('analystId');

  const rows = React.useMemo(() => {
    if (explicitAnalyst) return views;
    if (!current) return views;
    return views.filter((v) => v.analystId === current.id);
  }, [views, current, explicitAnalyst]);

  if (!ready) return <div className="p-6 text-xs text-muted-foreground">Loading…</div>;

  if (rows.length === 0) {
    return (
      <EmptyState
        title="You haven't added any views yet."
        description={
          current
            ? `Nothing filed by ${current.name} matches. Switch analyst in the top bar, or file a view with Add View.`
            : 'Select a current analyst in the top bar.'
        }
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>Ticker</th>
            <th>Direction</th>
            <th>Timeframe</th>
            <th>Status</th>
            <th className="text-right">Entry</th>
            <th className="text-right">Stop</th>
            <th className="text-right">Target</th>
            <th className="text-right">R:R</th>
            <th>Thesis</th>
            <th>Updated</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <ViewRow key={v.id} view={v} />
          ))}
        </tbody>
      </table>
      <p className="border-t border-border px-3 py-2 text-2xs text-muted-foreground">
        Showing {rows.length} view{rows.length === 1 ? '' : 's'}
        {!explicitAnalyst && current ? ` filed by ${current.name}` : ''}.
      </p>
    </div>
  );
}
