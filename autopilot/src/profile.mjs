import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const AUTOPILOT_DIR = join(ROOT, 'autopilot');
export const STATE_DIR = join(AUTOPILOT_DIR, 'state');

export function loadProfile(path = join(AUTOPILOT_DIR, 'profile.local.json')) {
  const example = join(AUTOPILOT_DIR, 'profile.example.json');
  const file = existsSync(path) ? path : example;
  const profile = JSON.parse(readFileSync(file, 'utf8'));
  profile._source = file;
  profile._isExample = file === example;
  return profile;
}

/** Fields that must be real before anything is submitted in the user's name. */
export function profileGaps(profile) {
  const gaps = [];
  const check = (label, value) => {
    if (value === undefined || value === null || value === '' || value === 'REPLACE_ME') gaps.push(label);
  };
  check('candidate.email', profile.candidate?.email);
  check('candidate.phone', profile.candidate?.phone);
  check('answers.currentCtcLpa', profile.answers?.currentCtcLpa);
  check('answers.expectedCtcLpa', profile.answers?.expectedCtcLpa);
  check('answers.noticePeriodDays', profile.answers?.noticePeriodDays);
  if (profile._isExample) gaps.push('profile.local.json (still using the committed example)');
  return gaps;
}
