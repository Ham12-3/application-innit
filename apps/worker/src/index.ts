import { config as loadEnv } from 'dotenv';
import { resolve } from 'path';
loadEnv({ path: resolve(__dirname, '../../../.env') });

// Force blocking (synchronous) stdout so logs aren't buffered when the worker
// runs as a turbo/ts-node-dev subprocess on Windows. Without this, each line
// sits in Node's write buffer until process exit.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const stdoutHandle = (process.stdout as any)._handle;
if (stdoutHandle?.setBlocking) stdoutHandle.setBlocking(true);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const stderrHandle = (process.stderr as any)._handle;
if (stderrHandle?.setBlocking) stderrHandle.setBlocking(true);

import { Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { discoverJobs, ScrapedJob } from './scrapers';
import { scoreJobFit } from './llm';
import { tailor } from './tailor';
import { renderMarkdownCvToPdf } from './pdf';
import { submitApplication } from './apply';
import { writeFile, mkdir, stat } from 'fs/promises';
import { join } from 'path';

async function fileExists(p: string): Promise<boolean> {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

const redisConnection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

interface DiscoverJobData {
  userId: string;
  searchConfigId: string;
}

async function handleDiscover(job: Job<DiscoverJobData>) {
  const { userId, searchConfigId } = job.data;
  console.log(`[discover] user=${userId} config=${searchConfigId}`);

  const config = await prisma.searchConfig.findUnique({
    where: { id: searchConfigId },
  });
  if (!config || config.userId !== userId) {
    console.warn(`[discover] search config ${searchConfigId} not found for user ${userId}`);
    return { matched: 0, persisted: 0 };
  }

  const matches = await discoverJobs({
    query: config.query,
    location: config.location,
  });

  let persisted = 0;
  for (const scraped of matches) {
    try {
      const saved = await upsertJobAndApplication(scraped, userId);
      if (saved) persisted++;
    } catch (err) {
      console.warn(`[discover] failed to persist ${scraped.externalId}:`, (err as Error).message);
    }
  }

  console.log(`[discover] user=${userId} done: ${matches.length} matched, ${persisted} newly persisted`);
  return { matched: matches.length, persisted };
}

async function upsertJobAndApplication(scraped: ScrapedJob, userId: string): Promise<boolean> {
  const job = await prisma.job.upsert({
    where: { externalId: scraped.externalId },
    create: {
      externalId: scraped.externalId,
      title: scraped.title,
      company: scraped.company,
      location: scraped.location || null,
      description: scraped.description,
      url: scraped.url,
      source: scraped.source,
    },
    update: {
      title: scraped.title,
      location: scraped.location || null,
      description: scraped.description,
      url: scraped.url,
    },
  });

  // Check-then-create so we can reliably count brand-new rows for the user.
  const existing = await prisma.application.findUnique({
    where: { userId_jobId: { userId, jobId: job.id } },
    select: { id: true },
  });
  if (existing) return false;

  await prisma.application.create({
    data: { userId, jobId: job.id, status: 'DISCOVERED' },
  });
  return true;
}

new Worker<DiscoverJobData>('discover-queue', handleDiscover, {
  connection: redisConnection,
  concurrency: 2,
});

interface ScoreJobData {
  userId: string;
  applicationId: string;
}

async function handleScore(job: Job<ScoreJobData>) {
  const { userId, applicationId } = job.data;
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { job: true, user: { include: { profile: true } } },
  });
  if (!application || application.userId !== userId) {
    console.warn(`[score] application ${applicationId} not found for user ${userId}`);
    return { skipped: true };
  }
  if (!application.user.profile) {
    console.warn(`[score] user ${userId} has no profile — can't score`);
    await prisma.application.update({
      where: { id: applicationId },
      data: { status: 'FAILED', failureReason: 'No profile — fill in /dashboard/profile before scoring' },
    });
    return { skipped: true, reason: 'no_profile' };
  }

  const profile = application.user.profile;
  const j = application.job;
  console.log(`[score] user=${userId} app=${applicationId} ${j.company}:${j.title}`);

  try {
    const { score, reasoning } = await scoreJobFit(
      { baseCvText: profile.baseCvText, skills: profile.skills, experience: profile.experience, additionalInfo: profile.additionalInfo },
      { title: j.title, company: j.company, location: j.location, description: j.description }
    );
    await prisma.application.update({
      where: { id: applicationId },
      data: { score, scoreReasoning: reasoning, status: 'SCORED' },
    });
    console.log(`[score] app=${applicationId} → ${score}`);
    return { score };
  } catch (err) {
    const message = (err as Error).message;
    console.warn(`[score] app=${applicationId} failed: ${message}`);
    await prisma.application.update({
      where: { id: applicationId },
      data: { status: 'FAILED', failureReason: `scoring: ${message}`.slice(0, 500) },
    });
    throw err;
  }
}

new Worker<ScoreJobData>('score-queue', handleScore, {
  connection: redisConnection,
  concurrency: 3,
});

interface ApplyJobData {
  userId: string;
  applicationId: string;
  /** If true, open a visible browser and pause for a human to complete CAPTCHA + submit. */
  manualMode?: boolean;
}

const APPLY_OUTPUT_DIR =
  process.env.APPLICATIONS_DIR || join(__dirname, '..', '..', '..', 'applications');

async function handleApply(job: Job<ApplyJobData>) {
  const { userId, applicationId, manualMode } = job.data;
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { job: true, user: { include: { profile: true } } },
  });
  if (!application || application.userId !== userId) {
    console.warn(`[apply] application ${applicationId} not found for user ${userId}`);
    return { skipped: true };
  }

  const profile = application.user.profile;
  const jobRow = application.job;

  if (!profile) {
    await prisma.application.update({
      where: { id: applicationId },
      data: { status: 'FAILED', failureReason: 'No profile — fill in /dashboard/profile' },
    });
    return { skipped: true, reason: 'no_profile' };
  }
  if (!profile.fullName || !profile.phone) {
    await prisma.application.update({
      where: { id: applicationId },
      data: {
        status: 'FAILED',
        failureReason: 'Profile missing fullName or phone — required for apply',
      },
    });
    return { skipped: true, reason: 'incomplete_profile' };
  }
  if (application.score === null || application.score < 85) {
    await prisma.application.update({
      where: { id: applicationId },
      data: {
        status: 'SKIPPED',
        failureReason: `score ${application.score ?? 'null'} below apply threshold (85)`,
      },
    });
    return { skipped: true, reason: 'below_threshold' };
  }

  console.log(`[apply] ${jobRow.company}:${jobRow.title} (score=${application.score})`);

  const appDir = join(APPLY_OUTPUT_DIR, userId, applicationId);
  await mkdir(appDir, { recursive: true });
  const cvPdfPath = join(appDir, 'cv.pdf');
  const coverPath = join(appDir, 'cover_letter.txt');
  const screenshotPath = join(appDir, 'submitted.png');

  try {
    // If the CV + cover letter already exist on disk (e.g. a previous run
    // reached TAILORED before failing), reuse them — don't burn another
    // gpt-4o tailoring call.
    const docsExist =
      application.tailoredCvPath && application.tailoredCoverPath &&
      (await fileExists(application.tailoredCvPath)) &&
      (await fileExists(application.tailoredCoverPath));

    let tailoredCoverLetter: string;
    if (docsExist) {
      console.log(`[apply] reusing existing tailored docs for ${applicationId}`);
      const { readFile } = await import('fs/promises');
      tailoredCoverLetter = await readFile(application.tailoredCoverPath!, 'utf-8');
    } else {
      // 1. Tailor docs.
      const tailored = await tailor(
        {
          fullName: profile.fullName,
          baseCvText: profile.baseCvText,
          skills: profile.skills,
          experience: profile.experience,
          additionalInfo: profile.additionalInfo,
        },
        {
          title: jobRow.title,
          company: jobRow.company,
          location: jobRow.location,
          description: jobRow.description,
        }
      );
      await writeFile(coverPath, tailored.coverLetter, 'utf-8');
      // 2. Render CV PDF.
      await renderMarkdownCvToPdf(tailored.cvMarkdown, cvPdfPath);
      // 3. Mark TAILORED so the artifacts survive if apply crashes later.
      await prisma.application.update({
        where: { id: applicationId },
        data: {
          status: 'TAILORED',
          tailoredCvPath: cvPdfPath,
          tailoredCoverPath: coverPath,
        },
      });
      tailoredCoverLetter = tailored.coverLetter;
    }

    // 4. Submit (real).
    const outcome = await submitApplication(
      {
        title: jobRow.title,
        company: jobRow.company,
        url: jobRow.url,
        externalId: jobRow.externalId,
        description: jobRow.description,
        source: jobRow.source,
        location: jobRow.location,
      },
      {
        fullName: profile.fullName,
        email: application.user.email,
        phone: profile.phone,
        baseCvText: profile.baseCvText,
        skills: profile.skills,
        experience: profile.experience,
      },
      cvPdfPath,
      tailoredCoverLetter,
      screenshotPath,
      { manualMode }
    );

    if (outcome.success) {
      await prisma.application.update({
        where: { id: applicationId },
        data: { status: 'APPLIED', failureReason: null },
      });
      console.log(`[apply] ${jobRow.company}:${jobRow.title} → APPLIED`);
      return { success: true };
    }

    await prisma.application.update({
      where: { id: applicationId },
      data: {
        status: 'FAILED',
        failureReason: `apply: ${outcome.reason}`.slice(0, 500),
      },
    });
    console.log(`[apply] ${jobRow.company}:${jobRow.title} → FAILED (${outcome.reason})`);
    return outcome;
  } catch (err) {
    const message = (err as Error).message;
    console.warn(`[apply] app=${applicationId} crashed: ${message}`);
    await prisma.application.update({
      where: { id: applicationId },
      data: {
        status: 'FAILED',
        failureReason: `apply crash: ${message}`.slice(0, 500),
      },
    });
    throw err;
  }
}

new Worker<ApplyJobData>('apply-queue', handleApply, {
  connection: redisConnection,
  concurrency: 1, // one real submission at a time — don't look like a bot
});

console.log('Workers are running...');
