'use client';

import * as React from 'react';
import { Expand, ImageOff } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface ChartRef {
  id: string;
  fileName: string;
  filePath: string;
  isPrimary: boolean;
}

/** Chart thumbnail(s) with a lightbox. Charts belong to a version, forever. */
export function ChartViewer({
  charts,
  title,
  className,
  height = 'h-32',
}: {
  charts: ChartRef[];
  title?: string;
  className?: string;
  height?: string;
}) {
  const [openIndex, setOpenIndex] = React.useState<number | null>(null);

  if (!charts.length) {
    return (
      <div className={cn('flex items-center justify-center rounded border border-dashed border-border text-2xs text-muted-foreground', height, className)}>
        <ImageOff className="mr-1.5 h-3.5 w-3.5" /> No chart attached
      </div>
    );
  }

  const primary = charts.find((c) => c.isPrimary) ?? charts[0]!;
  const rest = charts.filter((c) => c.id !== primary.id);

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpenIndex(charts.indexOf(primary))}
        className={cn('group relative w-full overflow-hidden rounded border border-border bg-muted', height)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={primary.filePath} alt={primary.fileName} className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]" />
        <span className="absolute right-1.5 top-1.5 rounded bg-background/80 p-1 opacity-0 transition-opacity group-hover:opacity-100">
          <Expand className="h-3 w-3" />
        </span>
      </button>

      {rest.length ? (
        <div className="mt-1.5 flex gap-1.5">
          {rest.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setOpenIndex(charts.indexOf(c))}
              className="h-10 w-16 overflow-hidden rounded border border-border"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.filePath} alt={c.fileName} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      ) : null}

      <Dialog open={openIndex !== null} onOpenChange={(o) => !o && setOpenIndex(null)}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>{title ?? charts[openIndex ?? 0]?.fileName ?? 'Chart'}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            {openIndex !== null && charts[openIndex] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={charts[openIndex]!.filePath} alt={charts[openIndex]!.fileName} className="mx-auto max-h-[72vh] w-auto rounded border border-border" />
            ) : null}
            {charts.length > 1 ? (
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {charts.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setOpenIndex(i)}
                    className={cn('h-12 w-20 overflow-hidden rounded border', i === openIndex ? 'border-ring' : 'border-border opacity-70')}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.filePath} alt={c.fileName} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}
