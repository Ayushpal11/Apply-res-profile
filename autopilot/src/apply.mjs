import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AUTOPILOT_DIR, ROOT, profileGaps } from './profile.mjs';
import { answerFor } from './packet.mjs';

/**
 * Browser applier. Uses a persistent Playwright profile so the user signs in
 * ONCE by hand (Google sign-in preferred); passwords are never stored or typed
 * by this code, and CAPTCHAs are left to the human.
 *
 * Submission policy (the repo's core safety contract):
 *  - mode "review" (default): fill everything, STOP before submit.
 *  - mode "auto": submit only when ALL hold — profile complete, score >=
 *    autoSubmitMinScore, source in autoSubmitSources, and the batch was
 *    explicitly approved (--approved-batch). Anything else stops for review.
 * A submission counts as confirmed only when a confirmation signal is seen;
 * otherwise it is recorded submitted_unverified, never "applied".
 */

export function canAutoSubmit(packet, profile, { approvedBatch = false } = {}) {
  const a = profile.apply || {};
  const blockers = [];
  if (a.mode !== 'auto') blockers.push('apply.mode is "review" — human clicks submit');
  if (profileGaps(profile).length) blockers.push(`profile incomplete: ${profileGaps(profile).join(', ')}`);
  if (packet.score < (a.autoSubmitMinScore ?? 85)) blockers.push(`score ${packet.score} below auto-submit threshold ${a.autoSubmitMinScore ?? 85}`);
  if (!(a.autoSubmitSources || []).includes(packet.source)) blockers.push(`source "${packet.source}" not in autoSubmitSources`);
  if (a.requireExplicitBatchApproval && !approvedBatch) blockers.push('batch not explicitly approved (--approved-batch)');
  if (packet.flags?.length) blockers.push(`open flags need a human look: ${packet.flags.join('; ')}`);
  return { ok: blockers.length === 0, blockers };
}

export async function applyToJob(packet, profile, { approvedBatch = false, headless = false } = {}) {
  const gaps = profileGaps(profile);
  if (gaps.length) return { state: 'blocked', detail: `profile incomplete: ${gaps.join(', ')}` };
  const resumePath = resolve(ROOT, packet.resume);
  if (!existsSync(resumePath)) return { state: 'blocked', detail: `resume not found: ${packet.resume}` };
  if (!packet.url) return { state: 'blocked', detail: 'no application URL' };

  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    return { state: 'blocked', detail: 'playwright not installed — run npm install in the repo root' };
  }

  const context = await chromium.launchPersistentContext(join(AUTOPILOT_DIR, 'browser-profile'), { headless });
  const page = context.pages()[0] || (await context.newPage());
  try {
    await page.goto(packet.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const filled = [];
    const unanswered = [];

    const fields = await page.$$('input:not([type=hidden]):not([type=submit]):not([type=file]), textarea, select');
    for (const field of fields) {
      const label = await field.evaluate((el) => {
        const byFor = el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent;
        const wrapping = el.closest('label')?.textContent;
        return (byFor || wrapping || el.getAttribute('aria-label') || el.placeholder || el.name || '').trim();
      });
      if (!label) continue;
      const answer = /why|cover letter|tell us|interest|motivation/i.test(label) ? packet.whyFit : answerFor(label, profile);
      if (answer === null || answer === undefined) { unanswered.push(label); continue; }
      try {
        const tag = await field.evaluate((el) => el.tagName.toLowerCase());
        if (tag === 'select') await field.selectOption({ label: String(answer) }).catch(() => field.selectOption(String(answer)));
        else await field.fill(String(answer));
        filled.push(label);
      } catch { unanswered.push(label); }
    }

    const upload = await page.$('input[type=file]');
    if (upload) { await upload.setInputFiles(resumePath); filled.push('resume upload'); }

    if (unanswered.length) {
      return { state: 'blocked', detail: `unanswered screening questions (never guessed): ${unanswered.join(' | ')}`, filled };
    }

    const gate = canAutoSubmit(packet, profile, { approvedBatch });
    if (!gate.ok) {
      return { state: 'awaiting_approval', detail: `form filled, stopped before submit — ${gate.blockers.join('; ')}`, filled };
    }

    const submit = await page.$('button[type=submit], input[type=submit], button:has-text("Submit"), button:has-text("Apply")');
    if (!submit) return { state: 'blocked', detail: 'no submit control found', filled };
    await submit.click();
    await page.waitForTimeout(4000);
    const bodyText = (await page.textContent('body').catch(() => '')) || '';
    const confirmed = /thank you|application (received|submitted|complete)|successfully applied|we('| ha)ve received/i.test(bodyText);
    return {
      state: confirmed ? 'confirmed' : 'submitted_unverified',
      detail: confirmed ? 'confirmation signal seen on page' : 'submitted, but no confirmation signal — verify via portal status / confirmation mail',
      filled,
    };
  } finally {
    await context.close();
  }
}
