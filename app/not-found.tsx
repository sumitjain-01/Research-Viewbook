import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <p className="font-mono text-2xs uppercase tracking-widest text-muted-foreground">404</p>
      <h1 className="mt-2 text-lg font-semibold">That record does not exist</h1>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">
        The instrument, discussion or view you followed is not in the research database. It may never have existed, or
        the link may be stale.
      </p>
      <div className="mt-5 flex gap-2">
        <Button asChild size="sm"><Link href="/">Back to dashboard</Link></Button>
        <Button asChild variant="outline" size="sm"><Link href="/instruments">Browse instruments</Link></Button>
      </div>
    </div>
  );
}
