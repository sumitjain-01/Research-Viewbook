'use server';

import bcrypt from 'bcryptjs';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';

export async function changePasswordAction(formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session) return { ok: false, error: 'Not authenticated' };

  const userId = (session.user as any).id as string;
  const current = String(formData.get('currentPassword') ?? '');
  const next = String(formData.get('newPassword') ?? '');
  const confirm = String(formData.get('confirmPassword') ?? '');

  if (next.length < 8) return { ok: false, error: 'New password must be at least 8 characters' };
  if (next !== confirm) return { ok: false, error: 'Passwords do not match' };

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { ok: false, error: 'User not found' };

  if (user.passwordHash) {
    const valid = await bcrypt.compare(current, user.passwordHash);
    if (!valid) return { ok: false, error: 'Current password is incorrect' };
  }

  const hash = await bcrypt.hash(next, 12);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: hash, mustChangePassword: false } });
  return { ok: true };
}

export async function updateProfileAction(formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session) return { ok: false, error: 'Not authenticated' };

  const userId = (session.user as any).id as string;
  const name = String(formData.get('name') ?? '').trim();
  const title = String(formData.get('title') ?? '').trim();

  if (name.length < 2) return { ok: false, error: 'Name must be at least 2 characters' };

  await prisma.user.update({
    where: { id: userId },
    data: { name, title: title || null },
  });
  return { ok: true };
}

// Admin actions
export async function adminSetPasswordAction(formData: FormData) {
  const session = await getServerSession(authOptions);
  if ((session?.user as any)?.role !== 'ADMIN') return { ok: false, error: 'Unauthorized' };

  const targetUserId = String(formData.get('userId') ?? '');
  const password = String(formData.get('password') ?? '');

  if (password.length < 8) return { ok: false, error: 'Password must be at least 8 characters' };

  const temporary = formData.get('temporary') === '1';
  const hash = await bcrypt.hash(password, 12);
  await prisma.user.update({
    where: { id: targetUserId },
    data: { passwordHash: hash, mustChangePassword: temporary },
  });
  return { ok: true };
}

export async function adminToggleUserStatus(userId: string, newStatus: 'ACTIVE' | 'INACTIVE') {
  const session = await getServerSession(authOptions);
  if ((session?.user as any)?.role !== 'ADMIN') return { ok: false, error: 'Unauthorized' };
  await prisma.user.update({ where: { id: userId }, data: { status: newStatus } });
  return { ok: true };
}
