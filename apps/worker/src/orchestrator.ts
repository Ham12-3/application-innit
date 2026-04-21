import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaClient } from '@prisma/client';

const redisConnection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379');
const prisma = new PrismaClient();

const discoverQueue = new Queue('discover-queue', { connection: redisConnection });

export async function orchestrateDiscovery() {
  console.log('Orchestrator: Checking for users needing discovery...');
  
  const users = await prisma.user.findMany({
    include: {
      searchConfigs: {
        where: { isActive: true }
      }
    }
  });

  for (const user of users) {
    if (user.searchConfigs.length > 0) {
      console.log(`Enqueuing discovery for user ${user.id}`);
      await discoverQueue.add(`discover-${user.id}`, { 
        userId: user.id,
        configs: user.searchConfigs 
      });
    }
  }
}

// Run the orchestrator every hour (for example)
if (require.main === module) {
  setInterval(orchestrateDiscovery, 1000 * 60 * 60);
  orchestrateDiscovery();
}
