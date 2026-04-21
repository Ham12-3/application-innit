import { Worker, Job as BullJob } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaClient, ApplicationStatus } from '@prisma/client';
import { chromium } from 'playwright';

const redisConnection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379');
const prisma = new PrismaClient();

export const applyWorker = new Worker('apply-queue', async (bullJob: BullJob) => {
  const { userId, jobId } = bullJob.data;
  console.log(`[ApplyWorker] Starting auto-apply for job ${jobId} for user ${userId}`);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { profile: true }
  });

  const job = await prisma.job.findUnique({
    where: { id: jobId }
  });

  if (!user?.profile || !job) {
    console.error(`[ApplyWorker] Missing data for apply: User=${userId}, Job=${jobId}`);
    return;
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    // Navigate to the Greenhouse/Lever application URL
    await page.goto(job.url, { waitUntil: 'networkidle' });

    console.log(`[ApplyWorker] Filling form for ${job.title} at ${job.company}`);

    // Greenhouse example logic (Simplified)
    if (job.source === 'Greenhouse') {
      await page.fill('#first_name', 'John'); // Placeholder for user data
      await page.fill('#last_name', 'Doe');
      await page.fill('#email', user.email);
      await page.fill('#phone', '1234567890');
      
      // Submit (Dry run / Example)
      // await page.click('#submit_app');
      console.log(`[ApplyWorker] Form filled successfully (Simulated submit)`);
    }

    await prisma.application.update({
      where: {
        userId_jobId: { userId, jobId }
      },
      data: {
        status: ApplicationStatus.APPLIED
      }
    });

  } catch (error: any) {
    console.error(`[ApplyWorker] Error applying to job ${jobId}:`, error);
    await prisma.application.update({
      where: {
        userId_jobId: { userId, jobId }
      },
      data: {
        status: ApplicationStatus.FAILED,
        failureReason: error.message
      }
    });
  } finally {
    await browser.close();
  }

}, { connection: redisConnection });
