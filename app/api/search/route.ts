import { NextResponse } from 'next/server';
import { search } from '@/lib/queries';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') ?? '').slice(0, 100);
  if (!q.trim()) {
    return NextResponse.json({ instruments: [], discussions: [], views: [], analysts: [] });
  }
  try {
    return NextResponse.json(await search(q));
  } catch {
    // Never surface database internals to the client.
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
