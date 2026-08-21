import { PageHeader } from '@/components/app-shell';
import { AdminSettings, type AdminData } from '@/components/admin-settings';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings — Research Viewbook' };

export default async function SettingsPage() {
  const [org, users, teams, instruments, assetTypes, timeframes, setupTags] = await Promise.all([
    prisma.organization.findFirst(),
    prisma.user.findMany({
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      include: { memberships: true, _count: { select: { views: true } } },
    }),
    prisma.team.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { members: true } } } }),
    prisma.instrument.findMany({
      orderBy: [{ status: 'asc' }, { ticker: 'asc' }],
      include: { assetType: true, _count: { select: { views: true } } },
    }),
    prisma.assetType.findMany({ orderBy: { sortOrder: 'asc' }, include: { _count: { select: { instruments: true } } } }),
    prisma.timeframe.findMany({ orderBy: { sortOrder: 'asc' }, include: { _count: { select: { versions: true } } } }),
    prisma.setupTag.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }], include: { _count: { select: { versions: true } } } }),
  ]);

  const data: AdminData = {
    organization: org ? { id: org.id, name: org.name } : null,
    users: users.map((u) => ({
      id: u.id, name: u.name, email: u.email, role: u.role, title: u.title, status: u.status,
      avatarColor: u.avatarColor, teamIds: u.memberships.map((m) => m.teamId), viewCount: u._count.views,
    })),
    teams: teams.map((t) => ({ id: t.id, name: t.name, description: t.description, status: t.status, memberCount: t._count.members })),
    instruments: instruments.map((i) => ({
      id: i.id, ticker: i.ticker, name: i.name, assetTypeId: i.assetTypeId, assetTypeName: i.assetType.name,
      exchange: i.exchange, market: i.market, currency: i.currency, sector: i.sector, country: i.country,
      aliases: i.aliases, yahooTicker: i.yahooTicker, status: i.status, viewCount: i._count.views,
    })),
    assetTypes: assetTypes.map((a) => ({ id: a.id, name: a.name, code: a.code, sortOrder: a.sortOrder, status: a.status, usageCount: a._count.instruments })),
    timeframes: timeframes.map((t) => ({ id: t.id, name: t.name, code: t.code, sortOrder: t.sortOrder, status: t.status, usageCount: t._count.versions })),
    setupTags: setupTags.map((t) => ({ id: t.id, name: t.name, category: t.category, status: t.status, usageCount: t._count.versions })),
  };

  return (
    <>
      <PageHeader
        title="Settings"
        description="Everything the desk can change without a deployment: analysts, teams, instruments and the reference vocabularies."
      />
      <div className="p-4 md:p-6">
        <AdminSettings data={data} />
      </div>
    </>
  );
}
