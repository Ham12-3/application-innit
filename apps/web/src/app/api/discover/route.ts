import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '../auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { getDiscoverQueue } from '@/lib/queues';

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const configs = await prisma.searchConfig.findMany({
    where: { userId: session.user.id, isActive: true },
  });

  if (configs.length === 0) {
    return NextResponse.json(
      { error: 'No active search configs. Add one on the Search Settings page first.' },
      { status: 400 }
    );
  }

  const queue = getDiscoverQueue();
  const enqueued = await Promise.all(
    configs.map(c =>
      queue.add('discover', { userId: session.user.id, searchConfigId: c.id }, {
        removeOnComplete: 100,
        removeOnFail: 50,
      })
    )
  );

  return NextResponse.json({
    enqueued: enqueued.length,
    configs: configs.map(c => ({ id: c.id, query: c.query })),
  });
}
