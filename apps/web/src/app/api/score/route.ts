import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '../auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { getScoreQueue } from '@/lib/queues';

const BATCH_SIZE = 25;

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const profile = await prisma.profile.findUnique({
    where: { userId: session.user.id },
  });
  if (!profile) {
    return NextResponse.json(
      { error: 'Fill in your profile (CV, skills, experience) on /dashboard/profile before scoring.' },
      { status: 400 }
    );
  }

  const pending = await prisma.application.findMany({
    where: { userId: session.user.id, status: 'DISCOVERED' },
    orderBy: { createdAt: 'asc' },
    take: BATCH_SIZE,
    select: { id: true },
  });

  if (pending.length === 0) {
    return NextResponse.json({ error: 'No DISCOVERED applications pending scoring.' }, { status: 400 });
  }

  const queue = getScoreQueue();
  await Promise.all(
    pending.map(a =>
      queue.add('score', { userId: session.user.id, applicationId: a.id }, {
        removeOnComplete: 200,
        removeOnFail: 50,
      })
    )
  );

  return NextResponse.json({ enqueued: pending.length, batchSize: BATCH_SIZE });
}
