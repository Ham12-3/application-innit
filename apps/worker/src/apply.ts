import { mkdir } from 'fs/promises';
import { dirname } from 'path';
import { Page, chromium, Browser } from 'playwright';
import OpenAI from 'openai';

// Two browser singletons: one headless for automated applies,
// one headed (visible) for human-in-the-loop manual applies.
let headlessBrowser: Browser | null = null;
let headedBrowser: Browser | null = null;

async function getBrowser(headed: boolean): Promise<Browser> {
  if (headed) {
    if (!headedBrowser || !headedBrowser.isConnected()) {
      headedBrowser = await chromium.launch({
        headless: false,
        args: ['--disable-blink-features=AutomationControlled', '--start-maximized'],
      });
    }
    return headedBrowser;
  }
  if (!headlessBrowser || !headlessBrowser.isConnected()) {
    headlessBrowser = await chromium.launch({
      headless: process.env.APPLY_HEADLESS !== 'false',
      args: ['--disable-blink-features=AutomationControlled'],
    });
  }
  return headlessBrowser;
}

export async function closeApplyBrowser(): Promise<void> {
  if (headlessBrowser) {
    await headlessBrowser.close();
    headlessBrowser = null;
  }
  if (headedBrowser) {
    await headedBrowser.close();
    headedBrowser = null;
  }
}

export interface ApplyProfile {
  fullName: string;
  email: string;
  phone: string;
  baseCvText: string;
  skills: string[];
  experience: string;
}

export interface ApplyJob {
  title: string;
  company: string;
  url: string;
  externalId: string;
  description: string;
  source: string;
  location?: string | null;
}

export type ApplyOutcome =
  | { success: true; screenshotPath: string; submittedAt: Date }
  | { success: false; reason: string; screenshotPath?: string };

const HUMAN_DELAY_MIN_MS = 40;
const HUMAN_DELAY_MAX_MS = 120;

function humanDelay(): number {
  return HUMAN_DELAY_MIN_MS + Math.floor(Math.random() * (HUMAN_DELAY_MAX_MS - HUMAN_DELAY_MIN_MS));
}

async function pause(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

export interface SubmitOptions {
  /** If true, open a visible browser, pre-fill the form, wait for a human
   *  to solve any CAPTCHA and click Submit, then detect success. */
  manualMode?: boolean;
  /** How long to wait (ms) for a human to complete submission in manual mode.
   *  Default 5 minutes. */
  humanTimeoutMs?: number;
}

export async function submitApplication(
  job: ApplyJob,
  profile: ApplyProfile,
  cvPdfPath: string,
  coverLetter: string,
  screenshotPath: string,
  options: SubmitOptions = {}
): Promise<ApplyOutcome> {
  if (job.source !== 'greenhouse') {
    return { success: false, reason: `apply not implemented for source=${job.source}` };
  }

  const manualMode = options.manualMode === true;
  const b = await getBrowser(manualMode);
  const context = await b.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
    viewport: manualMode ? null : { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  try {
    if (manualMode) {
      return await submitGreenhouseManual(
        page,
        job,
        profile,
        cvPdfPath,
        coverLetter,
        screenshotPath,
        options.humanTimeoutMs ?? 5 * 60 * 1000
      );
    }
    return await submitGreenhouse(page, job, profile, cvPdfPath, coverLetter, screenshotPath);
  } catch (err) {
    const reason = `apply crashed: ${(err as Error).message}`;
    await safeScreenshot(page, screenshotPath);
    return { success: false, reason, screenshotPath };
  } finally {
    // In manual mode, keep the page open briefly so the user sees the final state.
    if (manualMode) {
      await pause(1500);
    }
    await context.close();
  }
}

async function submitGreenhouse(
  page: Page,
  job: ApplyJob,
  profile: ApplyProfile,
  cvPdfPath: string,
  coverLetter: string,
  screenshotPath: string
): Promise<ApplyOutcome> {
  // Some companies (e.g. Stripe) redirect Greenhouse's absolute_url to their own
  // careers page, which requires login and doesn't expose the raw form.
  // Try the stored URL first, then fall back to the canonical Greenhouse board URLs
  // which always have the public form.
  const parts = job.externalId.split(':'); // "greenhouse:slug:id"
  const slug = parts[1];
  const gid = parts[2];
  const candidateUrls: string[] = [];
  if (slug && gid) {
    // The embed endpoint is the most reliable — every Greenhouse customer
    // exposes it (used for iframe-embedding the form on their own careers
    // page). Even companies that redirect their public board (e.g. Stripe)
    // leave this endpoint open, because their own careers site depends on it.
    candidateUrls.push(
      `https://job-boards.greenhouse.io/embed/job_app?for=${slug}&token=${gid}`,
      `https://job-boards.greenhouse.io/${slug}/jobs/${gid}`,
      `https://boards.greenhouse.io/${slug}/jobs/${gid}`
    );
  }
  // Keep the original stored URL last as a final fallback.
  candidateUrls.push(job.url);

  let frame: FormFrame | null = null;
  let triedFrom: string | null = null;
  for (const url of candidateUrls) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    } catch (err) {
      console.log(`[apply] goto ${url} failed: ${(err as Error).message}`);
      continue;
    }
    await pause(1500);

    // Wait for a form to show up (React apps often render it after initial load).
    try {
      await page.waitForSelector('form', { timeout: 8000 });
    } catch {
      // no form on this URL — try the next candidate
    }

    const candidateFrame = await findApplyFrame(page);
    const formsOnFrame = await candidateFrame.locator('form').count().catch(() => 0);
    const fileInputs = await candidateFrame.locator('input[type="file"]').count().catch(() => 0);
    if (formsOnFrame > 0 || fileInputs > 0) {
      frame = candidateFrame;
      triedFrom = url;
      break;
    }
  }

  if (!frame) {
    const d = await diagnose(page, page);
    await safeScreenshot(page, screenshotPath);
    return {
      success: false,
      reason: `no_form_found · tried ${candidateUrls.length} urls · ${d}`,
      screenshotPath,
    };
  }
  console.log(`[apply] form located via ${triedFrom}`);

  // Detect CAPTCHA early. No bypass attempts in automated mode — we return
  // `needs_human_captcha` so the UI can offer a "Complete manually" button
  // that re-runs this apply in a headed (visible) browser.
  if (await hasCaptchaOn(frame)) {
    await safeScreenshot(page, screenshotPath);
    return {
      success: false,
      reason: `needs_human_captcha · url=${page.url().slice(0, 100)}`,
      screenshotPath,
    };
  }

  // Some pages hide the form behind an "Apply" / "Apply for this job" button.
  // Click it if it's there, then wait for a file input to appear.
  await maybeClickApplyButton(frame);

  // Wait up to 10s for the resume file input to exist in the DOM.
  // Modern Greenhouse uses id="resume" with class="visually-hidden".
  let resumeInput = frame.locator('input#resume, input[type="file"]').first();
  try {
    await resumeInput.waitFor({ state: 'attached', timeout: 10000 });
  } catch {
    // no file input yet — re-scan iframes in case the form loaded late into one
    const retryFrame = await findApplyFrame(page);
    resumeInput = retryFrame.locator('input#resume, input[type="file"]').first();
    if (await resumeInput.count() === 0) {
      const diag = await diagnose(page, frame);
      await safeScreenshot(page, screenshotPath);
      return { success: false, reason: `no_resume_input · ${diag}`, screenshotPath };
    }
  }

  const [firstName, ...restName] = profile.fullName.trim().split(/\s+/);
  const lastName = restName.join(' ') || firstName;

  // Modern Greenhouse uses id="first_name" (no name attribute). Older forms
  // use name="first_name". Cover both.
  await fillIfPresent(frame, 'input#first_name, input[name="first_name"], input[autocomplete="given-name"], input[aria-label="First Name" i]', firstName);
  await fillIfPresent(frame, 'input#last_name, input[name="last_name"], input[autocomplete="family-name"], input[aria-label="Last Name" i]', lastName);
  await fillIfPresent(frame, 'input#email, input[name="email"], input[type="email"], input[autocomplete="email"], input[aria-label="Email" i]', profile.email);
  await fillIfPresent(frame, 'input#phone, input[name="phone"], input[type="tel"], input[autocomplete="tel"], input[aria-label="Phone" i]', profile.phone);

  // Upload resume.
  try {
    await resumeInput.setInputFiles(cvPdfPath);
    await pause(1200);
  } catch (err) {
    await safeScreenshot(page, screenshotPath);
    return { success: false, reason: `resume_upload_failed: ${(err as Error).message}`, screenshotPath };
  }

  // Cover letter — modern Greenhouse shows a file-upload tab by default with
  // a "paste text" toggle button (data-testid="cover_letter-text"). Click it
  // first, then fill the textarea that appears. Older forms have a plain
  // textarea on page load.
  await fillCoverLetter(frame, coverLetter);

  // Best-effort on common custom questions (location, work authorization, LinkedIn URL, etc.).
  await answerCustomQuestions(page, profile, job, coverLetter);

  // Final safety checks before submitting.
  const required = await frame.locator(
    'label:has-text("required"), [aria-required="true"]:not([value]):not([aria-invalid="false"])'
  ).count().catch(() => 0);
  if (required > 20) {
    await safeScreenshot(page, screenshotPath);
    return { success: false, reason: `too_many_required_fields(${required})`, screenshotPath };
  }

  if (await hasCaptchaOn(frame)) {
    await safeScreenshot(page, screenshotPath);
    return {
      success: false,
      reason: `needs_human_captcha · url=${page.url().slice(0, 100)}`,
      screenshotPath,
    };
  }

  // Scroll the form into the viewport so lazy-rendered buttons mount.
  try {
    await frame.locator('form').first().scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 2000);
    await pause(500);
  } catch {
    // no form — already handled above but safe to fall through
  }

  // Find the submit button. Modern Greenhouse forms may not use type="submit";
  // fall back to buttons labeled "Submit", "Send", "Apply Now", etc.
  const submit = await findSubmitButton(frame);
  if (!submit) {
    const d = await diagnose(page, frame);
    const btns = await sampleButtonTexts(frame);
    await safeScreenshot(page, screenshotPath);
    return {
      success: false,
      reason: `no_submit_button · ${d} · buttons=[${btns}]`,
      screenshotPath,
    };
  }

  try {
    await submit.scrollIntoViewIfNeeded();
    await pause(500);
    await submit.click({ timeout: 10000 });
  } catch (err) {
    await safeScreenshot(page, screenshotPath);
    return {
      success: false,
      reason: `submit_click_failed: ${(err as Error).message.slice(0, 120)}`,
      screenshotPath,
    };
  }

  // Wait for the confirmation page or error banner.
  try {
    await page.waitForLoadState('networkidle', { timeout: 30000 });
  } catch {
    // networkidle can hang on noisy pages; fall through to content check.
  }

  const content = (await page.content()).toLowerCase();
  const looksSuccessful =
    /thank you for applying|application (was )?submitted|we have received your application|successfully applied/i.test(
      content
    );

  await safeScreenshot(page, screenshotPath);

  if (looksSuccessful) {
    return { success: true, screenshotPath, submittedAt: new Date() };
  }

  // Look for visible error messages to include in the reason.
  const errorText = await page
    .locator('.error, [class*="error"], [role="alert"]')
    .first()
    .textContent()
    .catch(() => null);
  return {
    success: false,
    reason: errorText ? `likely_rejected: ${errorText.trim().slice(0, 150)}` : 'no_success_indicator',
    screenshotPath,
  };
}

// ------------------------------------------------------------------
// Manual mode — open a visible browser, pre-fill the form, wait for
// the human to solve CAPTCHA and click Submit, then detect success.
// ------------------------------------------------------------------
async function submitGreenhouseManual(
  page: Page,
  job: ApplyJob,
  profile: ApplyProfile,
  cvPdfPath: string,
  coverLetter: string,
  screenshotPath: string,
  humanTimeoutMs: number
): Promise<ApplyOutcome> {
  console.log(`[apply:manual] opening headed browser for ${job.company}:${job.title}`);

  // Build same candidate-URL list as automated flow.
  const parts = job.externalId.split(':');
  const slug = parts[1];
  const gid = parts[2];
  const candidateUrls: string[] = [];
  if (slug && gid) {
    candidateUrls.push(
      `https://job-boards.greenhouse.io/embed/job_app?for=${slug}&token=${gid}`,
      `https://job-boards.greenhouse.io/${slug}/jobs/${gid}`,
      `https://boards.greenhouse.io/${slug}/jobs/${gid}`
    );
  }
  candidateUrls.push(job.url);

  // Navigate to the first URL that exposes a form or file input.
  let frame: FormFrame | null = null;
  let landedAt: string | null = null;
  for (const url of candidateUrls) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    } catch {
      continue;
    }
    await pause(1500);
    try {
      await page.waitForSelector('form', { timeout: 8000 });
    } catch {
      // no form here — try next
    }
    const f = await findApplyFrame(page);
    const formCount = await f.locator('form').count().catch(() => 0);
    const fileCount = await f.locator('input[type="file"]').count().catch(() => 0);
    if (formCount > 0 || fileCount > 0) {
      frame = f;
      landedAt = url;
      break;
    }
  }
  if (!frame) {
    await safeScreenshot(page, screenshotPath);
    return { success: false, reason: 'no_form_found (manual)', screenshotPath };
  }
  console.log(`[apply:manual] form at ${landedAt} — pre-filling`);

  // Click any revealing "Apply for this job" button.
  await maybeClickApplyButton(frame);

  // Pre-fill every field we can. Don't click submit — user does that.
  const [firstName, ...restName] = profile.fullName.trim().split(/\s+/);
  const lastName = restName.join(' ') || firstName;
  // Modern Greenhouse uses id="first_name" (no name attribute). Older forms
  // use name="first_name". Cover both.
  await fillIfPresent(frame, 'input#first_name, input[name="first_name"], input[autocomplete="given-name"], input[aria-label="First Name" i]', firstName);
  await fillIfPresent(frame, 'input#last_name, input[name="last_name"], input[autocomplete="family-name"], input[aria-label="Last Name" i]', lastName);
  await fillIfPresent(frame, 'input#email, input[name="email"], input[type="email"], input[autocomplete="email"], input[aria-label="Email" i]', profile.email);
  await fillIfPresent(frame, 'input#phone, input[name="phone"], input[type="tel"], input[autocomplete="tel"], input[aria-label="Phone" i]', profile.phone);

  const resumeInput = frame.locator('input#resume, input[type="file"]').first();
  try {
    if ((await resumeInput.count()) > 0) {
      await resumeInput.setInputFiles(cvPdfPath);
      await pause(800);
    }
  } catch {
    console.log('[apply:manual] resume upload failed — user can upload manually');
  }

  await fillCoverLetter(frame, coverLetter);

  // In manual mode, also pre-fill whatever custom questions we can so the
  // user only has to solve the CAPTCHA + review + submit.
  try {
    await answerCustomQuestions(page, profile, job, coverLetter);
  } catch (err) {
    console.log(`[apply:manual] custom questions error: ${(err as Error).message}`);
  }

  console.log(`[apply:manual] form pre-filled. Waiting up to ${Math.round(humanTimeoutMs / 1000)}s for human to submit.`);

  // Poll every 2s for a success signal OR for the page URL to have the word
  // "confirmation"/"thank-you" in it. Bail out on timeout.
  const deadline = Date.now() + humanTimeoutMs;
  while (Date.now() < deadline) {
    await pause(2000);
    try {
      const url = page.url().toLowerCase();
      if (/thank|confirmation|submitted|success/.test(url)) {
        await safeScreenshot(page, screenshotPath);
        return { success: true, screenshotPath, submittedAt: new Date() };
      }
      const txt = (await page.content()).toLowerCase();
      if (
        /thank you for applying|application (was )?submitted|we have received your application|successfully applied/.test(
          txt
        )
      ) {
        await safeScreenshot(page, screenshotPath);
        return { success: true, screenshotPath, submittedAt: new Date() };
      }
    } catch {
      // page might be navigating — keep polling
    }
  }

  await safeScreenshot(page, screenshotPath);
  return {
    success: false,
    reason: `human_timeout · ${Math.round(humanTimeoutMs / 1000)}s elapsed without a success signal`,
    screenshotPath,
  };
}

// A FormFrame is anything we can .locator() on — either the top-level Page
// or a FrameLocator for a Greenhouse-embedded iframe.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FormFrame = any;

async function findApplyFrame(page: Page): Promise<FormFrame> {
  // Wait up to a few seconds for content to settle; Greenhouse React
  // sometimes injects the form after initial HTML is painted.
  await pause(1500);

  // Prefer an iframe if there is one — some company career sites embed
  // Greenhouse this way (e.g. stripe.com/jobs/listing/...).
  const iframeSelectors = [
    'iframe[src*="greenhouse.io"]',
    'iframe[src*="job-boards.greenhouse.io"]',
    'iframe[id*="grnhse"]',
    'iframe[name*="greenhouse" i]',
  ];
  for (const sel of iframeSelectors) {
    const iframeHandle = page.locator(sel).first();
    if ((await iframeHandle.count()) > 0) {
      const frameLocator = page.frameLocator(sel);
      // Does this frame actually have form-ish content?
      if ((await frameLocator.locator('form, input').count()) > 0) {
        return frameLocator;
      }
    }
  }
  return page;
}

async function findSubmitButton(frame: FormFrame): Promise<FormFrame | null> {
  // 1. Standard HTML submit buttons.
  const standard = frame.locator('button[type="submit"], input[type="submit"]').first();
  if ((await standard.count()) > 0) return standard;

  // 2. Buttons with "Submit"/"Apply"/"Send" text. Use .last() since secondary
  //    buttons ("Cancel", "Back") typically come before the primary action.
  const byText = frame
    .locator('button, [role="button"], a')
    .filter({
      hasText: /submit application|submit|apply now|send application|send$/i,
    })
    .last();
  if ((await byText.count()) > 0) return byText;

  // 3. Last button inside the form element.
  const lastFormButton = frame.locator('form button').last();
  if ((await lastFormButton.count()) > 0) return lastFormButton;

  // 4. Greenhouse-specific data-test attributes.
  const ghTest = frame
    .locator('[data-testid*="submit" i], [data-qa*="submit" i], [aria-label*="submit" i]')
    .first();
  if ((await ghTest.count()) > 0) return ghTest;

  return null;
}

async function sampleButtonTexts(frame: FormFrame): Promise<string> {
  try {
    const texts = await frame
      .locator('button, [role="button"], input[type="submit"]')
      .evaluateAll((els: Element[]) =>
        els
          .slice(0, 8)
          .map((el) => {
            const t = (el.textContent || (el as HTMLInputElement).value || '')
              .trim()
              .replace(/\s+/g, ' ')
              .slice(0, 30);
            const type = el.getAttribute('type') || '';
            return t ? `"${t}"${type ? `[${type}]` : ''}` : '';
          })
          .filter(Boolean)
      );
    return texts.join(', ');
  } catch {
    return '(sample_failed)';
  }
}

async function maybeClickApplyButton(frame: FormFrame): Promise<void> {
  // Look for an "Apply" / "Apply for this job" button that reveals the form.
  const selectors = [
    'a[href*="#app"]',
    'button:has-text("Apply for this job")',
    'button:has-text("Apply Now")',
    'a:has-text("Apply for this job")',
    'a:has-text("Apply Now")',
  ];
  for (const sel of selectors) {
    const btn = frame.locator(sel).first();
    try {
      if ((await btn.count()) > 0 && (await btn.isVisible())) {
        await btn.scrollIntoViewIfNeeded();
        await btn.click({ timeout: 3000 });
        await pause(1500);
        return;
      }
    } catch {
      // try next selector
    }
  }
}

async function fillCoverLetter(frame: FormFrame, coverLetter: string): Promise<void> {
  // Prefer the paste-text tab on modern Greenhouse (file input is default).
  const textTab = frame.locator('[data-testid="cover_letter-text"], button:has-text("Paste")').first();
  try {
    if ((await textTab.count()) > 0 && (await textTab.isVisible())) {
      await textTab.click({ timeout: 3000 });
      await pause(500);
    }
  } catch {
    // tab not found / not clickable — fall through and try the textarea directly
  }
  const textarea = frame
    .locator('textarea#cover_letter_text, textarea[id*="cover_letter" i], textarea[name*="cover" i], textarea[aria-label*="cover" i]')
    .first();
  if ((await textarea.count()) > 0) {
    try {
      await textarea.fill(coverLetter);
    } catch {
      // field may be disabled; skip rather than crash
    }
  }
}

async function fillIfPresent(frame: FormFrame, selector: string, value: string): Promise<void> {
  const locator = frame.locator(selector).first();
  if (await locator.count() === 0) return;
  try {
    await locator.scrollIntoViewIfNeeded();
    await locator.fill('');
    await locator.type(value, { delay: humanDelay() });
  } catch {
    // Field may be readonly or disabled; best-effort.
  }
}

async function hasCaptchaOn(frame: FormFrame): Promise<boolean> {
  // Only flag *interactive* captchas — ones a human must actually solve.
  // Greenhouse loads reCAPTCHA v3 (invisible, score-based) on every form,
  // and it leaves `[data-sitekey]` / `class*="recaptcha"` hooks on the page
  // even though there's nothing to click. Previously we returned "captcha
  // detected" on those, which was wrong.
  //
  // A real challenge is an iframe from google's recaptcha service OR an
  // hCaptcha iframe, AND it has visible pixels (width+height > 0).
  const challengeSelectors = [
    'iframe[src*="recaptcha/api2/anchor"]',
    'iframe[src*="recaptcha/api2/bframe"]',
    'iframe[src*="hcaptcha.com/captcha"]',
    'iframe[src*="hcaptcha.com/1/api"]',
    'div.g-recaptcha[data-sitekey]:not([style*="display: none"])',
    'div.h-captcha[data-sitekey]:not([style*="display: none"])',
  ];

  for (const sel of challengeSelectors) {
    const loc = frame.locator(sel).first();
    const count = await loc.count().catch(() => 0);
    if (count === 0) continue;
    try {
      const box = await loc.boundingBox();
      if (box && box.width > 10 && box.height > 10) return true;
    } catch {
      // boundingBox can throw if element has no layout; treat as no visible challenge
    }
  }
  return false;
}

async function diagnose(page: Page, frame: FormFrame): Promise<string> {
  const title = await page.title().catch(() => '');
  const url = page.url();
  const h1 = await page.locator('h1').first().textContent().catch(() => '');
  const forms = await frame.locator('form').count().catch(() => 0);
  const inputs = await frame.locator('input').count().catch(() => 0);
  const isTop = frame === page;
  return `final_url="${url.slice(0, 80)}" title="${title.slice(0, 40)}" h1="${(h1 || '').trim().slice(0, 40)}" forms=${forms} inputs=${inputs} scope=${isTop ? 'top' : 'iframe'}`;
}

async function safeScreenshot(page: Page, path: string): Promise<void> {
  try {
    await mkdir(dirname(path), { recursive: true });
    await page.screenshot({ path, fullPage: true });
  } catch {
    // screenshots are best-effort
  }
}

let openaiClient: OpenAI | null = null;
function getOpenAI(): OpenAI {
  if (!openaiClient) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is not set');
    openaiClient = new OpenAI({ apiKey });
  }
  return openaiClient;
}

type Question =
  | { kind: 'text' | 'textarea'; selector: string; label: string }
  | { kind: 'select'; selector: string; label: string; options: { text: string; value: string }[] }
  | { kind: 'radio'; groupName: string; label: string; options: { text: string; value: string; id: string }[] }
  | { kind: 'checkbox'; groupName: string; label: string; options: { text: string; value: string; id: string }[] }
  | { kind: 'combobox'; selector: string; label: string };

async function answerCustomQuestions(
  page: Page,
  profile: ApplyProfile,
  job: ApplyJob,
  coverLetter: string
): Promise<void> {
  // Collect every unfilled question on the page — text inputs, textareas,
  // selects with their options, and radio/checkbox groups with their labels.
  const pending = await page.evaluate(() => {
    const SKIP_NAMES = /first_name|last_name|email|phone|cover|linkedin|github|website|portfolio|resume/i;

    function nearestLabel(el: Element): string {
      const id = el.getAttribute('id');
      if (id) {
        const l = document.querySelector(`label[for="${id}"]`);
        if (l?.textContent) return l.textContent.trim();
      }
      const parent = el.closest('label, fieldset, div, section');
      if (parent) {
        const lbl = parent.querySelector('label, legend');
        if (lbl?.textContent) return lbl.textContent.trim();
      }
      return '';
    }

    function isVisible(el: HTMLElement): boolean {
      if (el.closest('[hidden]') || el.hidden) return false;
      if (el.offsetParent === null && el.tagName !== 'OPTION') return false;
      return true;
    }

    const out: Array<
      | { kind: 'text' | 'textarea'; selector: string; label: string }
      | { kind: 'select'; selector: string; label: string; options: { text: string; value: string }[] }
      | { kind: 'radio'; groupName: string; label: string; options: { text: string; value: string; id: string }[] }
      | { kind: 'checkbox'; groupName: string; label: string; options: { text: string; value: string; id: string }[] }
      | { kind: 'combobox'; selector: string; label: string }
    > = [];

    // Custom comboboxes (Greenhouse's select__input, or any input[role="combobox"]).
    // Options aren't in the DOM until you click — we handle that interactively.
    document.querySelectorAll<HTMLInputElement>(
      'input[role="combobox"], input.select__input'
    ).forEach(el => {
      if (!isVisible(el)) return;
      const id = el.getAttribute('id') || '';
      const name = (el.getAttribute('name') || '').toLowerCase();
      if (SKIP_NAMES.test(id) || SKIP_NAMES.test(name)) return;
      if (el.value) return; // already has a picked value
      const label = nearestLabel(el);
      if (!label) return;
      const sel = id ? `#${CSS.escape(id)}` : name ? `[name="${name}"]` : '';
      if (!sel) return;
      out.push({ kind: 'combobox', selector: sel, label });
    });

    // Text inputs + textareas.
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'input[type="text"], input:not([type]), input[type="url"], textarea'
    ).forEach(el => {
      if (!isVisible(el)) return;
      const name = (el.getAttribute('name') || '').toLowerCase();
      const id = el.getAttribute('id') || '';
      if (SKIP_NAMES.test(name) || SKIP_NAMES.test(id)) return;
      if (el.value) return; // already filled
      const label = nearestLabel(el);
      if (!label) return;
      const sel = id ? `#${CSS.escape(id)}` : name ? `[name="${name}"]` : '';
      if (!sel) return;
      out.push({ kind: el.tagName === 'TEXTAREA' ? 'textarea' : 'text', selector: sel, label });
    });

    // Native selects.
    document.querySelectorAll<HTMLSelectElement>('select').forEach(el => {
      if (!isVisible(el)) return;
      const name = el.getAttribute('name') || '';
      const id = el.getAttribute('id') || '';
      if (SKIP_NAMES.test(name) || SKIP_NAMES.test(id)) return;
      if (el.value && el.selectedIndex > 0) return; // already picked
      const label = nearestLabel(el);
      if (!label) return;
      const options = Array.from(el.options)
        .filter(o => o.value && o.text.trim() && !/please select|select…|choose|^--/i.test(o.text))
        .map(o => ({ text: o.text.trim(), value: o.value }));
      if (options.length === 0) return;
      const sel = id ? `#${CSS.escape(id)}` : name ? `[name="${name}"]` : '';
      if (!sel) return;
      out.push({ kind: 'select', selector: sel, label, options });
    });

    // Radio groups — group by name attribute.
    const radios = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[type="radio"]')
    ).filter(isVisible);
    const radioGroups = new Map<string, HTMLInputElement[]>();
    radios.forEach(r => {
      const n = r.name;
      if (!n) return;
      if (!radioGroups.has(n)) radioGroups.set(n, []);
      radioGroups.get(n)!.push(r);
    });
    radioGroups.forEach((group, groupName) => {
      if (group[0].checked || group.some(r => r.checked)) return;
      const container = group[0].closest('fieldset, div, section');
      const label = container?.querySelector('legend, label')?.textContent?.trim() || '';
      if (!label) return;
      const options = group
        .map(r => ({
          text: (document.querySelector(`label[for="${r.id}"]`)?.textContent?.trim() || r.value || '').trim(),
          value: r.value,
          id: r.id,
        }))
        .filter(o => o.text && o.id);
      if (options.length === 0) return;
      out.push({ kind: 'radio', groupName, label, options });
    });

    // Checkbox groups (name ends with `[]` or multiple share a name).
    const checkboxes = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
    ).filter(isVisible);
    const cbGroups = new Map<string, HTMLInputElement[]>();
    checkboxes.forEach(c => {
      const n = c.name;
      if (!n) return;
      if (!cbGroups.has(n)) cbGroups.set(n, []);
      cbGroups.get(n)!.push(c);
    });
    cbGroups.forEach((group, groupName) => {
      if (group.length < 2) return; // singletons are usually agree-to-terms; skip
      if (group.some(c => c.checked)) return;
      const container = group[0].closest('fieldset, div, section');
      const label = container?.querySelector('legend, label')?.textContent?.trim() || '';
      if (!label) return;
      const options = group
        .map(c => ({
          text: (document.querySelector(`label[for="${c.id}"]`)?.textContent?.trim() || c.value || '').trim(),
          value: c.value,
          id: c.id,
        }))
        .filter(o => o.text && o.id);
      if (options.length === 0) return;
      out.push({ kind: 'checkbox', groupName, label, options });
    });

    return out.slice(0, 12); // cap to bound LLM spend per application
  });

  if (pending.length === 0) return;

  for (const q of pending as Question[]) {
    try {
      await applyAnswer(page, q, profile, job, coverLetter);
      await pause(300);
    } catch (err) {
      console.log(`[apply] custom-q error "${q.kind === 'text' || q.kind === 'textarea' || q.kind === 'select' ? q.label : q.label}": ${(err as Error).message}`);
    }
  }
}

async function applyAnswer(
  page: Page,
  q: Question,
  profile: ApplyProfile,
  job: ApplyJob,
  coverLetter: string
): Promise<void> {
  if (q.kind === 'text' || q.kind === 'textarea') {
    const ans = await askLLMFreeText(q.label, profile, job, coverLetter);
    if (!ans) return;
    await page.locator(q.selector).first().fill(ans);
    return;
  }

  if (q.kind === 'select') {
    const pick = await askLLMPickOne(q.label, q.options.map(o => o.text), profile, job);
    if (pick == null) return;
    const option = q.options[pick];
    if (!option) return;
    try {
      await page.locator(q.selector).first().selectOption({ value: option.value });
    } catch {
      // Fallback: select by visible text.
      await page.locator(q.selector).first().selectOption({ label: option.text }).catch(() => undefined);
    }
    return;
  }

  if (q.kind === 'radio') {
    const pick = await askLLMPickOne(q.label, q.options.map(o => o.text), profile, job);
    if (pick == null) return;
    const option = q.options[pick];
    if (!option) return;
    const target = page.locator(`#${CSS.escape(option.id)}`).first();
    // Greenhouse's radio/checkbox inputs are visually hidden — the styled
    // control is the label. force:true lets Playwright click through the
    // "not visible" check.
    try {
      await target.check({ timeout: 3000, force: true });
    } catch {
      const lbl = page.locator(`label[for="${option.id}"]`).first();
      if ((await lbl.count()) > 0) {
        await lbl.click({ timeout: 3000, force: true }).catch(() => undefined);
      }
    }
    return;
  }

  if (q.kind === 'checkbox') {
    const picks = await askLLMPickMany(q.label, q.options.map(o => o.text), profile, job);
    if (!picks || picks.length === 0) return;
    for (const idx of picks) {
      const option = q.options[idx];
      if (!option) continue;
      const target = page.locator(`#${CSS.escape(option.id)}`).first();
      try {
        await target.check({ timeout: 3000, force: true });
      } catch {
        await page
          .locator(`label[for="${option.id}"]`)
          .first()
          .click({ timeout: 3000, force: true })
          .catch(() => undefined);
      }
      await pause(150);
    }
    return;
  }

  if (q.kind === 'combobox') {
    await answerCombobox(page, q.selector, q.label, profile, job);
  }
}

async function answerCombobox(
  page: Page,
  selector: string,
  label: string,
  profile: ApplyProfile,
  job: ApplyJob
): Promise<void> {
  const input = page.locator(selector).first();
  if ((await input.count()) === 0) return;

  // Decide what the candidate should type into this combobox. The LLM looks
  // at the label ("Location (City)", "Country", "Years of experience") and
  // the profile + job context, and returns a short string to type. We then
  // let the combobox's own autocomplete narrow the list and press Enter.
  const typed = await askLLMTypeValue(label, profile, job);
  if (!typed) return;

  try {
    await input.scrollIntoViewIfNeeded();
    await input.click({ timeout: 3000 });
  } catch {
    return;
  }
  await pause(300);

  // Clear whatever's there, then type character-by-character so the React
  // component's onChange fires for each keystroke.
  try {
    await input.fill('');
  } catch {
    // some combobox inputs are read-only until focused — fall through
  }
  try {
    await input.pressSequentially(typed, { delay: 60 });
  } catch {
    // Fallback: single fill + type event
    try { await input.fill(typed); } catch { /* give up */ return; }
  }
  await pause(600); // let async option-fetch complete

  // Preferred: use keyboard to accept the highlighted option. Most React
  // comboboxes highlight the best match at position 0.
  try {
    await page.keyboard.press('ArrowDown');
    await pause(150);
    await page.keyboard.press('Enter');
    await pause(300);
  } catch {
    // ignore and fall through to click-based selection
  }

  // Verify something was accepted. If the visible input is still equal to
  // what we typed (no pill/chip replaced it) and there's still a popover,
  // try click-based selection using a wider set of option selectors.
  const currentValue = await input.inputValue().catch(() => '');
  if (currentValue.trim().toLowerCase() !== typed.trim().toLowerCase()) return; // looks accepted

  const optionSelectors = [
    '[role="listbox"] [role="option"]',
    '.select__option',
    '[class*="select__menu"] [class*="option"]',
    '[class*="combobox"] [role="option"]',
    '[data-testid*="option"]',
  ];
  for (const sel of optionSelectors) {
    const items = page.locator(sel);
    const count = await items.count().catch(() => 0);
    if (count === 0) continue;
    // Prefer exact-case-insensitive match on what we typed.
    const exact = items.filter({ hasText: new RegExp(`^${escapeForRegex(typed)}$`, 'i') }).first();
    if ((await exact.count()) > 0) {
      await exact.click({ timeout: 3000, force: true }).catch(() => undefined);
      await pause(300);
      return;
    }
    // Otherwise click the first visible option.
    await items.first().click({ timeout: 3000, force: true }).catch(() => undefined);
    await pause(300);
    return;
  }

  // Nothing worked — close any lingering popover
  await page.keyboard.press('Escape').catch(() => undefined);
}

async function askLLMTypeValue(
  label: string,
  profile: ApplyProfile,
  job: ApplyJob
): Promise<string> {
  const resp = await getOpenAI().chat.completions.create({
    model: process.env.APPLY_Q_MODEL || 'gpt-4o-mini',
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You produce the exact text a candidate should type into an autocomplete / combobox field on a job-application form. Use only facts from the CV and the job\'s target location. Return JSON {"value": string}. If you genuinely cannot infer a truthful answer, return {"value": ""}.',
      },
      {
        role: 'user',
        content: `CV:\n${profile.baseCvText}\n\nJOB: ${job.title} at ${job.company} · ${job.location ?? '(unspecified)'}\n\nFIELD LABEL: ${label}\n\nReturn {"value": "<what to type>"}. Examples — label "Country": {"value": "United Kingdom"}. Label "Location (City)": {"value": "London"}. Label "Years of software engineering experience": {"value": "2"}.`,
      },
    ],
  });
  try {
    const parsed = JSON.parse(resp.choices[0]?.message?.content ?? '{}');
    if (typeof parsed.value === 'string') return parsed.value.trim().slice(0, 80);
  } catch {
    // ignore
  }
  return '';
}

function escapeForRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function askLLMFreeText(
  question: string,
  profile: ApplyProfile,
  job: ApplyJob,
  coverLetter: string
): Promise<string> {
  const resp = await getOpenAI().chat.completions.create({
    model: process.env.APPLY_Q_MODEL || 'gpt-4o-mini',
    temperature: 0.3,
    messages: [
      {
        role: 'system',
        content:
          'You answer a single job-application question on behalf of a candidate. Keep answers under 500 characters. Be specific and truthful — only use facts from the provided CV / cover letter. If you cannot answer truthfully, return an empty string.',
      },
      {
        role: 'user',
        content: `ROLE: ${job.title} at ${job.company}\n\nCV:\n${profile.baseCvText}\n\nCOVER LETTER:\n${coverLetter}\n\nQUESTION:\n${question}`,
      },
    ],
  });
  return (resp.choices[0]?.message?.content ?? '').trim().slice(0, 500);
}

// Returns the index of the best-matching option, or null if the LLM refuses.
async function askLLMPickOne(
  question: string,
  options: string[],
  profile: ApplyProfile,
  job: ApplyJob
): Promise<number | null> {
  const numbered = options.map((o, i) => `${i}. ${o}`).join('\n');
  const resp = await getOpenAI().chat.completions.create({
    model: process.env.APPLY_Q_MODEL || 'gpt-4o-mini',
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You pick the single best answer option for a job-application question, on behalf of the candidate. Use only facts from the CV, not assumptions. Prefer the least assumptive option (e.g. "prefer not to say" for ethnicity/disability/gender). Return JSON: {"index": number} where number is the 0-based option index. If no option fits the candidate, return {"index": null}.',
      },
      {
        role: 'user',
        content: `CANDIDATE CV:\n${profile.baseCvText}\n\nROLE: ${job.title} at ${job.company} · ${job.location ?? '(unspecified location)'}\n\nQUESTION: ${question}\n\nOPTIONS:\n${numbered}\n\nReturn {"index": n} or {"index": null}.`,
      },
    ],
  });
  try {
    const parsed = JSON.parse(resp.choices[0]?.message?.content ?? '{}');
    const idx = parsed.index;
    if (typeof idx === 'number' && idx >= 0 && idx < options.length) return idx;
  } catch {
    // fall through
  }
  return null;
}

async function askLLMPickMany(
  question: string,
  options: string[],
  profile: ApplyProfile,
  job: ApplyJob
): Promise<number[] | null> {
  const numbered = options.map((o, i) => `${i}. ${o}`).join('\n');
  const resp = await getOpenAI().chat.completions.create({
    model: process.env.APPLY_Q_MODEL || 'gpt-4o-mini',
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You pick which options a candidate should check for a multi-select application question. Use only facts from the CV. Return JSON {"indices": number[]} listing the 0-based indices. If none apply, return {"indices": []}.',
      },
      {
        role: 'user',
        content: `CANDIDATE CV:\n${profile.baseCvText}\n\nROLE: ${job.title} at ${job.company} · ${job.location ?? '(unspecified location)'}\n\nQUESTION: ${question}\n\nOPTIONS:\n${numbered}\n\nReturn {"indices": [..]}.`,
      },
    ],
  });
  try {
    const parsed = JSON.parse(resp.choices[0]?.message?.content ?? '{}');
    const arr = parsed.indices;
    if (Array.isArray(arr) && arr.every((n: unknown) => typeof n === 'number' && n >= 0 && n < options.length)) {
      return arr as number[];
    }
  } catch {
    // fall through
  }
  return null;
}
