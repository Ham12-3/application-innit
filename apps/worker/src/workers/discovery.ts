import { Worker, Job as BullJob, Queue } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaClient, ApplicationStatus } from '@prisma/client';
import { scrapeGreenhouse, RawJob } from '../scrapers/greenhouse';
import { scrapeLever } from '../scrapers/lever';
import { scrapeAshby } from '../scrapers/ashby';

const redisConnection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379');
const prisma = new PrismaClient();
const scoreQueue = new Queue('score-queue', { connection: redisConnection });

export const discoverWorker = new Worker('discover-queue', async (bullJob: BullJob) => {
  const { userId, configs } = bullJob.data;
  console.log(`[DiscoverWorker] Starting discovery for user ${userId}`);

  // Expanded targets with multiple ATS types
  const targets = [
    { slug: 'affirm', ats: 'greenhouse' },
    { slug: 'cloudflare', ats: 'greenhouse' },
    { slug: 'databricks', ats: 'greenhouse' },
    { slug: 'stripe', ats: 'lever' },
    { slug: 'palantir', ats: 'lever' },
    { slug: 'perplexity', ats: 'ashby' },
    { slug: 'ramp', ats: 'ashby' },
  ];

  for (const target of targets) {
    let rawJobs: RawJob[] = [];
    
    if (target.ats === 'greenhouse') {
      rawJobs = await scrapeGreenhouse(target.slug);
    } else if (target.ats === 'lever') {
      rawJobs = await scrapeLever(target.slug);
    } else if (target.ats === 'ashby') {
      rawJobs = await scrapeAshby(target.slug);
    }

    for (const raw of rawJobs) {
      // Basic filter: does the title match any of the user's queries?
      const isMatch = configs.some((config: any) => 
        raw.title.toLowerCase().includes(config.query.toLowerCase())
      );

      if (!isMatch) continue;

      // 1. Create or update the global Job entry
      const dbJob = await prisma.job.upsert({
        where: { externalId: raw.externalId },
        update: {
          title: raw.title,
          location: raw.location,
          description: raw.description,
        },
        create: {
          externalId: raw.externalId,
          title: raw.title,
          company: raw.company,
          location: raw.location,
          url: raw.url,
          source: target.ats.charAt(0).toUpperCase() + target.ats.slice(1), // Normalized source name
          description: raw.description,
        }
      });

      // 2. Link user to job
      const application = await prisma.application.upsert({
        where: {
          userId_jobId: { userId, jobId: dbJob.id }
        },
        update: {}, 
        create: {
          userId,
          jobId: dbJob.id,
          status: ApplicationStatus.DISCOVERED
        }
      });

      // 3. Enqueue for scoring if it was just discovered
      if (application.status === ApplicationStatus.DISCOVERED) {
        await scoreQueue.add(`score-${userId}-${dbJob.id}`, {
          userId,
          jobId: dbJob.id
        });
      }
    }
  }

  console.log(`[DiscoverWorker] Completed discovery for user ${userId}`);
}, { connection: redisConnection });
