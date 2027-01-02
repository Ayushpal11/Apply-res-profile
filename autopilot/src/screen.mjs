/**
 * Deterministic screening gate — the same checks applied by hand before any
 * application: experience band first, role family, location / visa, seniority,
 * company stability, referral routing, duplicates. No LLM, no fabrication:
 * every verdict carries its reasons so a human (or agent) can audit it.
 */

const norm = (s = '') => String(s).toLowerCase().replace(/[^a-z0-9+#.\- ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function jobKey(job) {
  const company = norm(job.company).replace(/\b(inc|ltd|llc|pvt|private|limited|technologies|labs)\b/g, '').trim();
  const title = norm(job.title).replace(/\b(i|ii|iii|1|2|3)\b/g, '').trim();
  return `${company}::${title}`;
}

/** Parse "1-2 years", "2+ years", "up to 3 years", "minimum 5 years" from text. */
export function parseExperience(text = '') {
  const t = norm(text);
  let m = t.match(/(\d+(?:\.\d+)?)\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(?:years|yrs)/);
  if (m) return { min: +m[1], max: +m[2] };
  m = t.match(/(?:up to|max(?:imum)? of)\s*(\d+(?:\.\d+)?)\s*(?:years|yrs)/);
  if (m) return { min: 0, max: +m[1] };
  m = t.match(/(\d+(?:\.\d+)?)\s*\+\s*(?:years|yrs)/);
  if (m) return { min: +m[1], max: Infinity };
  m = t.match(/(?:at least|minimum(?: of)?|min\.?)\s*(\d+(?:\.\d+)?)\s*(?:years|yrs)/);
  if (m) return { min: +m[1], max: Infinity };
  m = t.match(/(\d+(?:\.\d+)?)\s*(?:years|yrs)(?: of)? experience/);
  if (m) return { min: +m[1], max: Infinity };
  return null;
}

export function detectFamily(job, profile) {
  const hay = norm(`${job.title} ${job.description || ''}`);
  const title = norm(job.title);
  const hits = {};
  for (const [family, terms] of Object.entries(profile.targeting.families)) {
    hits[family] = terms.filter((term) => hay.includes(norm(term))).length
      + 2 * terms.filter((term) => title.includes(norm(term))).length;
  }
  const best = Object.entries(hits).sort((a, b) => b[1] - a[1])[0];
  return { family: best && best[1] > 0 ? best[0] : null, hits };
}

const VISA_TERMS = ['visa sponsorship', 'sponsor visa', 'sponsorship available', 'relocation and visa', 'work permit sponsorship'];
const INDIA_TERMS = ['india', 'gurugram', 'gurgaon', 'bengaluru', 'bangalore', 'noida', 'delhi', 'hyderabad', 'pune', 'mumbai', 'chennai'];

export function screenJob(job, profile, { ledgerKeys = new Set() } = {}) {
  const t = profile.targeting;
  const reasons = [];
  const flags = [];
  let score = 50;

  if (ledgerKeys.has(jobKey(job))) {
    return { verdict: 'skip', score: 0, family: null, reasons: ['duplicate: already in ledger for this company + role'], flags };
  }

  const title = norm(job.title);
  const excludedTitle = t.excludeTitleTerms.find((term) => new RegExp(`\\b${term}\\b`).test(title));
  if (excludedTitle) {
    return { verdict: 'skip', score: 0, family: null, reasons: [`title contains excluded seniority/domain term: ${excludedTitle}`], flags };
  }
  const body = norm(`${job.title} ${job.description || ''}`);
  const excluded = t.excludeTerms.find((term) => body.includes(norm(term)));
  if (excluded) return { verdict: 'skip', score: 0, family: null, reasons: [`excluded domain: ${excluded}`], flags };

  // 1. Experience gate — checked first, before any form is opened.
  const exp = job.experience || parseExperience(job.description || '');
  if (exp) {
    if (exp.min > t.experienceYears.stretchMax) {
      return { verdict: 'skip', score: 0, family: null, reasons: [`experience band ${exp.min}+ years is above the ${t.experienceYears.max}-year target (stretch ${t.experienceYears.stretchMax})`], flags };
    }
    if (exp.min > t.experienceYears.max) { flags.push(`stretch: asks ${exp.min}+ years`); score -= 15; }
    else { reasons.push(`experience band ${exp.min}-${exp.max === Infinity ? '∞' : exp.max} years overlaps target`); score += 15; }
  } else {
    flags.push('experience band not stated — verify on the posting page before applying');
  }

  // 2. Role family. AI roles are mandatory to apply to; backend/product in scope.
  const { family, hits } = detectFamily(job, profile);
  if (!family) return { verdict: 'skip', score: 0, family, reasons: ['no target role family matched (AI / backend / product)'], flags };
  reasons.push(`role family: ${family}`);
  score += Math.min(20, hits[family] * 4);
  if (t.mandatoryFamilies.includes(family)) { reasons.push('mandatory family — must apply if gates pass'); score += 10; }

  // 3. Location / remote / visa. Abroad counts only with proven sponsorship.
  const loc = norm(`${job.location || ''} ${job.workMode || ''}`);
  const isRemote = /remote|work from home|wfh/.test(loc) || job.remote === true;
  const isIndia = INDIA_TERMS.some((term) => loc.includes(term));
  const hasVisa = VISA_TERMS.some((term) => body.includes(term));
  if (isIndia) { reasons.push('India location'); score += 10; }
  else if (isRemote && !loc.replace(/remote/g, '').trim()) { reasons.push('fully remote, no country restriction stated'); score += 8; flags.push('confirm remote eligibility from India on the posting'); }
  else if (hasVisa) { reasons.push('abroad role with visa sponsorship stated by employer'); score += 8; }
  else if (t.abroadRequiresVisaSponsorship && loc) {
    return { verdict: 'skip', score: 0, family, reasons: [`location "${job.location}" is abroad/unclear with no visa sponsorship stated — relocation alone is a near miss`], flags };
  } else flags.push('location unclear — verify before applying');

  // 4. Skill overlap against the real profile.
  const matched = profile.skills.filter((s) => body.includes(norm(s)));
  if (matched.length) { reasons.push(`skills matched: ${matched.slice(0, 8).join(', ')}`); score += Math.min(15, matched.length * 3); }
  else flags.push('no listed skills found in description — weak evidence of fit');

  // 5. Company stability preference (never a hard gate for big named companies).
  if (job.companyEmployees && job.companyEmployees < t.minCompanyEmployeesPreferred) {
    flags.push(`small company (~${job.companyEmployees} employees, preference is ${t.minCompanyEmployeesPreferred}+)`);
    score -= 10;
  }

  score = Math.max(0, Math.min(100, score));

  // 6. Referral companies are shortlisted, never applied to directly.
  const referral = t.referralCompanies.find((c) => norm(c) === norm(job.company));
  if (referral) return { verdict: 'referral', score, family, reasons: [...reasons, `referral available at ${referral} — shortlist for referral, do not apply directly`], flags };

  const verdict = score >= 70 ? 'apply' : score >= 50 ? 'review' : 'skip';
  return { verdict, score, family, reasons, flags };
}

export function screenJobs(jobs, profile, opts) {
  return jobs
    .map((job) => ({ job, ...screenJob(job, profile, opts) }))
    .sort((a, b) => b.score - a.score);
}
