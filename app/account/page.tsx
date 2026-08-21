'use client';

import * as React from 'react';
import { useSession } from 'next-auth/react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Panel, PanelHeader, Label, Input } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/badges';
import { AlertTriangle } from 'lucide-react';
import { changePasswordAction, updateProfileAction } from '@/lib/actions/account';

function SuccessMsg({ msg }: { msg: string }) {
  return <p className="rounded-lg bg-bull/10 px-3 py-2 text-xs text-bull">{msg}</p>;
}
function ErrorMsg({ msg }: { msg: string }) {
  return <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{msg}</p>;
}

export default function AccountPage() {
  const { data: session, update } = useSession();
  const params = useSearchParams();
  const router = useRouter();
  const user = session?.user as any;
  const forced = params.get('forced') === '1' || user?.mustChangePassword;

  const [profileStatus, setProfileStatus] = React.useState<{ ok: boolean; msg: string } | null>(null);
  const [pwStatus, setPwStatus] = React.useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [savingPw, setSavingPw] = React.useState(false);

  async function handleProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setProfileStatus(null);
    const fd = new FormData(e.currentTarget);
    const res = await updateProfileAction(fd);
    setSaving(false);
    if (res.ok) {
      await update();
      setProfileStatus({ ok: true, msg: 'Profile updated.' });
    } else {
      setProfileStatus({ ok: false, msg: res.error ?? 'Failed' });
    }
  }

  async function handlePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingPw(true);
    setPwStatus(null);
    const fd = new FormData(e.currentTarget);
    const res = await changePasswordAction(fd);
    setSavingPw(false);
    if (res.ok) {
      (e.currentTarget as HTMLFormElement).reset();
      setPwStatus({ ok: true, msg: 'Password changed successfully.' });
      // Refresh JWT so mustChangePassword clears and middleware lets them through
      await update();
      if (forced) setTimeout(() => router.push('/'), 800);
    } else {
      setPwStatus({ ok: false, msg: res.error ?? 'Failed' });
    }
  }

  if (!user) return null;

  return (
    <div className="mx-auto max-w-xl space-y-6 p-4 md:p-6">
      {forced ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <p className="text-sm font-semibold text-amber-300">You must change your password before continuing</p>
            <p className="mt-0.5 text-xs text-amber-400/80">An admin set a temporary password for your account. Please set a new password below.</p>
          </div>
        </div>
      ) : null}

      <div>
        <h1 className="text-xl font-bold">Account Settings</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Manage your profile and password</p>
      </div>

      {/* Profile */}
      <Panel>
        <PanelHeader title="Profile" />
        <form onSubmit={handleProfile} className="space-y-4 p-4">
          <div className="flex items-center gap-3">
            <Avatar name={user.name ?? ''} color={user.avatarColor} size="lg" />
            <div>
              <p className="font-semibold">{user.name}</p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>

          <div>
            <Label htmlFor="name">Display name</Label>
            <Input id="name" name="name" defaultValue={user.name ?? ''} required minLength={2} maxLength={120} />
          </div>
          <div>
            <Label htmlFor="title" hint="optional">Title / role</Label>
            <Input id="title" name="title" defaultValue={user.title ?? ''} maxLength={120} placeholder="e.g. Senior Analyst" />
          </div>

          {profileStatus ? (
            profileStatus.ok ? <SuccessMsg msg={profileStatus.msg} /> : <ErrorMsg msg={profileStatus.msg} />
          ) : null}

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button>
          </div>
        </form>
      </Panel>

      {/* Change password */}
      <Panel>
        <PanelHeader title="Change Password" />
        <form onSubmit={handlePassword} className="space-y-4 p-4">
          <div>
            <Label htmlFor="currentPassword">Current password</Label>
            <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
          </div>
          <div>
            <Label htmlFor="newPassword">New password</Label>
            <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" required minLength={8} />
          </div>
          <div>
            <Label htmlFor="confirmPassword">Confirm new password</Label>
            <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} />
          </div>

          {pwStatus ? (
            pwStatus.ok ? <SuccessMsg msg={pwStatus.msg} /> : <ErrorMsg msg={pwStatus.msg} />
          ) : null}

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={savingPw}>{savingPw ? 'Saving…' : 'Change password'}</Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
