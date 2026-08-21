'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Logged server-side by Next; kept out of the UI so internals never leak.
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <p className="font-mono text-2xs uppercase tracking-widest text-muted-foreground">Error</p>
      <h1 className="mt-2 text-lg font-semibold">Something went wrong loading this page</h1>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">
        No research data was changed. Try again, and if it persists check the server logs.
      </p>
      <div className="mt-5 flex gap-2">
        <Button size="sm" onClick={reset}>Try again</Button>
      </div>
    </div>
  );
}
