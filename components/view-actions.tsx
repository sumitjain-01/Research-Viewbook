'use client';

import Link from 'next/link';
import { useCurrentAnalyst } from './providers';
import { UpdateViewButton } from './view-editor';
import { RecordOutcomeButton } from './outcome-form';
import { Button } from '@/components/ui/button';

type ViewActionsProps = {
  viewId: string;
  viewAnalystId: string;
  currentStatus: string;
  ticker: string;
  reference: React.ComponentProps<typeof UpdateViewButton>['reference'];
  existing?: React.ComponentProps<typeof UpdateViewButton>['existing'];
};

export function ViewHeaderActions({ viewId, viewAnalystId, currentStatus, ticker, reference, existing }: ViewActionsProps) {
  const { current, ready } = useCurrentAnalyst();
  if (!ready) return null;

  const isOwner = current?.id === viewAnalystId;

  if (isOwner) {
    return (
      <>
        <RecordOutcomeButton viewId={viewId} currentStatus={currentStatus} size="sm" />
        {existing ? <UpdateViewButton reference={reference} label="Update this view" variant="default" size="sm" existing={existing} /> : null}
      </>
    );
  }

  return (
    <Button asChild size="sm">
      <Link href={`/instruments/${ticker}`}>Add my view</Link>
    </Button>
  );
}

export function OutcomePanelAction({ viewId, viewAnalystId, currentStatus }: { viewId: string; viewAnalystId: string; currentStatus: string }) {
  const { current, ready } = useCurrentAnalyst();
  if (!ready || current?.id !== viewAnalystId) return null;
  return <RecordOutcomeButton viewId={viewId} currentStatus={currentStatus} />;
}
