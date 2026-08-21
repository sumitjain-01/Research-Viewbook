'use client';

import * as React from 'react';
import { KeyRound, UserCheck, UserX, Shield } from 'lucide-react';
import { Panel, PanelHeader, Label, Input } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { Avatar, Badge } from '@/components/ui/badges';
import { adminSetPasswordAction, adminToggleUserStatus } from '@/lib/actions/account';
import { cn } from '@/lib/utils';

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  title: string | null;
  status: string;
  avatarColor: string | null;
  hasPassword: boolean;
  mustChangePassword: boolean;
};

function SetPasswordForm({ userId, onDone }: { userId: string; onDone: (temporary: boolean) => void }) {
  const [status, setStatus] = React.useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function handle(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const fd = new FormData(e.currentTarget);
    fd.set('userId', userId);
    const res = await adminSetPasswordAction(fd);
    setSaving(false);
    if (res.ok) {
      const temporary = fd.get('temporary') === '1';
      setStatus({ ok: true, msg: temporary ? 'Temp password set. Analyst must change it on login.' : 'Password set.' });
      setTimeout(() => onDone(temporary), 1200);
    } else {
      setStatus({ ok: false, msg: res.error ?? 'Failed' });
    }
  }

  return (
    <form onSubmit={handle} className="mt-2 space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
      <p className="text-xs font-semibold text-muted-foreground">Set password</p>
      <Input name="password" type="password" placeholder="Min 8 characters" required minLength={8} autoFocus />
      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
        <input type="checkbox" name="temporary" value="1" defaultChecked className="accent-primary" />
        Temporary — analyst must change password on first login
      </label>
      {status ? (
        <p className={cn('text-xs', status.ok ? 'text-bull' : 'text-destructive')}>{status.msg}</p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="xs" disabled={saving}>{saving ? 'Saving…' : 'Set password'}</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onDone(false)}>Cancel</Button>
      </div>
    </form>
  );
}

export function AdminUserList({ users: initialUsers }: { users: UserRow[] }) {
  const [users, setUsers] = React.useState(initialUsers);
  const [settingPw, setSettingPw] = React.useState<string | null>(null);

  async function toggleStatus(user: UserRow) {
    const next = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (!confirm(`${next === 'INACTIVE' ? 'Deactivate' : 'Reactivate'} ${user.name}?`)) return;
    await adminToggleUserStatus(user.id, next);
    setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, status: next } : u));
  }

  return (
    <Panel>
      <PanelHeader title="Analysts" subtitle={`${users.filter((u) => u.status === 'ACTIVE').length} active`} />
      <div className="divide-y divide-border/60">
        {users.map((user) => (
          <div key={user.id} className={cn('px-4 py-3', user.status === 'INACTIVE' && 'opacity-50')}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={user.name} color={user.avatarColor} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-semibold text-sm">{user.name}</p>
                    {user.role === 'ADMIN' && <Shield className="h-3 w-3 text-primary" />}
                    <Badge variant={user.status === 'ACTIVE' ? 'bull' : 'bear'} className="ml-1">
                      {user.status}
                    </Badge>
                    {!user.hasPassword && (
                      <Badge variant="outline" className="text-amber-400 border-amber-400/40">No password</Badge>
                    )}
                    {user.hasPassword && user.mustChangePassword && (
                      <Badge variant="outline" className="text-orange-400 border-orange-400/40">Temp password</Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{user.email} · {user.title ?? user.role}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setSettingPw(settingPw === user.id ? null : user.id)}
                  title="Set password"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Set password</span>
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  className={user.status === 'ACTIVE' ? 'text-destructive hover:bg-destructive/10' : 'text-bull hover:bg-bull/10'}
                  onClick={() => toggleStatus(user)}
                  title={user.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                >
                  {user.status === 'ACTIVE' ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>

            {settingPw === user.id ? (
              <SetPasswordForm
                userId={user.id}
                onDone={(temporary) => {
                  setSettingPw(null);
                  setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, hasPassword: true, mustChangePassword: temporary } : u));
                }}
              />
            ) : null}
          </div>
        ))}
      </div>
    </Panel>
  );
}
