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
  if (!profile || !profile.fullName || !profile.phone) {
    return NextResponse.json(
      { error: 'Fill in your profile (full name + phone) before retrying applies.' },
      { status: 400 }
    );
  }

  // Apply-stage failures only: status=FAILED with failureReason starting with
  // "apply:" (set by handleApply) or status=TAILORED (crashed mid-submit).
  // Must still meet apply preconditions (score ≥ 85, greenhouse source).
  const candidates = await prisma.application.findMany({
    where: {
      userId: session.user.id,
      score: { gte: MIN_SCORE },
      job: { source: 'greenhouse' },
      OR: [
        { status: 'FAILED', failureReason: { startsWith: 'apply' } },
        { status: 'TAILORED' },
      ],
    },
    orderBy: [{ updatedAt: 'desc' }],
    take: BATCH_SIZE,
    include: { job: true },
  });

  if (candidates.length === 0) {
    return NextResponse.json(
      { error: 'No apply-stage failures to retry.' },
      { status: 400 }
    );
  }

  // Reset them to SCORED so the apply worker's precondition check passes.
  await prisma.application.updateMany({
    where: { id: { in: candidates.map((c) => c.id) } },
    data: { status: 'SCORED', failureReason: null },
  });

  const queue = getApplyQueue();
  await Promise.all(
    candidates.map((a, i) =>
      queue.add(
        'apply',
        { userId: session.user.id, applicationId: a.id },
        {
          delay: i * (15000 + Math.floor(Math.random() * 15000)),
          removeOnComplete: 200,
          removeOnFail: 50,
        }
      )
    )
  );

  return NextResponse.json({
    retried: candidates.length,
    minScore: MIN_SCORE,
    jobs: candidates.map((c) => ({
      id: c.id,
      score: c.score,
      company: c.job.company,
      title: c.job.title,
    })),
  });
}
