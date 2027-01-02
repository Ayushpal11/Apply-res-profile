import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseExperience, screenJob, jobKey } from '../src/screen.mjs';
import { answerFor, buildPacket } from '../src/packet.mjs';
import { canAutoSubmit } from '../src/apply.mjs';

const profile = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'profile.example.json'), 'utf8'));
profile.answers = { ...profile.answers, currentCtcLpa: 11, expectedCtcLpa: 21, noticePeriodDays: 30, earliestStart: 'February 2027' };
profile.candidate = { ...profile.candidate, email: 'a@example.com', phone: '+91-0000000000' };

const aiJob = {
  company: 'Acme AI', title: 'AI Engineer', location: 'Bengaluru, India', source: 'greenhouse',
  url: 'https://example.com/jobs/1',
  description: 'Build LLM and RAG products with Python and LangChain. 1-2 years of experience.',
};

test('experience parsing', () => {
  assert.deepEqual(parseExperience('1-2 years'), { min: 1, max: 2 });
  assert.deepEqual(parseExperience('5+ years of experience'), { min: 5, max: Infinity });
  assert.deepEqual(parseExperience('up to 3 years'), { min: 0, max: 3 });
  assert.equal(parseExperience('no band here'), null);
});

test('matched AI role in India is apply', () => {
  const s = screenJob(aiJob, profile);
  assert.equal(s.verdict, 'apply');
  assert.equal(s.family, 'ai');
});

test('senior / high-experience roles are skipped before any form', () => {
  assert.equal(screenJob({ ...aiJob, title: 'Senior AI Engineer' }, profile).verdict, 'skip');
  assert.equal(screenJob({ ...aiJob, description: 'LLM role. 5+ years of experience.' }, profile).verdict, 'skip');
});

test('abroad without visa sponsorship is skipped; with sponsorship it passes', () => {
  assert.equal(screenJob({ ...aiJob, location: 'Berlin, Germany' }, profile).verdict, 'skip');
  const sponsored = screenJob({ ...aiJob, location: 'Berlin, Germany', description: aiJob.description + ' Visa sponsorship available.' }, profile);
  assert.notEqual(sponsored.verdict, 'skip');
});

test('referral companies are shortlisted, never applied to directly', () => {
  const s = screenJob({ ...aiJob, company: 'Cisco' }, profile);
  assert.equal(s.verdict, 'referral');
});

test('duplicates are skipped via ledger keys', () => {
  const s = screenJob(aiJob, profile, { ledgerKeys: new Set([jobKey(aiJob)]) });
  assert.equal(s.verdict, 'skip');
  assert.match(s.reasons[0], /duplicate/);
});

test('compensation answers only the field that asks', () => {
  assert.equal(answerFor('What is your expected CTC?', profile), '21 LPA');
  assert.equal(answerFor('Why do you want this role?', profile), null);
  assert.equal(answerFor('Notice period', profile), '30 days');
  assert.equal(answerFor('Are you a protected veteran?', profile), 'I am not a protected veteran');
  assert.equal(answerFor('Street address', profile), 'Gurugram 122002');
});

test('packet cites proof points and never the excluded project', () => {
  const packet = buildPacket(aiJob, screenJob(aiJob, profile), profile);
  assert.ok(packet.proofPointsUsed.length > 0);
  assert.ok(!packet.whyFit.toLowerCase().includes('patientsfollowup'));
  assert.equal(packet.standardAnswers['Expected CTC'], '21 LPA');
});

test('auto-submit gate: review mode never submits', () => {
  const packet = { score: 99, source: 'greenhouse', flags: [] };
  assert.equal(canAutoSubmit(packet, profile, { approvedBatch: true }).ok, false);
  const auto = structuredClone(profile);
  auto.apply.mode = 'auto';
  assert.equal(canAutoSubmit(packet, auto, { approvedBatch: true }).ok, true);
  assert.equal(canAutoSubmit(packet, auto, { approvedBatch: false }).ok, false);
  assert.equal(canAutoSubmit({ ...packet, source: 'linkedin' }, auto, { approvedBatch: true }).ok, false);
});
