import { Worker, Job as BullJob, Queue } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaClient, ApplicationStatus } from '@prisma/client';
import axios from 'axios';

const redisConnection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379');
const prisma = new PrismaClient();
const applyQueue = new Queue('apply-queue', { connection: redisConnection });

async function getScoreFromLL(jobDescription: string, userProfile: any): Promise<{ score: number, reasoning: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.warn("No ANTHROPIC_API_KEY set, using mock scoring.");
    return { score: Math.floor(Math.random() * 100), reasoning: "Mock reasoning because API key is missing." };
  }

  try {
    const response = await axios.post('https://api.anthropic.com/v1/messages', {
      model: "claude-3-haiku-20240307",
      max_tokens: 500,
      messages: [{
        role: "user",
        content: `You are an expert recruiter. Compare the following job description with the user's profile.
        
        Job Description:
        ${jobDescription.substring(0, 3000)}
        
        User Profile (Skills & Experience):
        ${JSON.stringify(userProfile)}
        
        Analyze the match based on core skills, years of experience, and role requirements.
        Return a valid JSON object with:
        1. "score": An integer 0-100.
        2. "reasoning": A brief 2-3 sentence explanation of the score.
        
        Example: {"score": 85, "reasoning": "The user has 5 years of React experience which matches the 'Senior' requirement well, though they lack the mentioned AWS certification."}`
      }]
    }, {
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json'
      }
    });

    const text = response.data.content[0].text.trim();
    const jsonMatch = text.match(/\{.*\}/s);
    if (jsonMatch) {
      const data = JSON.parse(jsonMatch[0]);
      return {
        score: typeof data.score === 'number' ? data.score : 50,
        reasoning: data.reasoning || "No reasoning provided by AI."
      };
    }
    return { score: 50, reasoning: "Could not parse AI response." };
  } catch (error) {
    console.error("LLM scoring error:", error);
    return { score: 50, reasoning: "Error during LLM evaluation." };
  }
}

export const scoringWorker = new Worker('score-queue', async (bullJob: BullJob) => {
  const { userId, jobId } = bullJob.data;
  console.log(`[ScoringWorker] Scoring job ${jobId} for user ${userId}`);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { profile: true, searchConfigs: true }
  });

  const job = await prisma.job.findUnique({
    where: { id: jobId }
  });

  if (!user?.profile || !job) {
    console.error(`[ScoringWorker] Missing data for score: User=${userId}, Job=${jobId}`);
    return;
  }

  const result = await getScoreFromLL(job.description, user.profile);
  
  await prisma.application.update({
    where: {
      userId_jobId: { userId, jobId }
    },
    data: {
      score: result.score,
      scoreReasoning: result.reasoning,
      status: ApplicationStatus.SCORED
    }
  });

  // Check threshold
  const threshold = user.searchConfigs[0]?.minScoreThreshold || 70;
  
  if (result.score >= threshold) {
    console.log(`[ScoringWorker] Score ${result.score} >= ${threshold}. Enqueuing for auto-apply.`);
    await applyQueue.add(`apply-${userId}-${jobId}`, {
      userId,
      jobId
    });
  } else {
    console.log(`[ScoringWorker] Score ${result.score} < ${threshold}. Skipping.`);
  }

}, { connection: redisConnection });
