/**
 * Application packet builder.
 *
 * Two hard rules carried over from applying by hand:
 *  1. Answer the question that was asked — compensation / notice / start date
 *     appear ONLY in fields that ask for them, never appended to essays.
 *  2. Draft only from evidence in the profile. Excluded projects are never
 *     cited, even when they are the closest example.
 */

const norm = (s = '') => String(s).toLowerCase();

const QUESTION_RULES = [
  [/current (ctc|salary|compensation)|present (ctc|salary)/, (p) => `${p.answers.currentCtcLpa} LPA`],
  [/expected (ctc|salary|compensation)|salary expectation/, (p) => `${p.answers.expectedCtcLpa} LPA`],
  [/notice period/, (p) => `${p.answers.noticePeriodDays} days`],
  [/earliest start|start date|when can you (join|start)|availability/, (p) => p.answers.earliestStart],
  [/protected veteran|veteran status/, (p) => p.answers.protectedVeteran],
  [/military service|served in the military/, (p) => p.answers.militaryService],
  [/disability/, (p) => p.answers.disabilityStatus],
  [/sponsor|visa/, (p, q) => (/india/.test(norm(q)) ? 'No sponsorship needed for India' : p.answers.needsVisaSponsorshipAbroad)],
  [/authorized to work|work authorization|legally authorized/, (p) => p.answers.workAuthorizationIndia],
  [/relocat/, (p) => p.answers.willingToRelocate],
  [/how did you hear|source|referral source/, (p) => p.answers.howHeard],
  [/years of experience|total experience/, (p) => String(p.candidate.totalExperienceYears)],
  [/current (company|employer)/, (p) => p.candidate.currentEmployer],
  [/current (title|role|designation)/, (p) => p.candidate.currentTitle],
  [/linkedin/, (p) => p.candidate.linkedin],
  [/github/, (p) => p.candidate.github],
  [/portfolio|website/, (p) => p.candidate.portfolio],
  [/full name|^name$/, (p) => p.candidate.fullName],
  [/first name/, (p) => p.candidate.fullName.split(' ')[0]],
  [/last name|surname/, (p) => p.candidate.fullName.split(' ').slice(1).join(' ')],
  [/e-?mail/, (p) => p.candidate.email],
  [/phone|mobile|contact number/, (p) => p.candidate.phone],
  [/city|location/, (p) => p.candidate.city],
  [/postal|pin ?code|zip/, (p) => p.candidate.postalCode],
  [/address/, (p) => `${p.candidate.city} ${p.candidate.postalCode}`], // city + pin only, by standing instruction
  [/degree|education/, (p) => p.candidate.degree],
  [/university|institution|college/, (p) => p.candidate.institution],
  [/graduation year|year of (passing|graduation)/, (p) => String(p.candidate.graduationYear)],
];

/** Answer for one form field, or null when the profile does not cover it (ask, never guess). */
export function answerFor(question, profile) {
  const q = norm(question);
  for (const [pattern, fn] of QUESTION_RULES) {
    if (pattern.test(q)) {
      const value = fn(profile, question);
      return value === 'REPLACE_ME' || value === undefined ? null : value;
    }
  }
  return null;
}

export function selectProofPoints(job, profile, limit = 3) {
  const body = norm(`${job.title} ${job.description || ''}`);
  return profile.proofPoints
    .filter((pp) => !profile.excludedFromApplications.some((x) => norm(pp.name).includes(norm(x)) || norm(pp.text).includes(norm(x))))
    .map((pp) => ({ pp, hits: pp.keywords.filter((k) => body.includes(norm(k))).length }))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, limit)
    .map(({ pp }) => pp);
}

export function buildPacket(job, screening, profile) {
  const proof = selectProofPoints(job, profile);
  const resume = profile.resumes[screening.family] || profile.resumes.default;
  const whyFit = [
    `I am a ${profile.candidate.currentTitle} at ${profile.candidate.currentEmployer} (${profile.candidate.totalExperienceYears} years) applying for ${job.title} at ${job.company}.`,
    ...proof.map((pp) => pp.text),
  ].join(' ');
  // Guard: an excluded project must never leak into generated text.
  for (const x of profile.excludedFromApplications) {
    if (norm(whyFit).includes(norm(x))) throw new Error(`excluded project "${x}" leaked into packet for ${job.company}`);
  }
  return {
    company: job.company, title: job.title, url: job.url || null, source: job.source || null,
    family: screening.family, score: screening.score, verdict: screening.verdict,
    reasons: screening.reasons, flags: screening.flags,
    resume, whyFit, proofPointsUsed: proof.map((p) => p.name),
    standardAnswers: Object.fromEntries(
      ['Current CTC', 'Expected CTC', 'Notice period', 'Earliest start date', 'Protected veteran status',
       'Military service', 'Disability status', 'Visa sponsorship', 'Willing to relocate', 'How did you hear about this role']
        .map((q) => [q, answerFor(q, profile)]),
    ),
  };
}
