'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Pencil, Plus, Power, PowerOff } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea, Panel, PanelHeader, EmptyState } from '@/components/ui/primitives';
import { Badge, Avatar } from '@/components/ui/badges';
import {
  saveOrganizationAction, saveUserAction, setUserStatusAction, saveTeamAction,
  saveInstrumentAction, saveReferenceAction, setReferenceStatusAction,
} from '@/lib/actions/admin';
import { cn } from '@/lib/utils';

export interface AdminData {
  organization: { id: string; name: string } | null;
  users: Array<{ id: string; name: string; email: string; role: string; title: string | null; status: string; avatarColor: string | null; teamIds: string[]; viewCount: number }>;
  teams: Array<{ id: string; name: string; description: string | null; status: string; memberCount: number }>;
  instruments: Array<{ id: string; ticker: string; name: string; assetTypeId: string; assetTypeName: string; exchange: string | null; market: string | null; currency: string; sector: string | null; country: string | null; aliases: string | null; yahooTicker: string | null; status: string; viewCount: number }>;
  assetTypes: Array<{ id: string; name: string; code: string; sortOrder: number; status: string; usageCount: number }>;
  timeframes: Array<{ id: string; name: string; code: string; sortOrder: number; status: string; usageCount: number }>;
  setupTags: Array<{ id: string; name: string; category: string; status: string; usageCount: number }>;
}

type Tab = 'organization' | 'users' | 'teams' | 'instruments' | 'assetTypes' | 'timeframes' | 'setupTags';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'organization', label: 'Organization' },
  { key: 'users', label: 'Analysts' },
  { key: 'teams', label: 'Teams' },
  { key: 'instruments', label: 'Instruments' },
  { key: 'assetTypes', label: 'Asset Types' },
  { key: 'timeframes', label: 'Timeframes' },
  { key: 'setupTags', label: 'Setup Tags' },
];

export function AdminSettings({ data }: { data: AdminData }) {
  const needsOrg = !data.organization;
  const [tab, setTab] = React.useState<Tab>(needsOrg ? 'organization' : 'users');

  return (
    <div className="space-y-4">
      {needsOrg ? (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
          <strong>First-time setup:</strong> Create your organization below before adding teams, analysts, or instruments.
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              'rounded border px-2.5 py-1 text-xs transition-colors',
              tab === t.key ? 'border-foreground/30 bg-accent text-accent-foreground' : 'border-border text-muted-foreground hover:bg-accent/50',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'organization' ? <OrganizationPanel data={data} /> : null}
      {tab === 'users' ? <UsersPanel data={data} /> : null}
      {tab === 'teams' ? <TeamsPanel data={data} /> : null}
      {tab === 'instruments' ? <InstrumentsPanel data={data} /> : null}
      {tab === 'assetTypes' ? <ReferencePanel kind="assetType" title="Asset Types" rows={data.assetTypes} hasCode hasSort /> : null}
      {tab === 'timeframes' ? <ReferencePanel kind="timeframe" title="Timeframes" rows={data.timeframes} hasCode hasSort /> : null}
      {tab === 'setupTags' ? <ReferencePanel kind="setupTag" title="Setup Tags" rows={data.setupTags} hasCategory /> : null}

      <DetectionPanel />
    </div>
  );
}

// ------------------------------------------------------------ organization

function OrganizationPanel({ data }: { data: AdminData }) {
  const router = useRouter();
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    const res = await saveOrganizationAction(new FormData(e.currentTarget));
    setSaving(false);
    if (!res.ok) return setError(res.error ?? 'Could not save');
    setSuccess(true);
    router.refresh();
  };

  return (
    <Panel>
      <PanelHeader
        title="Organization"
        subtitle={data.organization ? `Currently: ${data.organization.name}` : 'Set up your desk identity'}
      />
      <form onSubmit={submit} className="space-y-3 p-4">
        <div>
          <Label htmlFor="org-name">Organization name</Label>
          <Input
            id="org-name"
            name="name"
            defaultValue={data.organization?.name ?? ''}
            required
            placeholder="e.g. Alpha Research Desk"
            className="max-w-sm"
          />
        </div>
        {error ? <p className="text-2xs text-destructive">{error}</p> : null}
        {success ? <p className="text-2xs text-green-600 dark:text-green-400">Saved. You can now add teams and analysts.</p> : null}
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {data.organization ? 'Update' : 'Create organization'}
        </Button>
      </form>
      <p className="border-t border-border px-3 py-2 text-2xs text-muted-foreground">
        The organization is the top-level entity. Teams, analysts, and instruments all belong to it.
        {!data.organization ? ' You must create one before you can add anything else.' : ''}
      </p>
    </Panel>
  );
}

// ------------------------------------------------------------------- analysts

function UsersPanel({ data }: { data: AdminData }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<AdminData['users'][number] | null>(null);
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await saveUserAction(new FormData(e.currentTarget));
    setSaving(false);
    if (!res.ok) return setError(res.error ?? 'Could not save');
    setOpen(false);
    router.refresh();
  };

  const toggle = async (id: string, status: string) => {
    const fd = new FormData();
    fd.set('id', id);
    fd.set('status', status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');
    await setUserStatusAction(fd);
    router.refresh();
  };

  return (
    <Panel>
      <PanelHeader
        title="Analysts"
        subtitle={`${data.users.filter((u) => u.status === 'ACTIVE').length} active of ${data.users.length} · the app adapts to any number`}
        action={
          <Button size="xs" onClick={() => { setEditing(null); setOpen(true); }}>
            <Plus className="h-3 w-3" /> Add analyst
          </Button>
        }
      />
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th><th>Email</th><th>Role</th><th>Teams</th><th className="text-right">Views</th><th>Status</th><th />
            </tr>
          </thead>
          <tbody>
            {data.users.map((u) => (
              <tr key={u.id}>
                <td>
                  <span className="flex items-center gap-2">
                    <Avatar name={u.name} color={u.avatarColor} size="sm" />
                    <span className="text-xs font-medium">{u.name}</span>
                  </span>
                </td>
                <td className="text-xs text-muted-foreground">{u.email}</td>
                <td className="text-xs">{u.title ?? u.role}</td>
                <td className="text-2xs text-muted-foreground">
                  {u.teamIds.map((id) => data.teams.find((t) => t.id === id)?.name).filter(Boolean).join(', ') || '—'}
                </td>
                <td className="tnum text-right text-xs">{u.viewCount}</td>
                <td><Badge variant={u.status === 'ACTIVE' ? 'info' : 'muted'}>{u.status === 'ACTIVE' ? 'Active' : 'Inactive'}</Badge></td>
                <td className="text-right">
                  <span className="flex justify-end gap-1">
                    <Button variant="ghost" size="xs" onClick={() => { setEditing(u); setOpen(true); }}>
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="xs" onClick={() => toggle(u.id, u.status)} title={u.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}>
                      {u.status === 'ACTIVE' ? <PowerOff className="h-3 w-3" /> : <Power className="h-3 w-3" />}
                    </Button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border px-3 py-2 text-2xs text-muted-foreground">
        Deactivating an analyst removes them from the switcher and from new-view forms. Every view, version and comment
        they filed stays exactly where it is.
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit analyst' : 'Add analyst'}</DialogTitle>
            <DialogDescription>Analysts are data. Add as many as the desk needs.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="contents">
            <DialogBody className="space-y-3">
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <div>
                <Label htmlFor="u-name">Name</Label>
                <Input id="u-name" name="name" defaultValue={editing?.name} required />
              </div>
              <div>
                <Label htmlFor="u-email">Email</Label>
                <Input id="u-email" name="email" type="email" defaultValue={editing?.email} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="u-role">Role</Label>
                  <Select id="u-role" name="role" defaultValue={editing?.role ?? 'ANALYST'}>
                    <option value="ANALYST">Analyst</option>
                    <option value="LEAD">Lead</option>
                    <option value="ADMIN">Admin</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="u-status">Status</Label>
                  <Select id="u-status" name="status" defaultValue={editing?.status ?? 'ACTIVE'}>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="u-title" hint="optional">Title</Label>
                <Input id="u-title" name="title" defaultValue={editing?.title ?? ''} placeholder="e.g. Technical Analyst" />
              </div>
              <div>
                <Label>Teams</Label>
                <div className="space-y-1">
                  {data.teams.map((t) => (
                    <label key={t.id} className="flex items-center gap-2 text-xs">
                      <input type="checkbox" name="teamIds" value={t.id} defaultChecked={editing?.teamIds.includes(t.id)} className="h-3.5 w-3.5" />
                      {t.name}
                    </label>
                  ))}
                </div>
              </div>
              {error ? <p className="text-2xs text-destructive">{error}</p> : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

// ---------------------------------------------------------------------- teams

function TeamsPanel({ data }: { data: AdminData }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<AdminData['teams'][number] | null>(null);
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await saveTeamAction(new FormData(e.currentTarget));
    setSaving(false);
    if (!res.ok) return setError(res.error ?? 'Could not save');
    setOpen(false);
    router.refresh();
  };

  const toggle = async (id: string, status: string) => {
    const fd = new FormData();
    fd.set('kind', 'team');
    fd.set('id', id);
    fd.set('status', status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');
    await setReferenceStatusAction(fd);
    router.refresh();
  };

  return (
    <Panel>
      <PanelHeader
        title="Teams"
        subtitle="Multiple desks are supported — analytics can be scoped to any of them"
        action={<Button size="xs" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="h-3 w-3" /> Add team</Button>}
      />
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Name</th><th>Description</th><th className="text-right">Members</th><th>Status</th><th /></tr></thead>
          <tbody>
            {data.teams.map((t) => (
              <tr key={t.id}>
                <td className="text-xs font-medium">{t.name}</td>
                <td className="text-xs text-muted-foreground">{t.description ?? '—'}</td>
                <td className="tnum text-right text-xs">{t.memberCount}</td>
                <td><Badge variant={t.status === 'ACTIVE' ? 'info' : 'muted'}>{t.status === 'ACTIVE' ? 'Active' : 'Inactive'}</Badge></td>
                <td className="text-right">
                  <span className="flex justify-end gap-1">
                    <Button variant="ghost" size="xs" onClick={() => { setEditing(t); setOpen(true); }}><Pencil className="h-3 w-3" /></Button>
                    <Button variant="ghost" size="xs" onClick={() => toggle(t.id, t.status)}>
                      {t.status === 'ACTIVE' ? <PowerOff className="h-3 w-3" /> : <Power className="h-3 w-3" />}
                    </Button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader><DialogTitle>{editing ? 'Edit team' : 'Add team'}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="contents">
            <DialogBody className="space-y-3">
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <div><Label htmlFor="t-name">Name</Label><Input id="t-name" name="name" defaultValue={editing?.name} required /></div>
              <div><Label htmlFor="t-desc" hint="optional">Description</Label><Textarea id="t-desc" name="description" rows={2} defaultValue={editing?.description ?? ''} /></div>
              <div>
                <Label htmlFor="t-status">Status</Label>
                <Select id="t-status" name="status" defaultValue={editing?.status ?? 'ACTIVE'}>
                  <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
                </Select>
              </div>
              {error ? <p className="text-2xs text-destructive">{error}</p> : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

// --------------------------------------------------------- yahoo ticker search

function YahooTickerField({ defaultValue }: { defaultValue: string }) {
  const [value, setValue] = React.useState(defaultValue);
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<Array<{ symbol: string; name: string; type: string; exchange: string }>>([]);
  const [showDropdown, setShowDropdown] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (query.length < 2) { setResults([]); return; }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/yahoo-search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        setResults(data);
        setShowDropdown(true);
      } catch { setResults([]); }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setShowDropdown(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <Label htmlFor="i-yahoo" hint="search Yahoo Finance">Yahoo Ticker</Label>
      <input type="hidden" name="yahooTicker" value={value} />
      <Input
        id="i-yahoo"
        value={value}
        onChange={(e) => { setValue(e.target.value); setQuery(e.target.value); }}
        onFocus={() => { if (results.length) setShowDropdown(true); }}
        placeholder="Type to search… e.g. RELIANCE"
        className="font-mono"
        autoComplete="off"
      />
      {showDropdown && results.length > 0 && (
        <div className="absolute z-50 mt-1 max-h-48 w-full overflow-auto rounded-md border border-border bg-popover shadow-lg">
          {results.map((r) => (
            <button
              key={r.symbol}
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-accent/50"
              onClick={() => { setValue(r.symbol); setShowDropdown(false); }}
            >
              <span className="font-mono font-semibold">{r.symbol}</span>
              <span className="truncate text-muted-foreground">{r.name}</span>
              <span className="ml-auto shrink-0 text-2xs text-muted-foreground">{r.exchange}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- instruments

function InstrumentsPanel({ data }: { data: AdminData }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<AdminData['instruments'][number] | null>(null);
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [q, setQ] = React.useState('');

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await saveInstrumentAction(new FormData(e.currentTarget));
    setSaving(false);
    if (!res.ok) return setError(res.error ?? 'Could not save');
    setOpen(false);
    router.refresh();
  };

  const toggle = async (id: string, status: string) => {
    const fd = new FormData();
    fd.set('kind', 'instrument');
    fd.set('id', id);
    fd.set('status', status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');
    await setReferenceStatusAction(fd);
    router.refresh();
  };

  const rows = data.instruments.filter(
    (i) => !q || i.ticker.toLowerCase().includes(q.toLowerCase()) || i.name.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <Panel>
      <PanelHeader
        title="Instruments"
        subtitle={`${data.instruments.length} total`}
        action={
          <span className="flex items-center gap-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" className="h-7 w-36 text-xs" />
            <Button size="xs" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="h-3 w-3" /> Add</Button>
          </span>
        }
      />
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr><th>Ticker</th><th>Name</th><th>Type</th><th>Exchange</th><th>Currency</th><th>Sector</th><th className="text-right">Views</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={9}><EmptyState title="No instruments match this filter." /></td></tr>
            ) : rows.map((i) => (
              <tr key={i.id}>
                <td className="font-mono text-xs font-semibold">{i.ticker}</td>
                <td className="max-w-[200px] truncate text-xs">{i.name}</td>
                <td className="text-xs text-muted-foreground">{i.assetTypeName}</td>
                <td className="text-xs text-muted-foreground">{i.exchange ?? '—'}</td>
                <td className="text-xs text-muted-foreground">{i.currency}</td>
                <td className="text-xs text-muted-foreground">{i.sector ?? '—'}</td>
                <td className="tnum text-right text-xs">{i.viewCount}</td>
                <td><Badge variant={i.status === 'ACTIVE' ? 'info' : 'muted'}>{i.status === 'ACTIVE' ? 'Active' : 'Inactive'}</Badge></td>
                <td className="text-right">
                  <span className="flex justify-end gap-1">
                    <Button variant="ghost" size="xs" onClick={() => { setEditing(i); setOpen(true); }}><Pencil className="h-3 w-3" /></Button>
                    <Button variant="ghost" size="xs" onClick={() => toggle(i.id, i.status)}>
                      {i.status === 'ACTIVE' ? <PowerOff className="h-3 w-3" /> : <Power className="h-3 w-3" />}
                    </Button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.ticker}` : 'Add instrument'}</DialogTitle>
            <DialogDescription>Aliases are comma-separated and are matched by global search.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="contents">
            <DialogBody className="space-y-3">
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <div className="grid grid-cols-2 gap-3">
                <div><Label htmlFor="i-ticker">Ticker</Label><Input id="i-ticker" name="ticker" defaultValue={editing?.ticker} required className="font-mono" /></div>
                <div>
                  <Label htmlFor="i-type">Asset type</Label>
                  <Select id="i-type" name="assetTypeId" defaultValue={editing?.assetTypeId}>
                    {data.assetTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </Select>
                </div>
              </div>
              <div><Label htmlFor="i-name">Name</Label><Input id="i-name" name="name" defaultValue={editing?.name} required /></div>
              <div className="grid grid-cols-3 gap-3">
                <div><Label htmlFor="i-exch" hint="optional">Exchange</Label><Input id="i-exch" name="exchange" defaultValue={editing?.exchange ?? ''} /></div>
                <div><Label htmlFor="i-market" hint="optional">Market</Label><Input id="i-market" name="market" defaultValue={editing?.market ?? ''} /></div>
                <div><Label htmlFor="i-cur">Currency</Label><Input id="i-cur" name="currency" defaultValue={editing?.currency ?? 'INR'} required /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label htmlFor="i-sector" hint="optional">Sector</Label><Input id="i-sector" name="sector" defaultValue={editing?.sector ?? ''} /></div>
                <div><Label htmlFor="i-country" hint="optional">Country</Label><Input id="i-country" name="country" defaultValue={editing?.country ?? ''} /></div>
              </div>
              <div><Label htmlFor="i-alias" hint="comma-separated">Aliases</Label><Input id="i-alias" name="aliases" defaultValue={editing?.aliases ?? ''} placeholder="RIL, Reliance Industries Ltd" /></div>
              <YahooTickerField defaultValue={editing?.yahooTicker ?? ''} />
              <div>
                <Label htmlFor="i-status">Status</Label>
                <Select id="i-status" name="status" defaultValue={editing?.status ?? 'ACTIVE'}>
                  <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
                </Select>
              </div>
              {error ? <p className="text-2xs text-destructive">{error}</p> : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

// ----------------------------------------------------------- reference tables

interface ReferenceRow {
  id: string;
  name: string;
  code?: string;
  category?: string;
  sortOrder?: number;
  status: string;
  usageCount: number;
}

function ReferencePanel({
  kind, title, rows, hasCode, hasCategory, hasSort,
}: {
  kind: 'assetType' | 'timeframe' | 'setupTag';
  title: string;
  rows: ReferenceRow[];
  hasCode?: boolean;
  hasCategory?: boolean;
  hasSort?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<ReferenceRow | null>(null);
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.set('kind', kind);
    const res = await saveReferenceAction(fd);
    setSaving(false);
    if (!res.ok) return setError(res.error ?? 'Could not save');
    setOpen(false);
    router.refresh();
  };

  const toggle = async (id: string, status: string) => {
    const fd = new FormData();
    fd.set('kind', kind);
    fd.set('id', id);
    fd.set('status', status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');
    await setReferenceStatusAction(fd);
    router.refresh();
  };

  const categories = [...new Set(rows.map((r) => r.category).filter(Boolean))] as string[];

  return (
    <Panel>
      <PanelHeader
        title={title}
        subtitle="Database-driven — adding a value here needs no code change"
        action={<Button size="xs" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="h-3 w-3" /> Add</Button>}
      />
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              {hasCode ? <th>Code</th> : null}
              {hasCategory ? <th>Category</th> : null}
              {hasSort ? <th className="text-right">Order</th> : null}
              <th className="text-right">In use</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="text-xs font-medium">{r.name}</td>
                {hasCode ? <td className="font-mono text-2xs text-muted-foreground">{r.code}</td> : null}
                {hasCategory ? <td className="text-xs text-muted-foreground">{r.category}</td> : null}
                {hasSort ? <td className="tnum text-right text-xs text-muted-foreground">{r.sortOrder}</td> : null}
                <td className="tnum text-right text-xs">{r.usageCount}</td>
                <td><Badge variant={r.status === 'ACTIVE' ? 'info' : 'muted'}>{r.status === 'ACTIVE' ? 'Active' : 'Inactive'}</Badge></td>
                <td className="text-right">
                  <span className="flex justify-end gap-1">
                    <Button variant="ghost" size="xs" onClick={() => { setEditing(r); setOpen(true); }}><Pencil className="h-3 w-3" /></Button>
                    <Button variant="ghost" size="xs" onClick={() => toggle(r.id, r.status)}>
                      {r.status === 'ACTIVE' ? <PowerOff className="h-3 w-3" /> : <Power className="h-3 w-3" />}
                    </Button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border px-3 py-2 text-2xs text-muted-foreground">
        Deactivated values disappear from new-view forms but stay attached to every historical record that used them.
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader><DialogTitle>{editing ? `Edit ${editing.name}` : `Add to ${title}`}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="contents">
            <DialogBody className="space-y-3">
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <div><Label htmlFor="r-name">Name</Label><Input id="r-name" name="name" defaultValue={editing?.name} required /></div>
              {hasCode ? (
                <div><Label htmlFor="r-code" hint="derived from the name if blank">Code</Label><Input id="r-code" name="code" defaultValue={editing?.code ?? ''} className="font-mono" /></div>
              ) : null}
              {hasCategory ? (
                <div>
                  <Label htmlFor="r-cat">Category</Label>
                  <Input id="r-cat" name="category" defaultValue={editing?.category ?? ''} list="ref-categories" placeholder="Technical, Fundamental, …" />
                  <datalist id="ref-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                </div>
              ) : null}
              {hasSort ? (
                <div><Label htmlFor="r-sort">Sort order</Label><Input id="r-sort" name="sortOrder" type="number" min={0} defaultValue={editing?.sortOrder ?? 0} /></div>
              ) : null}
              <div>
                <Label htmlFor="r-status">Status</Label>
                <Select id="r-status" name="status" defaultValue={editing?.status ?? 'ACTIVE'}>
                  <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
                </Select>
              </div>
              {error ? <p className="text-2xs text-destructive">{error}</p> : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

// --------------------------------------------------------- lifecycle detection

function DetectionPanel() {
  const [running, setRunning] = React.useState(false);
  const [result, setResult] = React.useState<{
    scanned: number; changed: number; triggered: number; targetHit: number; stopHit: number;
  } | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  const run = async () => {
    setRunning(true);
    setResult(null);
    setErr(null);
    try {
      const res = await fetch('/api/run-detection');
      const data = await res.json();
      setResult(data);
    } catch (e: any) {
      setErr(e?.message ?? 'Failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <Panel>
      <PanelHeader title="Lifecycle Detection" subtitle="Scan all open views against price history and update PENDING → ACTIVE → STOP_HIT / TARGET_HIT automatically." />
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">
          Run this after market close each day to detect stop hits, target hits, and entry triggers across all open positions.
        </p>
        <div className="flex items-center gap-3 flex-wrap">
          <Button type="button" onClick={run} disabled={running} size="sm">
            {running ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            {running ? 'Running…' : 'Run Detection Now'}
          </Button>
          {result ? (
            <span className="text-xs text-muted-foreground">
              Scanned {result.scanned} views — {result.triggered} triggered, {result.stopHit} stop hit, {result.targetHit} target hit ({result.changed} changed)
            </span>
          ) : null}
          {err ? <span className="text-xs text-destructive">{err}</span> : null}
        </div>
      </div>
    </Panel>
  );
}
