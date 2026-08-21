'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { useCurrentAnalyst } from './providers';
import { getPendingViewNudges } from '@/lib/actions/views';
import { Panel, PanelHeader } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';

type Nudge = {
  instrumentId: string;
  ticker: string;
  name: string | null;
  analystNames: string[];
  latestViewId: string;
};

export function PendingViewNudges() {
  const { current, ready } = useCurrentAnalyst();
  const [nudges, setNudges] = React.useState<Nudge[]>([]);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    if (!ready || !current) {
      setLoaded(true);
      return;
    }
    getPendingViewNudges(current.id).then((data) => {
      setNudges(data);
      setLoaded(true);
    });
  }, [ready, current?.id]);

  if (!loaded || nudges.length === 0) return null;

  return (
    <Panel className="border-amber-200/60 bg-amber-50/60 dark:border-amber-900/40 dark:bg-amber-950/20">
      <PanelHeader
        title={
          <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
            <Bell className="h-3.5 w-3.5" />
            Your view is pending on {nudges.length} instrument{nudges.length > 1 ? 's' : ''}
          </span>
        }
        subtitle="Your teammates have filed views — weigh in when you're ready"
      />
      <div className="divide-y divide-border/40">
        {nudges.map((n) => (
          <div key={n.instrumentId} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <span className="font-mono text-xs font-semibold">{n.ticker}</span>
              {n.name && <span className="ml-2 truncate text-xs text-muted-foreground">{n.name}</span>}
              <p className="mt-0.5 text-2xs text-muted-foreground">
                {n.analystNames.join(', ')} {n.analystNames.length === 1 ? 'has' : 'have'} an open view
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button asChild variant="outline" size="xs">
                <Link href={`/views/${n.latestViewId}`}>See their view</Link>
              </Button>
              <Button asChild size="xs">
                <Link href={`/instruments/${n.ticker}`}>Add my view</Link>
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
