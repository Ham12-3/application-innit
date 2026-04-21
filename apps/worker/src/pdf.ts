import { mkdir } from 'fs/promises';
import { dirname } from 'path';
import { chromium, Browser } from 'playwright';
import { marked } from 'marked';

let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browser) {
    browser = await chromium.launch({ headless: true });
  }
  return browser;
}

export async function closePdfBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}

const CV_STYLE = `
  :root { color-scheme: light; }
  body {
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-size: 11pt;
    line-height: 1.4;
    color: #222;
    margin: 0;
    padding: 0;
  }
  h1 { font-size: 20pt; margin: 0 0 4px; }
  h2 { font-size: 13pt; margin: 18px 0 6px; border-bottom: 1px solid #ccc; padding-bottom: 2px; }
  h3 { font-size: 11pt; margin: 10px 0 4px; }
  ul { margin: 4px 0 10px 22px; padding: 0; }
  li { margin-bottom: 3px; }
  p { margin: 4px 0 8px; }
  a { color: #1a56db; text-decoration: none; }
  strong { font-weight: 600; }
`;

const COVER_STYLE = `
  :root { color-scheme: light; }
  body {
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-size: 11.5pt;
    line-height: 1.55;
    color: #1f1f1f;
    margin: 0;
    padding: 0;
    white-space: pre-wrap;
  }
`;

function wrap(title: string, style: string, bodyHtml: string): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${title}</title><style>${style}</style></head>
<body>${bodyHtml}</body></html>`;
}

export async function renderMarkdownCvToPdf(markdown: string, outPath: string): Promise<void> {
  const html = wrap('CV', CV_STYLE, marked.parse(markdown) as string);
  await renderPdf(html, outPath);
}

export async function renderCoverLetterToPdf(text: string, outPath: string): Promise<void> {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const html = wrap('Cover Letter', COVER_STYLE, escaped);
  await renderPdf(html, outPath);
}

async function renderPdf(html: string, outPath: string): Promise<void> {
  await mkdir(dirname(outPath), { recursive: true });
  const b = await getBrowser();
  const context = await b.newContext();
  const page = await context.newPage();
  try {
    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    await page.pdf({
      path: outPath,
      format: 'Letter',
      margin: { top: '18mm', right: '16mm', bottom: '18mm', left: '16mm' },
      printBackground: true,
    });
  } finally {
    await context.close();
  }
}
