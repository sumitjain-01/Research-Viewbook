import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { AdminUserList } from './admin-user-list';
import { TeamStrategyManager } from './team-strategy-manager';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const session = await getServerSession(authOptions);
  if ((session?.user as any)?.role !== 'ADMIN') redirect('/');

  const [users, teamStrategies] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      select: {
        id: true, name: true, email: true, role: true, title: true,
        status: true, avatarColor: true, passwordHash: true, mustChangePassword: true,
        createdAt: true,
      },
    }),
    prisma.strategy.findMany({
      where: { isTeamStrategy: true, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { views: true } } },
    }),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-bold">Admin Panel</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Manage analysts, team strategies, and access</p>
      </div>

      <TeamStrategyManager initialStrategies={teamStrategies.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        viewCount: s._count.views,
      }))} />

      <AdminUserList users={users.map((u) => ({ ...u, hasPassword: !!u.passwordHash, mustChangePassword: u.mustChangePassword }))} />
    </div>
  );
}
