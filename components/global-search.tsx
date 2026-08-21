'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Search, TrendingUp, MessagesSquare, Eye, User as UserIcon, CornerDownLeft } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { DirectionBadge } from '@/components/ui/badges';
import { cn, formatDate } from '@/lib/utils';
import type { SearchResults } from '@/lib/queries';

const EMPTY: SearchResults = { instruments: [], discussions: [], views: [], analysts: [] };

/**
 * Universal search — the entry point for the research-meeting workflow.
 * Cmd/Ctrl+K from anywhere; type a ticker, a name or an alias.
 */
export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<SearchResults>(EMPTY);
  const [loading, setLoading] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === '/' && !open) {
        const el = document.activeElement;
        const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement)?.isContentEditable;
        if (!typing) {
          e.preventDefault();
          setOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Debounced fetch — fast enough to feel instant at the desk.
  React.useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (!q) {
      setResults(EMPTY);
      setLoading(false);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (res.ok) setResults((await res.json()) as SearchResults);
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 110);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, open]);

  type Row = { key: string; href: string; render: React.ReactNode; group: string };
  const rows: Row[] = React.useMemo(() => {
    const out: Row[] = [];
    for (const i of results.instruments) {
      out.push({
        key: `i-${i.id}`,
        href: `/instruments/${i.ticker}`,
        group: 'Instruments',
        render: (
          <>
            <TrendingUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="w-28 shrink-0 font-mono text-xs font-semibold">{i.ticker}</span>
            <span className="min-w-0 flex-1 truncate">{i.name}</span>
            <span className="shrink-0 text-2xs text-muted-foreground">{i.assetType}</span>
            <span className="tnum w-16 shrink-0 text-right text-2xs text-muted-foreground">{i.viewCount} views</span>
          </>
        ),
      });
    }
    for (const d of results.discussions) {
      out.push({
        key: `d-${d.id}`,
        href: `/discussions/${d.id}`,
        group: 'Recent discussions',
        render: (
          <>
            <MessagesSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="w-28 shrink-0 font-mono text-xs">{d.ticker}</span>
            <span className="min-w-0 flex-1 truncate">{d.title}</span>
            <span className="shrink-0 text-2xs text-muted-foreground">{formatDate(d.date)}</span>
          </>
        ),
      });
    }
    for (const v of results.views) {
      out.push({
        key: `v-${v.id}`,
        href: `/views/${v.id}`,
        group: 'Recent views',
        render: (
          <>
            <Eye className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="w-28 shrink-0 font-mono text-xs">{v.ticker}</span>
            <span className="min-w-0 flex-1 truncate">{v.analyst}</span>
            <DirectionBadge direction={v.direction} />
          </>
        ),
      });
    }
    for (const a of results.analysts) {
      out.push({
        key: `a-${a.id}`,
        href: `/analysts/${a.id}`,
        group: 'Analysts',
        render: (
          <>
            <UserIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{a.name}</span>
            <span className="shrink-0 text-2xs text-muted-foreground">{a.title ?? a.status}</span>
          </>
        ),
      });
    }
    return out;
  }, [results]);

  React.useEffect(() => setActive(0), [rows.length]);

  const go = React.useCallback(
    (href: string) => {
      setOpen(false);
      setQuery('');
      router.push(href);
    },
    [router],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, rows.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const row = rows[active];
      if (row) go(row.href);
    }
  };

  let lastGroup = '';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background/60 px-3 text-sm text-muted-foreground transition-colors hover:bg-accent/50 md:w-[380px]"
      >
        <Search className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate whitespace-nowrap text-left">
          <span className="sm:hidden">Search…</span>
          <span className="hidden sm:inline">Search instruments, discussions, analysts…</span>
        </span>
        <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-2xs md:inline">⌘K</kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg" className="top-[12%] translate-y-0 p-0" onOpenAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); }}>
          <div className="flex items-center gap-2 border-b border-border px-4">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="RELIANCE, CRUDE, Nifty, an analyst name…"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              aria-label="Search"
            />
            {loading ? <span className="text-2xs text-muted-foreground">searching…</span> : null}
          </div>

          <div className="max-h-[52vh] overflow-y-auto py-2">
            {!query.trim() ? (
              <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                Type a ticker, instrument name or alias. Try <span className="font-mono text-foreground">RELIANCE</span>,{' '}
                <span className="font-mono text-foreground">CRUDE</span> or <span className="font-mono text-foreground">NIFTY</span>.
              </div>
            ) : rows.length === 0 && !loading ? (
              <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                No matches for “{query}”.
              </div>
            ) : (
              rows.map((row, i) => {
                const header = row.group !== lastGroup ? row.group : null;
                lastGroup = row.group;
                return (
                  <React.Fragment key={row.key}>
                    {header ? <div className="label-xs px-4 pb-1 pt-3">{header}</div> : null}
                    <button
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(row.href)}
                      className={cn(
                        'flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm',
                        i === active ? 'bg-accent' : 'hover:bg-accent/50',
                      )}
                    >
                      {row.render}
                    </button>
                  </React.Fragment>
                );
              })
            )}
          </div>

          <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-2xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-border px-1">↑</kbd>
              <kbd className="rounded border border-border px-1">↓</kbd> navigate
            </span>
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" /> open
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-border px-1">esc</kbd> close
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
