import * as React from 'react';
import { cn } from '@/lib/utils';
import { DIRECTION_LABEL, outcomeStatus, type Direction } from '@/lib/domain';

export function Badge({
  className,
  variant = 'default',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'default' | 'outline' | 'muted' | 'bull' | 'bear' | 'flat' | 'info';
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-semibold leading-none transition-colors',
        variant === 'default' && 'border-border/60 bg-secondary text-secondary-foreground',
        variant === 'outline' && 'border-border bg-transparent text-muted-foreground',
        variant === 'muted' && 'border-transparent bg-muted/80 text-muted-foreground',
        variant === 'bull' && 'border-bull/25 bg-bull/10 text-bull',
        variant === 'bear' && 'border-bear/25 bg-bear/10 text-bear',
        variant === 'flat' && 'border-flat/25 bg-flat/10 text-flat',
        variant === 'info' && 'border-primary/20 bg-primary/8 text-primary',
        className,
      )}
      {...props}
    />
  );
}

const DIRECTION_VARIANT: Record<string, 'bull' | 'bear' | 'flat'> = {
  BULLISH: 'bull',
  BEARISH: 'bear',
  NEUTRAL: 'flat',
};

export function DirectionBadge({
  direction,
  size = 'sm',
  className,
}: {
  direction: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const variant = DIRECTION_VARIANT[direction] ?? 'flat';
  const label = DIRECTION_LABEL[direction as Direction] ?? direction;
  return (
    <Badge
      variant={variant}
      className={cn(
        'uppercase tracking-wide',
        size === 'md' && 'px-2 py-1 text-xs',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'inline-block h-1.5 w-1.5 rounded-full',
          variant === 'bull' && 'bg-bull',
          variant === 'bear' && 'bg-bear',
          variant === 'flat' && 'bg-flat',
        )}
      />
      {label}
    </Badge>
  );
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const meta = outcomeStatus(status);
  const variant =
    meta.tone === 'bull' ? 'bull' : meta.tone === 'bear' ? 'bear' : meta.tone === 'warn' ? 'flat' : meta.tone === 'info' ? 'info' : 'muted';
  return (
    <Badge variant={variant} className={cn('uppercase tracking-wide', className)}>
      {meta.label}
    </Badge>
  );
}

export function ConvictionMeter({ value, className }: { value?: number | null; className?: string }) {
  if (value == null) return <span className="text-xs text-muted-foreground">Not stated</span>;
  return (
    <span className={cn('inline-flex items-center gap-1', className)} title={`Conviction ${value} of 5`}>
      <span className="flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className={cn('h-3 w-1 rounded-sm', i <= value ? 'bg-foreground/70' : 'bg-border')}
          />
        ))}
      </span>
      <span className="tnum text-xs text-muted-foreground">{value}/5</span>
    </span>
  );
}

export function Avatar({
  name,
  color,
  size = 'md',
  className,
}: {
  name: string;
  color?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        size === 'sm' && 'h-5 w-5 text-[9px]',
        size === 'md' && 'h-7 w-7 text-2xs',
        size === 'lg' && 'h-10 w-10 text-sm',
        className,
      )}
      style={{ backgroundColor: color || 'hsl(var(--muted-foreground))' }}
      aria-hidden
    >
      {initials}
    </span>
  );
}
