'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  LayoutDashboard, TrendingUp, MessagesSquare, Eye, BarChart3, Settings,
  Moon, Sun, PanelLeftClose, PanelLeftOpen, Check, ChevronDown, Search, Plus,
  LogOut, UserCog, ShieldCheck,
} from 'lucide-react';
import { signOut } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/badges';
import { GlobalSearch } from '@/components/global-search';
import { QuickAddViewButton } from '@/components/view-editor';
import { useCurrentAnalyst } from '@/components/providers';
import { cn } from '@/lib/utils';
import type { ViewEditorReference } from '@/components/view-editor';

const NAV = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/instruments', label: 'Instruments', icon: TrendingUp },
  { href: '/discussions', label: 'Discussions', icon: MessagesSquare },
  { href: '/my-views', label: 'My Views', icon: Eye },
  { href: '/analytics', label: 'Team Analytics', icon: BarChart3 },
  { href: '/search', label: 'Search', icon: Search },
] as const;

const ADMIN_NAV = [
  { href: '/admin', label: 'Admin', icon: ShieldCheck },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

export function AppShell({
  children,
  reference,
}: {
  children: React.ReactNode;
  reference: ViewEditorReference;
}) {
  const pathname = usePathname();
  const { current } = useCurrentAnalyst();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    const stored = window.localStorage.getItem('viewbook.sidebarCollapsed');
    if (stored === '1') setCollapsed(true);
  }, []);

  React.useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      window.localStorage.setItem('viewbook.sidebarCollapsed', c ? '0' : '1');
      return !c;
    });
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border/60 transition-[width,transform] duration-200 ease-in-out md:sticky md:top-0 md:h-screen md:translate-x-0',
          'bg-[hsl(var(--sidebar-bg))]',
          collapsed ? 'w-[60px]' : 'w-[212px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {/* Logo */}
        <div className={cn(
          'flex h-14 shrink-0 items-center border-b border-border/60',
          collapsed ? 'justify-center px-2' : 'px-4',
        )}>
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-2xs font-black text-white"
              style={{
                background: 'linear-gradient(135deg, hsl(214 100% 56%) 0%, hsl(226 100% 48%) 100%)',
                boxShadow: '0 2px 8px hsl(214 100% 50% / 0.4), inset 0 1px 0 hsl(0 0% 100% / 0.2)',
              }}
            >
              RV
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold tracking-tight">RESEARCH VIEWBOOK</span>
                <span className="block truncate text-2xs text-muted-foreground/70">Analyst View & Journal</span>
              </span>
            )}
          </Link>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto p-2 pt-3">
          <div className="space-y-0.5">
            {NAV.map((item) => {
              const active = 'exact' in item && item.exact ? pathname === item.href : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-all duration-150',
                    collapsed && 'justify-center px-0',
                    active
                      ? 'nav-item-active'
                      : 'text-muted-foreground hover:bg-accent/40 hover:text-foreground',
                  )}
                >
                  <Icon className={cn(
                    'h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110',
                    active && 'text-primary',
                  )} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
            {/* Admin/Settings always at bottom */}
            {[...(current?.role === 'ADMIN' ? ADMIN_NAV : [{ href: '/settings', label: 'Settings', icon: Settings }])].map((item) => {
              const active = pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-all duration-150',
                    collapsed && 'justify-center px-0',
                    active
                      ? 'nav-item-active'
                      : 'text-muted-foreground hover:bg-accent/40 hover:text-foreground',
                  )}
                >
                  <Icon className={cn(
                    'h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110',
                    active && 'text-primary',
                  )} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="shrink-0 border-t border-border/60 p-2">
          <Button
            variant="ghost"
            size={collapsed ? 'icon-sm' : 'sm'}
            onClick={toggle}
            className={cn('w-full text-muted-foreground hover:text-foreground', collapsed && 'w-8')}
          >
            {collapsed
              ? <PanelLeftOpen className="h-4 w-4" />
              : <><PanelLeftClose className="h-4 w-4" /><span>Collapse</span></>
            }
          </Button>
        </div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm md:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header
          className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 px-3 md:px-5"
          style={{
            background: 'hsl(var(--header-bg) / 0.85)',
            backdropFilter: 'blur(20px) saturate(180%)',
            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
            borderBottom: '1px solid hsl(var(--border) / 0.7)',
            boxShadow: '0 1px 0 hsl(var(--border) / 0.3), 0 4px 12px hsl(220 30% 5% / 0.05)',
          }}
        >
          <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => setMobileOpen((v) => !v)} aria-label="Toggle navigation">
            <PanelLeftOpen className="h-4 w-4" />
          </Button>
          <div className="min-w-0 flex-1 md:flex-none">
            <GlobalSearch />
          </div>
          <div className="flex flex-1 items-center justify-end gap-2">
            <QuickAddViewButton reference={reference} />
            <UserMenu />
            <ThemeToggle />
          </div>
        </header>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Toggle theme"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      className="text-muted-foreground hover:text-foreground"
    >
      {mounted && theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}

function UserMenu() {
  const { current, ready } = useCurrentAnalyst();
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-8 items-center gap-2 rounded-lg border border-border/70 bg-card/80 px-2.5 text-sm transition-all duration-150 hover:bg-accent/50 hover:border-border"
      >
        {current ? <Avatar name={current.name} color={current.avatarColor} size="sm" /> : <span className="h-5 w-5 rounded-full bg-muted" />}
        <span className="hidden max-w-[120px] truncate lg:inline">{ready ? current?.name ?? '…' : '…'}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform duration-150', open && 'rotate-180')} />
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-1.5 w-56 overflow-hidden rounded-xl border border-border bg-popover shadow-xl"
          style={{ boxShadow: '0 8px 32px hsl(220 30% 5% / 0.2), 0 0 0 0.5px hsl(var(--border))' }}
        >
          {current ? (
            <div className="border-b border-border/60 px-3 py-2.5">
              <p className="truncate text-sm font-semibold">{current.name}</p>
              <p className="truncate text-2xs text-muted-foreground">{current.title ?? current.role}</p>
            </div>
          ) : null}
          <div className="py-1">
            <Link
              href="/account"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground"
            >
              <UserCog className="h-4 w-4" /> Account settings
            </Link>
            {current?.role === 'ADMIN' ? (
              <Link
                href="/admin"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground"
              >
                <ShieldCheck className="h-4 w-4" /> Admin panel
              </Link>
            ) : null}
          </div>
          <div className="border-t border-border/60 py-1">
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: '/login' })}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-destructive transition-colors hover:bg-destructive/10"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="border-b border-border/60 bg-card/60"
      style={{ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
    >
      <div className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between md:px-6">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold tracking-tight">{title}</h1>
          {description ? <p className="mt-0.5 text-xs text-muted-foreground/80">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

export { Plus };
