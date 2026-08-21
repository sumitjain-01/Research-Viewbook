'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { instrumentSchema, referenceSchema, teamSchema, userSchema } from '@/lib/validation';

/**
 * Admin writes.
 *
 * Note what is missing: there is no delete anywhere in this file. Analysts,
 * instruments and reference values are deactivated, never removed, so every
 * historical record keeps a live relationship to the entity that produced it.
 */

export interface AdminResult {
  ok: boolean;
  error?: string;
}

function fail(e: unknown): AdminResult {
  const msg = e instanceof Error ? e.message : 'Something went wrong';
  // Never leak Prisma internals to the browser.
  if (msg.includes('Unique constraint')) return { ok: false, error: 'That value is already in use' };
  return { ok: false, error: 'Could not save. Please check the values and try again.' };
}

function revalidateAdmin() {
  revalidatePath('/settings');
  revalidatePath('/settings/users');
  revalidatePath('/settings/teams');
  revalidatePath('/settings/instruments');
  revalidatePath('/settings/reference');
  revalidatePath('/');
}

// --------------------------------------------------------------- organization

export async function saveOrganizationAction(formData: FormData): Promise<AdminResult> {
  const name = String(formData.get('name') ?? '').trim();
  if (!name) return { ok: false, error: 'Organization name is required' };
  try {
    const existing = await prisma.organization.findFirst();
    if (existing) {
      await prisma.organization.update({ where: { id: existing.id }, data: { name } });
    } else {
      await prisma.organization.create({ data: { name } });
    }
    revalidateAdmin();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ------------------------------------------------------------------- analysts

export async function saveUserAction(formData: FormData): Promise<AdminResult> {
  const parsed = userSchema.safeParse({
    id: formData.get('id') ? String(formData.get('id')) : undefined,
    name: String(formData.get('name') ?? ''),
    email: String(formData.get('email') ?? ''),
    role: String(formData.get('role') ?? 'ANALYST'),
    title: formData.get('title') ? String(formData.get('title')) : null,
    status: (String(formData.get('status') ?? 'ACTIVE') as 'ACTIVE' | 'INACTIVE'),
    teamIds: formData.getAll('teamIds').map(String).filter(Boolean),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.errors[0]?.message ?? 'Invalid analyst details' };
  }
  const { id, teamIds, ...data } = parsed.data;

  try {
    const org = await prisma.organization.findFirst();
    if (!org) return { ok: false, error: 'No organization configured' };

    const user = id
      ? await prisma.user.update({ where: { id }, data })
      : await prisma.user.create({ data: { ...data, organizationId: org.id } });

    // Memberships are the only rows we replace — they describe the present, not
    // history, and every past view still points at the user record itself.
    await prisma.teamMembership.deleteMany({ where: { userId: user.id } });
    if (teamIds.length) {
      await prisma.teamMembership.createMany({
        data: teamIds.map((teamId) => ({ teamId, userId: user.id })),
      });
    }
    revalidateAdmin();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setUserStatusAction(formData: FormData): Promise<AdminResult> {
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  if (!id || !['ACTIVE', 'INACTIVE'].includes(status)) return { ok: false, error: 'Invalid request' };
  try {
    await prisma.user.update({ where: { id }, data: { status } });
    revalidateAdmin();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------- teams

export async function saveTeamAction(formData: FormData): Promise<AdminResult> {
  const parsed = teamSchema.safeParse({
    id: formData.get('id') ? String(formData.get('id')) : undefined,
    name: String(formData.get('name') ?? ''),
    description: formData.get('description') ? String(formData.get('description')) : null,
    status: (String(formData.get('status') ?? 'ACTIVE') as 'ACTIVE' | 'INACTIVE'),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.errors[0]?.message ?? 'Invalid team' };
  const { id, ...data } = parsed.data;
  try {
    const org = await prisma.organization.findFirst();
    if (!org) return { ok: false, error: 'No organization configured' };
    if (id) await prisma.team.update({ where: { id }, data });
    else await prisma.team.create({ data: { ...data, organizationId: org.id } });
    revalidateAdmin();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------- instruments

export async function saveInstrumentAction(formData: FormData): Promise<AdminResult> {
  const parsed = instrumentSchema.safeParse({
    id: formData.get('id') ? String(formData.get('id')) : undefined,
    ticker: String(formData.get('ticker') ?? ''),
    name: String(formData.get('name') ?? ''),
    assetTypeId: String(formData.get('assetTypeId') ?? ''),
    exchange: formData.get('exchange') ? String(formData.get('exchange')) : null,
    market: formData.get('market') ? String(formData.get('market')) : null,
    currency: String(formData.get('currency') ?? 'INR'),
    sector: formData.get('sector') ? String(formData.get('sector')) : null,
    country: formData.get('country') ? String(formData.get('country')) : null,
    aliases: formData.get('aliases') ? String(formData.get('aliases')) : null,
    yahooTicker: formData.get('yahooTicker') ? String(formData.get('yahooTicker')) : null,
    status: (String(formData.get('status') ?? 'ACTIVE') as 'ACTIVE' | 'INACTIVE'),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.errors[0]?.message ?? 'Invalid instrument' };
  const { id, ...data } = parsed.data;
  try {
    const org = await prisma.organization.findFirst();
    if (!org) return { ok: false, error: 'No organization configured' };
    if (id) await prisma.instrument.update({ where: { id }, data });
    else await prisma.instrument.create({ data: { ...data, organizationId: org.id } });
    revalidateAdmin();
    revalidatePath('/instruments');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ------------------------------------------------------------ reference data

type ReferenceKind = 'assetType' | 'timeframe' | 'setupTag';

export async function saveReferenceAction(formData: FormData): Promise<AdminResult> {
  const kind = String(formData.get('kind') ?? '') as ReferenceKind;
  const parsed = referenceSchema.safeParse({
    id: formData.get('id') ? String(formData.get('id')) : undefined,
    name: String(formData.get('name') ?? ''),
    code: formData.get('code') ? String(formData.get('code')) : null,
    category: formData.get('category') ? String(formData.get('category')) : null,
    sortOrder: formData.get('sortOrder') ?? 0,
    status: (String(formData.get('status') ?? 'ACTIVE') as 'ACTIVE' | 'INACTIVE'),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.errors[0]?.message ?? 'Invalid value' };
  const { id, name, code, category, sortOrder, status } = parsed.data;

  const derivedCode = (code || name).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');

  try {
    if (kind === 'assetType') {
      const data = { name, code: derivedCode, sortOrder, status };
      if (id) await prisma.assetType.update({ where: { id }, data });
      else await prisma.assetType.create({ data });
    } else if (kind === 'timeframe') {
      const data = { name, code: derivedCode, sortOrder, status };
      if (id) await prisma.timeframe.update({ where: { id }, data });
      else await prisma.timeframe.create({ data });
    } else if (kind === 'setupTag') {
      const data = { name, category: category?.trim() || 'Other', status };
      if (id) await prisma.setupTag.update({ where: { id }, data });
      else await prisma.setupTag.create({ data });
    } else {
      return { ok: false, error: 'Unknown reference type' };
    }
    revalidateAdmin();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setReferenceStatusAction(formData: FormData): Promise<AdminResult> {
  const kind = String(formData.get('kind') ?? '') as ReferenceKind | 'team' | 'instrument';
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  if (!id || !['ACTIVE', 'INACTIVE'].includes(status)) return { ok: false, error: 'Invalid request' };
  try {
    switch (kind) {
      case 'assetType': await prisma.assetType.update({ where: { id }, data: { status } }); break;
      case 'timeframe': await prisma.timeframe.update({ where: { id }, data: { status } }); break;
      case 'setupTag': await prisma.setupTag.update({ where: { id }, data: { status } }); break;
      case 'team': await prisma.team.update({ where: { id }, data: { status } }); break;
      case 'instrument': await prisma.instrument.update({ where: { id }, data: { status } }); break;
      default: return { ok: false, error: 'Unknown type' };
    }
    revalidateAdmin();
    revalidatePath('/instruments');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
