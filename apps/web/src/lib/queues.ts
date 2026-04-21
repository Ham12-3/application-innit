import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const globalForQueues = globalThis as unknown as {
  redis: IORedis | undefined;
  discoverQueue: Queue | undefined;
  scoreQueue: Queue | undefined;
  applyQueue: Queue | undefined;
};

function getRedis(): IORedis {
  if (!globalForQueues.redis) {
    globalForQueues.redis = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
      maxRetriesPerRequest: null,
    });
  }
  return globalForQueues.redis;
}

export function getDiscoverQueue(): Queue {
  if (!globalForQueues.discoverQueue) {
    globalForQueues.discoverQueue = new Queue('discover-queue', { connection: getRedis() });
  }
  return globalForQueues.discoverQueue;
}

export function getScoreQueue(): Queue {
  if (!globalForQueues.scoreQueue) {
    globalForQueues.scoreQueue = new Queue('score-queue', { connection: getRedis() });
  }
  return globalForQueues.scoreQueue;
}

export function getApplyQueue(): Queue {
  if (!globalForQueues.applyQueue) {
    globalForQueues.applyQueue = new Queue('apply-queue', { connection: getRedis() });
  }
  return globalForQueues.applyQueue;
}
