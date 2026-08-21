'use client';

import * as React from 'react';
import { ImagePlus, Loader2, Star, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { MAX_UPLOAD_BYTES, validateUpload } from '@/lib/validation';

export interface UploadedChart {
  fileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
}

/**
 * Chart capture for a view version.
 *
 * Supports the three things an analyst actually does with a TradingView chart:
 * paste from the clipboard, drag the file in, or pick it from disk.
 */
export function ChartUploader({
  charts,
  onChange,
  primaryIndex,
  onPrimaryChange,
}: {
  charts: UploadedChart[];
  onChange: (charts: UploadedChart[]) => void;
  primaryIndex: number;
  onPrimaryChange: (i: number) => void;
}) {
  const [dragging, setDragging] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const zoneRef = React.useRef<HTMLDivElement>(null);

  const upload = React.useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      setError(null);
      setBusy(true);
      const accepted: UploadedChart[] = [];
      for (const file of files) {
        const check = validateUpload({ type: file.type, size: file.size });
        if (!check.ok) {
          setError(check.error);
          continue;
        }
        const fd = new FormData();
        fd.append('file', file);
        try {
          const res = await fetch('/api/upload', { method: 'POST', body: fd });
          const json = await res.json();
          if (!res.ok) {
            setError(json?.error ?? 'Upload failed');
            continue;
          }
          accepted.push(json as UploadedChart);
        } catch {
          setError('Upload failed — check the server is running');
        }
      }
      if (accepted.length) onChange([...charts, ...accepted]);
      setBusy(false);
    },
    [charts, onChange],
  );

  // Clipboard paste works whenever the uploader is on screen and focus is not
  // inside another text field with image data.
  React.useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) {
        e.preventDefault();
        void upload(files);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [upload]);

  const remove = (i: number) => {
    const next = charts.filter((_, idx) => idx !== i);
    onChange(next);
    if (primaryIndex >= next.length) onPrimaryChange(Math.max(next.length - 1, 0));
  };

  return (
    <div>
      <div
        ref={zoneRef}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void upload(Array.from(e.dataTransfer.files));
        }}
        onClick={() => inputRef.current?.click()}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-6 text-center transition-colors',
          dragging ? 'border-ring bg-accent/60' : 'border-input hover:border-ring/60 hover:bg-accent/30',
        )}
      >
        {busy ? (
          <Loader2 className="mb-2 h-5 w-5 animate-spin text-muted-foreground" />
        ) : (
          <ImagePlus className="mb-2 h-5 w-5 text-muted-foreground" />
        )}
        <p className="text-xs font-medium">Paste or upload your TradingView chart</p>
        <p className="mt-1 text-2xs text-muted-foreground">
          Press ⌘V to paste from the clipboard, drag an image here, or click to browse · PNG, JPEG, WebP or GIF up to{' '}
          {MAX_UPLOAD_BYTES / 1024 / 1024} MB
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={(e) => {
            void upload(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </div>

      {error ? (
        <p className="mt-2 flex items-center gap-1 text-2xs text-destructive">
          <X className="h-3 w-3" /> {error}
        </p>
      ) : null}

      {charts.length ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {charts.map((c, i) => (
            <div key={c.filePath} className="group relative overflow-hidden rounded border border-border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.filePath} alt={c.fileName} className="h-24 w-full bg-muted object-cover" />
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-background/90 px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => onPrimaryChange(i)}
                  className={cn('flex items-center gap-1 text-2xs', i === primaryIndex ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
                  title="Mark as the primary chart"
                >
                  <Star className={cn('h-3 w-3', i === primaryIndex && 'fill-current')} />
                  {i === primaryIndex ? 'Primary' : 'Set primary'}
                </button>
                <button type="button" onClick={() => remove(i)} className="text-muted-foreground hover:text-destructive" title="Remove">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ChartUploaderTrigger({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick}>
      <ImagePlus className="h-3.5 w-3.5" /> Attach chart
    </Button>
  );
}
