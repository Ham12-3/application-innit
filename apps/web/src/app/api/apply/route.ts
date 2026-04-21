import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '../auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { getApplyQueue } from '@/lib/queues';

const BATCH_SIZE = 5;
const MIN_SCORE = Number(process.env.MIN_SCORE_TO_APPLY ?? 85);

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
      { error: 'Fill in your profile before applying.' },
      { status: 400 }
    );
  }
  if (!profile.fullName || !profile.phone) {
    return NextResponse.json(
      { error: 'Add your full name and phone on /dashboard/profile — required for apply forms.' },
      { status: 400 }
    );
  }

  const candidates = await prisma.application.findMany({
    where: {
      userId: session.user.id,
      status: 'SCORED',
      score: { gte: MIN_SCORE },
      job: { source: 'greenhouse' },
    },
    orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
    take: BATCH_SIZE,
    include: { job: true },
  });

  if (candidates.length === 0) {
    return NextResponse.json(
      {
        error: `No Greenhouse jobs with score >= ${MIN_SCORE} waiting to apply. Score more jobs first, or lower MIN_SCORE_TO_APPLY.`,
      },
      { status: 400 }
    );
  }

  const queue = getApplyQueue();
  const spaced = candidates.map((a, i) =>
    queue.add(
      'apply',
      { userId: session.user.id, applicationId: a.id },
      {
        // 15-30s spacing between submissions
        delay: i * (15000 + Math.floor(Math.random() * 15000)),
        removeOnComplete: 200,
        removeOnFail: 50,
      }
    )
  );
  await Promise.all(spaced);

  return NextResponse.json({
    enqueued: candidates.length,
    minScore: MIN_SCORE,
    jobs: candidates.map(c => ({
      id: c.id,
      score: c.score,
      company: c.job.company,
      title: c.job.title,
    })),
  });
}
