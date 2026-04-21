import OpenAI from 'openai';

const TAILOR_MODEL = process.env.TAILOR_MODEL || 'gpt-4o';

let client: OpenAI | null = null;
function getClient(): OpenAI {
  if (!client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is not set');
    client = new OpenAI({ apiKey });
  }
  return client;
}

export interface TailorProfile {
  fullName: string | null;
  baseCvText: string;
  skills: string[];
  experience: string;
  additionalInfo: string | null;
}

export interface TailorJob {
  title: string;
  company: string;
  location: string | null;
  description: string;
}

export interface TailoredDocuments {
  cvMarkdown: string;
  coverLetter: string;
}

const CV_SYSTEM = `You are a career-coach assistant. You rewrite a candidate's CV in Markdown, tailored to a specific job posting.

Rules:
- Keep every fact truthful. Never invent experience, dates, or metrics not present in the source CV.
- Reorder, emphasize, and rephrase. That is the whole job.
- Use standard CV sections in this order: Summary, Skills, Experience, Education, Projects (omit empty sections).
- Use bullet points for Experience and Projects. Lead each bullet with a strong action verb and, where the source has them, keep concrete metrics.
- Prioritize items that match the job's requirements. Compress items that don't.
- Length: fit on one page. No headers larger than H2. No emojis.
- Output only the Markdown CV — no preamble, no trailing commentary.`;

const COVER_SYSTEM = `You are a career-coach assistant. You write short, specific cover letters.

Rules:
- 3 paragraphs, ~250 words total.
- Paragraph 1: why this company, this role. Reference something concrete about them (pulled from the job description) to prove it's not boilerplate.
- Paragraph 2: 2-3 pieces of the candidate's background that directly map to the role's requirements. Be specific about what they did, not what they're "passionate about".
- Paragraph 3: one-sentence close, polite and warm.
- No em dashes. No "I am writing to express my interest in". No "as a passionate/driven/results-oriented".
- Never invent experience the candidate doesn't have.
- Output plain text only — no greeting header ("Dear Hiring Manager") and no signature.`;

function profileBlock(p: TailorProfile): string {
  return [
    `Name: ${p.fullName || '(not provided)'}`,
    '',
    'Source CV:',
    p.baseCvText,
    '',
    `Skills: ${p.skills.join(', ') || '(none listed)'}`,
    '',
    `Experience summary: ${p.experience || '(none listed)'}`,
    p.additionalInfo ? `\nAdditional info: ${p.additionalInfo}` : '',
  ].join('\n');
}

function jobBlock(j: TailorJob): string {
  const desc = j.description.length > 4000 ? j.description.slice(0, 4000) + '…' : j.description;
  return [
    `Title: ${j.title}`,
    `Company: ${j.company}`,
    `Location: ${j.location || '(unspecified)'}`,
    '',
    'Description:',
    desc || '(no description available)',
  ].join('\n');
}

export async function tailor(
  profile: TailorProfile,
  job: TailorJob
): Promise<TailoredDocuments> {
  const openai = getClient();
  const userPrompt = `CANDIDATE\n=========\n${profileBlock(profile)}\n\nJOB\n===\n${jobBlock(job)}`;

  const [cvResp, coverResp] = await Promise.all([
    openai.chat.completions.create({
      model: TAILOR_MODEL,
      temperature: 0.3,
      messages: [
        { role: 'system', content: CV_SYSTEM },
        { role: 'user', content: userPrompt },
      ],
    }),
    openai.chat.completions.create({
      model: TAILOR_MODEL,
      temperature: 0.4,
      messages: [
        { role: 'system', content: COVER_SYSTEM },
        { role: 'user', content: userPrompt },
      ],
    }),
  ]);

  const cvMarkdown = (cvResp.choices[0]?.message?.content ?? '').trim();
  const coverLetter = (coverResp.choices[0]?.message?.content ?? '').trim();

  if (!cvMarkdown || !coverLetter) {
    throw new Error('Tailor: LLM returned empty CV or cover letter');
  }
  return { cvMarkdown, coverLetter };
}
