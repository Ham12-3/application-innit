import OpenAI from 'openai';

const MODEL = process.env.LLM_MODEL || 'gpt-4o-mini';

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not set');
    }
    client = new OpenAI({ apiKey });
  }
  return client;
}

export interface ProfileInput {
  baseCvText: string;
  skills: string[];
  experience: string;
  additionalInfo?: string | null;
}

export interface JobInput {
  title: string;
  company: string;
  location: string | null;
  description: string;
}

export interface ScoreResult {
  score: number;
  reasoning: string;
}

const SYSTEM_PROMPT = `You are a hiring-signal scoring assistant. You evaluate how well a candidate matches a specific job posting.

Return a JSON object with exactly two keys:
- "score": integer 0-100. 0 means no fit at all; 100 means perfect fit.
- "reasoning": one short paragraph (max 3 sentences) explaining the score. Be specific — cite concrete skills/experience overlap or gaps.

Scoring rubric:
- 90-100: candidate has direct experience in every required area.
- 75-89: strong fit — most requirements met, gaps are minor or adjacent.
- 60-74: partial fit — core skills match but meaningful gaps remain.
- 40-59: weak fit — some transferable skills, but role is a stretch.
- 0-39: poor fit — role is outside candidate's background.

Be honest. Do not inflate scores. If a role is obviously senior and the candidate is junior (or vice versa), dock points.`;

function buildUserPrompt(profile: ProfileInput, job: JobInput): string {
  const desc = job.description.length > 3000
    ? job.description.slice(0, 3000) + '…'
    : job.description;
  return `CANDIDATE PROFILE
================
CV:
${profile.baseCvText}

Skills: ${profile.skills.join(', ') || '(none listed)'}

Experience: ${profile.experience || '(none listed)'}${profile.additionalInfo ? `\n\nAdditional info: ${profile.additionalInfo}` : ''}

JOB POSTING
===========
Title: ${job.title}
Company: ${job.company}
Location: ${job.location || '(unspecified)'}

Description:
${desc || '(no description available)'}`;
}

export async function scoreJobFit(profile: ProfileInput, job: JobInput): Promise<ScoreResult> {
  const resp = await getClient().chat.completions.create({
    model: MODEL,
    response_format: { type: 'json_object' },
    temperature: 0.2,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(profile, job) },
    ],
  });

  const raw = resp.choices[0]?.message?.content ?? '{}';
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`LLM returned non-JSON: ${raw.slice(0, 200)}`);
  }

  const p = parsed as { score?: unknown; reasoning?: unknown };
  const score = typeof p.score === 'number' ? Math.max(0, Math.min(100, Math.round(p.score))) : NaN;
  const reasoning = typeof p.reasoning === 'string' ? p.reasoning.trim() : '';

  if (Number.isNaN(score)) {
    throw new Error(`LLM score missing or invalid: ${raw.slice(0, 200)}`);
  }

  return { score, reasoning };
}
