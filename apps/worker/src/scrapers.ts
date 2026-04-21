export type AtsKind = 'greenhouse' | 'lever' | 'ashby';

export interface ScrapedJob {
  source: AtsKind;
  company: string;
  externalId: string;
  title: string;
  location: string;
  url: string;
  description: string;
}

export interface Target {
  slug: string;
  ats: AtsKind;
}

// Curated company list across Greenhouse, Lever, and Ashby.
// Slugs that 404 at runtime are logged and skipped — including a slug that's
// no longer valid costs at most one HEAD request. So we over-include rather
// than under-include. Target: ~250+ companies with strong UK/EU representation.
export const DEFAULT_TARGETS: Target[] = [
  // =============================================================================
  // Greenhouse — US tech
  // =============================================================================
  { slug: 'airbnb', ats: 'greenhouse' },
  { slug: 'stripe', ats: 'greenhouse' },
  { slug: 'cloudflare', ats: 'greenhouse' },
  { slug: 'figma', ats: 'greenhouse' },
  { slug: 'anthropic', ats: 'greenhouse' },
  { slug: 'discord', ats: 'greenhouse' },
  { slug: 'databricks', ats: 'greenhouse' },
  { slug: 'datadog', ats: 'greenhouse' },
  { slug: 'coinbase', ats: 'greenhouse' },
  { slug: 'robinhood', ats: 'greenhouse' },
  { slug: 'pinterest', ats: 'greenhouse' },
  { slug: 'reddit', ats: 'greenhouse' },
  { slug: 'gitlab', ats: 'greenhouse' },
  { slug: 'dropbox', ats: 'greenhouse' },
  { slug: 'instacart', ats: 'greenhouse' },
  { slug: 'doordash', ats: 'greenhouse' },
  { slug: 'asana', ats: 'greenhouse' },
  { slug: 'roblox', ats: 'greenhouse' },
  { slug: 'twilio', ats: 'greenhouse' },
  { slug: 'plaid', ats: 'greenhouse' },
  { slug: 'affirm', ats: 'greenhouse' },
  { slug: 'github', ats: 'greenhouse' },
  { slug: 'airtable', ats: 'greenhouse' },
  { slug: 'okta', ats: 'greenhouse' },
  { slug: 'squarespace', ats: 'greenhouse' },
  { slug: 'hashicorp', ats: 'greenhouse' },
  { slug: 'mongodb', ats: 'greenhouse' },
  { slug: 'elastic', ats: 'greenhouse' },
  { slug: 'confluent', ats: 'greenhouse' },
  { slug: 'snowflakecomputing', ats: 'greenhouse' },
  { slug: 'segment', ats: 'greenhouse' },
  { slug: 'samsara', ats: 'greenhouse' },
  { slug: 'notion', ats: 'greenhouse' },
  { slug: 'lattice', ats: 'greenhouse' },
  { slug: 'mondaydotcom', ats: 'greenhouse' },
  { slug: 'miro', ats: 'greenhouse' },
  { slug: 'pagerduty', ats: 'greenhouse' },
  { slug: 'zendesk', ats: 'greenhouse' },
  { slug: 'docusign', ats: 'greenhouse' },
  { slug: 'zillow', ats: 'greenhouse' },
  { slug: 'wayfair', ats: 'greenhouse' },
  { slug: 'yelp', ats: 'greenhouse' },
  { slug: 'shopify', ats: 'greenhouse' },
  { slug: 'squareup', ats: 'greenhouse' },
  { slug: 'lyft', ats: 'greenhouse' },
  { slug: 'netflix', ats: 'greenhouse' },
  { slug: 'hulu', ats: 'greenhouse' },
  { slug: 'spotify', ats: 'greenhouse' },
  { slug: 'twitch', ats: 'greenhouse' },
  { slug: 'slack', ats: 'greenhouse' },
  { slug: 'zoom', ats: 'greenhouse' },
  { slug: 'box', ats: 'greenhouse' },
  { slug: 'pagerduty', ats: 'greenhouse' },
  { slug: 'webflow', ats: 'greenhouse' },
  { slug: 'thinkific', ats: 'greenhouse' },
  { slug: 'canva', ats: 'greenhouse' },
  { slug: 'unity3d', ats: 'greenhouse' },
  { slug: 'epicgames', ats: 'greenhouse' },
  { slug: 'duolingo', ats: 'greenhouse' },
  { slug: 'atlassian', ats: 'greenhouse' },
  { slug: 'hubspot', ats: 'greenhouse' },
  { slug: 'intercom', ats: 'greenhouse' },
  { slug: 'zapier', ats: 'greenhouse' },
  { slug: 'figmadesign', ats: 'greenhouse' },
  { slug: 'smartsheet', ats: 'greenhouse' },
  { slug: 'airtable', ats: 'greenhouse' },
  { slug: 'etsy', ats: 'greenhouse' },
  { slug: 'eventbrite', ats: 'greenhouse' },
  { slug: 'peloton', ats: 'greenhouse' },
  { slug: 'opendoor', ats: 'greenhouse' },
  { slug: 'sofi', ats: 'greenhouse' },
  { slug: 'chime', ats: 'greenhouse' },
  { slug: 'brex', ats: 'greenhouse' },
  { slug: 'rippling', ats: 'greenhouse' },
  { slug: 'gusto', ats: 'greenhouse' },
  { slug: 'pleo', ats: 'greenhouse' },
  { slug: 'flatiron', ats: 'greenhouse' },
  { slug: 'oscar', ats: 'greenhouse' },
  { slug: 'cohere', ats: 'greenhouse' },
  { slug: 'character', ats: 'greenhouse' },
  { slug: 'together', ats: 'greenhouse' },

  // =============================================================================
  // Greenhouse — UK / European tech (for London-based queries)
  // =============================================================================
  { slug: 'monzo', ats: 'greenhouse' },
  { slug: 'revolut', ats: 'greenhouse' },
  { slug: 'wise', ats: 'greenhouse' },
  { slug: 'starling', ats: 'greenhouse' },
  { slug: 'cleo', ats: 'greenhouse' },
  { slug: 'octopusenergy', ats: 'greenhouse' },
  { slug: 'deliveroo', ats: 'greenhouse' },
  { slug: 'gocardless', ats: 'greenhouse' },
  { slug: 'snyk', ats: 'greenhouse' },
  { slug: 'bulb', ats: 'greenhouse' },
  { slug: 'improbable', ats: 'greenhouse' },
  { slug: 'graphcore', ats: 'greenhouse' },
  { slug: 'thoughtmachine', ats: 'greenhouse' },
  { slug: 'cazoo', ats: 'greenhouse' },
  { slug: 'papercup', ats: 'greenhouse' },
  { slug: 'onfido', ats: 'greenhouse' },
  { slug: 'peak', ats: 'greenhouse' },
  { slug: 'lendinvest', ats: 'greenhouse' },
  { slug: 'checkout', ats: 'greenhouse' },
  { slug: 'truelayer', ats: 'greenhouse' },
  { slug: 'soldo', ats: 'greenhouse' },
  { slug: 'blockchaincom', ats: 'greenhouse' },
  { slug: 'n26', ats: 'greenhouse' },
  { slug: 'klarna', ats: 'greenhouse' },
  { slug: 'wolt', ats: 'greenhouse' },
  { slug: 'bolt', ats: 'greenhouse' },
  { slug: 'babbel', ats: 'greenhouse' },
  { slug: 'soundcloud', ats: 'greenhouse' },
  { slug: 'algolia', ats: 'greenhouse' },
  { slug: 'doctolib', ats: 'greenhouse' },
  { slug: 'bending-spoons', ats: 'greenhouse' },
  { slug: 'adyen', ats: 'greenhouse' },
  { slug: 'hellofresh', ats: 'greenhouse' },
  { slug: 'getyourguide', ats: 'greenhouse' },
  { slug: 'typeform', ats: 'greenhouse' },
  { slug: 'delivery-hero', ats: 'greenhouse' },
  { slug: 'cazooplc', ats: 'greenhouse' },

  // =============================================================================
  // Greenhouse — Finance / Quant / HFT
  // =============================================================================
  { slug: 'janestreet', ats: 'greenhouse' },
  { slug: 'twosigma', ats: 'greenhouse' },
  { slug: 'citadel', ats: 'greenhouse' },
  { slug: 'drwtrading', ats: 'greenhouse' },
  { slug: 'virtu', ats: 'greenhouse' },
  { slug: 'optiver', ats: 'greenhouse' },
  { slug: 'hudsonrivertrading', ats: 'greenhouse' },
  { slug: 'point72', ats: 'greenhouse' },
  { slug: 'imc', ats: 'greenhouse' },
  { slug: 'squarepoint', ats: 'greenhouse' },
  { slug: 'worldquant', ats: 'greenhouse' },
  { slug: 'man', ats: 'greenhouse' },
  { slug: 'flow-traders', ats: 'greenhouse' },
  { slug: 'sigtech', ats: 'greenhouse' },

  // =============================================================================
  // Greenhouse — Crypto / Web3
  // =============================================================================
  { slug: 'kraken', ats: 'greenhouse' },
  { slug: 'okx', ats: 'greenhouse' },
  { slug: 'bitgo', ats: 'greenhouse' },
  { slug: 'consensys', ats: 'greenhouse' },
  { slug: 'chainlink', ats: 'greenhouse' },
  { slug: 'ripple', ats: 'greenhouse' },
  { slug: 'circle', ats: 'greenhouse' },
  { slug: 'alchemy', ats: 'greenhouse' },

  // =============================================================================
  // Greenhouse — AI / ML
  // =============================================================================
  { slug: 'scaleai', ats: 'greenhouse' },
  { slug: 'runwayml', ats: 'greenhouse' },
  { slug: 'stability', ats: 'greenhouse' },
  { slug: 'adept-labs', ats: 'greenhouse' },
  { slug: 'poolside', ats: 'greenhouse' },
  { slug: 'cohere', ats: 'greenhouse' },
  { slug: 'huggingface', ats: 'greenhouse' },

  // =============================================================================
  // Greenhouse — consulting / media / other
  // =============================================================================
  { slug: 'buzzfeed', ats: 'greenhouse' },
  { slug: 'nytimes', ats: 'greenhouse' },
  { slug: 'vox', ats: 'greenhouse' },
  { slug: 'theathletic', ats: 'greenhouse' },
  { slug: 'dazn', ats: 'greenhouse' },
  { slug: 'disneystreaming', ats: 'greenhouse' },

  // =============================================================================
  // Lever — mixed
  // =============================================================================
  { slug: 'mistral', ats: 'lever' },
  { slug: 'runway', ats: 'lever' },
  { slug: 'replicate', ats: 'lever' },
  { slug: 'posthog', ats: 'lever' },
  { slug: 'linear', ats: 'lever' },
  { slug: 'netlify', ats: 'lever' },
  { slug: 'calm', ats: 'lever' },
  { slug: 'brex', ats: 'lever' },
  { slug: 'ramp', ats: 'lever' },
  { slug: 'snap', ats: 'lever' },
  { slug: 'plenty', ats: 'lever' },
  { slug: 'backbase', ats: 'lever' },
  { slug: 'palantir', ats: 'lever' },
  { slug: 'shopify', ats: 'lever' },
  { slug: 'stripe', ats: 'lever' },
  { slug: 'ebay', ats: 'lever' },
  { slug: 'mercari', ats: 'lever' },
  { slug: 'eventbrite', ats: 'lever' },
  { slug: 'kraken', ats: 'lever' },
  { slug: 'arkoselabs', ats: 'lever' },
  { slug: 'reserve', ats: 'lever' },
  { slug: 'twitch', ats: 'lever' },
  { slug: 'uber', ats: 'lever' },
  { slug: 'blend', ats: 'lever' },
  { slug: 'marshallwace', ats: 'lever' },

  // =============================================================================
  // Ashby — AI-heavy / dev tools / startups
  // =============================================================================
  { slug: 'vercel', ats: 'ashby' },
  { slug: 'supabase', ats: 'ashby' },
  { slug: 'neon', ats: 'ashby' },
  { slug: 'modal', ats: 'ashby' },
  { slug: 'clay', ats: 'ashby' },
  { slug: 'perplexity', ats: 'ashby' },
  { slug: 'retool', ats: 'ashby' },
  { slug: 'warp', ats: 'ashby' },
  { slug: 'cursor', ats: 'ashby' },
  { slug: 'harvey', ats: 'ashby' },
  { slug: 'openai', ats: 'ashby' },
  { slug: 'langchain', ats: 'ashby' },
  { slug: 'pinecone', ats: 'ashby' },
  { slug: 'ramp', ats: 'ashby' },
  { slug: 'mercury', ats: 'ashby' },
  { slug: 'loom', ats: 'ashby' },
  { slug: 'jasper', ats: 'ashby' },
  { slug: 'wandb', ats: 'ashby' },
  { slug: 'weights-biases', ats: 'ashby' },
  { slug: 'hugging-face', ats: 'ashby' },
  { slug: 'pika', ats: 'ashby' },
  { slug: 'linear', ats: 'ashby' },
  { slug: 'posthog', ats: 'ashby' },
  { slug: 'replicate', ats: 'ashby' },
  { slug: 'lovable', ats: 'ashby' },
  { slug: 'eleven-labs', ats: 'ashby' },
  { slug: 'elevenlabs', ats: 'ashby' },
  { slug: 'weaviate', ats: 'ashby' },
  { slug: 'deepmind', ats: 'ashby' },
  { slug: 'mercor', ats: 'ashby' },
  { slug: 'decagon', ats: 'ashby' },
  { slug: 'sierra', ats: 'ashby' },
  { slug: 'hebbia', ats: 'ashby' },
  { slug: 'glean', ats: 'ashby' },
  { slug: 'together-ai', ats: 'ashby' },
  { slug: 'fal', ats: 'ashby' },
  { slug: 'exa', ats: 'ashby' },
  { slug: 'windsurf', ats: 'ashby' },
  { slug: 'anysphere', ats: 'ashby' },
  { slug: 'zed-industries', ats: 'ashby' },
];

const TIMEOUT_MS = 20000;

async function fetchJson(url: string, init?: RequestInit): Promise<any | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      ...init,
      signal: ctrl.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'applypilot-worker/1.0',
        ...(init?.headers ?? {}),
      },
    });
    if (!resp.ok) {
      console.warn(`  fetch ${url} → ${resp.status}`);
      return null;
    }
    return await resp.json();
  } catch (err) {
    console.warn(`  fetch ${url} failed:`, (err as Error).message);
    return null;
  } finally {
    clearTimeout(t);
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchGreenhouse(slug: string): Promise<ScrapedJob[]> {
  const data = await fetchJson(
    `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`
  );
  if (!data?.jobs) return [];
  return data.jobs.map((job: any): ScrapedJob => ({
    source: 'greenhouse',
    company: slug,
    externalId: `greenhouse:${slug}:${job.id}`,
    title: job.title ?? '',
    location: job.location?.name ?? '',
    url: job.absolute_url ?? '',
    description: stripHtml(job.content ?? ''),
  }));
}

async function fetchLever(slug: string): Promise<ScrapedJob[]> {
  const data = await fetchJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
  if (!Array.isArray(data)) return [];
  return data.map((job: any): ScrapedJob => {
    const categories = job.categories ?? {};
    return {
      source: 'lever',
      company: slug,
      externalId: `lever:${slug}:${job.id}`,
      title: job.text ?? '',
      location: categories.location ?? '',
      url: job.hostedUrl ?? '',
      description: stripHtml(job.descriptionPlain ?? job.description ?? ''),
    };
  });
}

async function fetchAshby(slug: string): Promise<ScrapedJob[]> {
  const query = `
    query ApiJobBoardWithTeams($organizationHostedJobsPageName: String!) {
      jobBoard: jobBoardWithTeams(organizationHostedJobsPageName: $organizationHostedJobsPageName) {
        jobPostings {
          id
          title
          locationName
          employmentType
          secondaryLocations { locationName }
        }
      }
    }`;
  const data = await fetchJson(
    'https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobBoardWithTeams',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        operationName: 'ApiJobBoardWithTeams',
        variables: { organizationHostedJobsPageName: slug },
        query,
      }),
    }
  );
  const postings = data?.data?.jobBoard?.jobPostings ?? [];
  return postings.map((p: any): ScrapedJob => {
    const locs: string[] = [p.locationName].filter(Boolean);
    for (const sec of p.secondaryLocations ?? []) {
      if (sec?.locationName) locs.push(sec.locationName);
    }
    return {
      source: 'ashby',
      company: slug,
      externalId: `ashby:${slug}:${p.id}`,
      title: p.title ?? '',
      location: locs.join(', '),
      url: `https://jobs.ashbyhq.com/${slug}/${p.id}`,
      description: '',
    };
  });
}

export async function fetchTarget(target: Target): Promise<ScrapedJob[]> {
  switch (target.ats) {
    case 'greenhouse': return fetchGreenhouse(target.slug);
    case 'lever': return fetchLever(target.slug);
    case 'ashby': return fetchAshby(target.slug);
  }
}

export interface JobFilter {
  query: string;
  location?: string | null;
}

// Synonym groups — if the user types any of these, any other in the group also matches.
// Keeps the filter useful without giving up precision elsewhere.
const SYNONYM_GROUPS: string[][] = [
  ['intern', 'internship', 'placement', 'co-op', 'coop'],
  ['grad', 'graduate', 'new-grad', 'newgrad', 'early-career', 'earlycareer', 'entry-level', 'entrylevel'],
  ['engineer', 'engineering', 'developer', 'swe', 'sde'],
  ['ml', 'machine-learning', 'machinelearning', 'ai', 'artificial-intelligence'],
  ['frontend', 'front-end', 'front end'],
  ['backend', 'back-end', 'back end'],
  ['fullstack', 'full-stack', 'full stack'],
];

// Country-level lenience. If a user types a UK city and the job says "UK" /
// "United Kingdom" with no city, it's almost certainly a match worth showing.
const COUNTRY_SYNONYMS: Record<string, string[]> = {
  uk: ['uk', 'united kingdom', 'england', 'britain', 'gb'],
  usa: ['usa', 'united states', 'us', 'u.s.', 'u.s.a.', 'america'],
};
const UK_CITIES = [
  'london', 'manchester', 'edinburgh', 'glasgow', 'birmingham', 'bristol',
  'cambridge', 'oxford', 'leeds', 'sheffield', 'liverpool', 'cardiff', 'belfast',
];
const US_CITIES = [
  'new york', 'nyc', 'san francisco', 'sf', 'bay area', 'palo alto', 'mountain view',
  'seattle', 'boston', 'chicago', 'austin', 'los angeles', 'la ', 'denver', 'atlanta',
];

function tokensFor(raw: string): string[] {
  const out: string[] = [];
  const normalized = raw.toLowerCase();
  const words = normalized.split(/\s+/).filter(Boolean);
  for (const w of words) {
    // Short tokens (<=2 chars) like "ai" are skipped unless they have a synonym group match.
    if (w.length <= 2) {
      const group = SYNONYM_GROUPS.find(g => g.includes(w));
      if (group) out.push(...group);
      continue;
    }
    const group = SYNONYM_GROUPS.find(g => g.includes(w));
    out.push(...(group ?? [w]));
  }
  return out;
}

function escapeRegex(s: string): string {
  return s.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
}

function tokenMatchesText(token: string, text: string): boolean {
  // Match as a whole word so "intern" doesn't match "internal", "ml" doesn't
  // match "html", etc. Word boundaries use \b which handles hyphens and spaces.
  const re = new RegExp(`\\b${escapeRegex(token)}\\b`, 'i');
  if (re.test(text)) return true;
  // Forgive hyphen/space differences: "full-stack" ↔ "full stack" ↔ "fullstack".
  const compactToken = token.replace(/[-\s]/g, '');
  if (compactToken !== token) {
    const reCompact = new RegExp(`\\b${escapeRegex(compactToken)}\\b`, 'i');
    if (reCompact.test(text.replace(/[-\s]/g, ''))) return true;
  }
  return false;
}

function locationMatches(wantedRaw: string, actualRaw: string): boolean {
  const wanted = wantedRaw.toLowerCase().trim();
  const actual = actualRaw.toLowerCase().trim();
  if (!wanted) return true;
  if (!actual) return false; // user asked for a specific location; job has none

  // "remote" is special — if user specifies remote, only remote roles match.
  if (wanted.includes('remote')) return actual.includes('remote');

  // Direct substring match either way ("London" ↔ "London, UK").
  if (actual.includes(wanted) || wanted.includes(actual)) return true;

  // If the user named a UK/US city, also accept country-level hits.
  if (UK_CITIES.some(c => wanted.includes(c))) {
    if (COUNTRY_SYNONYMS.uk.some(s => actual.includes(s))) return true;
  }
  if (US_CITIES.some(c => wanted.includes(c))) {
    if (COUNTRY_SYNONYMS.usa.some(s => actual.includes(s))) return true;
  }
  return false;
}

export interface FilterStats {
  titleFiltered: number;
  locationFiltered: number;
}

export function matchesFilter(
  job: ScrapedJob,
  filter: JobFilter,
  stats?: FilterStats
): boolean {
  const title = job.title.toLowerCase();
  const expandedTokens = tokensFor(filter.query);
  if (expandedTokens.length === 0) {
    // no query — accept anything (still check location below)
  } else {
    // For each ORIGINAL query word, at least one of its expansions must appear.
    // Implementation: build groups, require at least one hit per group.
    const originalWords = filter.query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    for (const word of originalWords) {
      const group = SYNONYM_GROUPS.find(g => g.includes(word)) ?? [word];
      if (!group.some(t => tokenMatchesText(t, title))) {
        if (stats) stats.titleFiltered++;
        return false;
      }
    }
  }

  if (filter.location) {
    if (!locationMatches(filter.location, job.location)) {
      if (stats) stats.locationFiltered++;
      return false;
    }
  }
  return true;
}

export async function discoverJobs(
  filter: JobFilter,
  targets: Target[] = DEFAULT_TARGETS
): Promise<ScrapedJob[]> {
  const all: ScrapedJob[] = [];
  let totalScanned = 0;
  const stats: FilterStats = { titleFiltered: 0, locationFiltered: 0 };

  // Parallelize with concurrency=8. Each ATS has its own subdomain/infra,
  // so fetching 8 different companies in parallel doesn't hammer any single
  // server. Cuts a 250-company run from ~5 min to ~45s.
  const CONCURRENCY = 8;
  let idx = 0;
  async function worker() {
    while (idx < targets.length) {
      const target = targets[idx++];
      if (!target) break;
      const jobs = await fetchTarget(target);
      totalScanned += jobs.length;
      const matches = jobs.filter(j => matchesFilter(j, filter, stats));
      if (jobs.length > 0 || matches.length > 0) {
        console.log(`  ${target.ats}:${target.slug} → ${jobs.length} total, ${matches.length} match`);
      }
      all.push(...matches);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`  [discover] scanned ${targets.length} companies, ${totalScanned} total jobs, ${all.length} matched`);

  if (all.length === 0 && totalScanned > 0) {
    console.log(
      `  [filter] scanned ${totalScanned} jobs. ` +
        `Dropped ${stats.titleFiltered} by title mismatch, ` +
        `${stats.locationFiltered} by location mismatch. ` +
        `Query: "${filter.query}" · location: "${filter.location ?? '(any)'}". ` +
        `Try broader keywords or leave location blank.`
    );
  }

  return all;
}
