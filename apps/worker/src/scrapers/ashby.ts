import axios from 'axios';
import { RawJob } from './greenhouse';

export async function scrapeAshby(slug: string): Promise<RawJob[]> {
  const url = `https://jobs.ashbyhq.com/api/non-auth-api/job-board/${slug}`;
  try {
    const response = await axios.post(url, {
      includeJobPostings: true
    });
    const jobBoard = response.data || {};
    const postings = jobBoard.jobPostings || [];
    
    return postings.map((job: any) => ({
      externalId: job.id,
      title: job.title,
      company: slug,
      location: job.location,
      url: job.jobPostingUrl,
      source: 'Ashby',
      description: job.descriptionHtml || ""
    }));
  } catch (error) {
    console.error(`Error scraping Ashby for ${slug}:`, error);
    return [];
  }
}
