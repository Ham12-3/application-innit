import axios from 'axios';
import * as cheerio from 'cheerio';

export interface RawJob {
  externalId: string;
  title: string;
  company: string;
  location?: string;
  url: string;
  source: 'Greenhouse';
  description: string;
}

export async function scrapeGreenhouse(slug: string): Promise<RawJob[]> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`;
  try {
    const response = await axios.get(url);
    const jobs = response.data.jobs || [];
    
    return jobs.map((job: any) => ({
      externalId: job.id.toString(),
      title: job.title,
      company: slug, // Often the slug is the company name
      location: job.location?.name,
      url: job.absolute_url,
      source: 'Greenhouse',
      description: job.content // Greenhouse API usually provides HTML content
    }));
  } catch (error) {
    console.error(`Error scraping Greenhouse for ${slug}:`, error);
    return [];
  }
}
