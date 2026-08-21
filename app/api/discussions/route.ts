import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Discussions for an instrument, newest first — used by the view editor. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const instrumentId = searchParams.get('instrumentId');
  if (!instrumentId) return NextResponse.json([]);
  try {
    const discussions = await prisma.discussion.findMany({
      where: { instrumentId },
      orderBy: { discussionDate: 'desc' },
      take: 25,
      select: { id: true, title: true, discussionDate: true },
    });
    return NextResponse.json(discussions);
  } catch {
    return NextResponse.json({ error: 'Could not load discussions' }, { status: 500 });
  }
}
