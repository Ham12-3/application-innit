import axios from 'axios';
import { RawJob } from './greenhouse';

export async function scrapeLever(slug: string): Promise<RawJob[]> {
  const url = `https://api.lever.co/v0/postings/${slug}?mode=json`;
  try {
    const response = await axios.get(url);
    const postings = response.data || [];
    
    return postings.map((job: any) => ({
      externalId: job.id,
      title: job.text,
      company: slug,
      location: job.categories?.location,
      url: job.hostedUrl,
      source: 'Lever',
      description: job.descriptionPlain + "\n\n" + (job.lists?.map((l: any) => l.text + "\n" + l.content).join("\n") || "")
    }));
  } catch (error) {
    console.error(`Error scraping Lever for ${slug}:`, error);
    return [];
  }
}
