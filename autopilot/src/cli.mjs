#!/usr/bin/env node
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTOPILOT_DIR, STATE_DIR, loadProfile, profileGaps } from './profile.mjs';
import { screenJobs } from './screen.mjs';
import { Ledger } from './ledger.mjs';
import { buildPacket } from './packet.mjs';
import { parseImport, scanBoards } from './sources.mjs';
import { applyToJob } from './apply.mjs';

const [command, ...args] = process.argv.slice(2);
const profile = loadProfile();
const ledger = new Ledger();
mkdirSync(STATE_DIR, { recursive: true });
const inboxFile = join(STATE_DIR, 'inbox.json');
const packetsFile = join(STATE_DIR, 'packets.json');
const readJson = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);

function report(screened) {
  for (const s of screened) {
    console.log(`[${s.verdict.toUpperCase()} ${s.score}] ${s.job.company} — ${s.job.title} (${s.job.location || 'location?'})`);
    for (const r of s.reasons) console.log(`    + ${r}`);
    for (const f of s.flags) console.log(`    ! ${f}`);
  }
  const counts = {};
  for (const s of screened) counts[s.verdict] = (counts[s.verdict] || 0) + 1;
  console.log('\nVerdicts:', counts, '| Ledger:', ledger.summary());
}

async function main() {
  switch (command) {
    case 'init': {
      const local = join(AUTOPILOT_DIR, 'profile.local.json');
      if (!existsSync(local)) { copyFileSync(join(AUTOPILOT_DIR, 'profile.example.json'), local); console.log('Created autopilot/profile.local.json — fill every REPLACE_ME. It is gitignored.'); }
      else console.log('autopilot/profile.local.json already exists.');
      mkdirSync(join(AUTOPILOT_DIR, 'resumes'), { recursive: true });
      console.log('Put resume PDFs in autopilot/resumes/ (gitignored), matching profile.resumes paths.');
      break;
    }
    case 'doctor': {
      const gaps = profileGaps(profile);
      console.log('Profile:', profile._source);
      console.log(gaps.length ? `Incomplete — submissions blocked until fixed: ${gaps.join(', ')}` : 'Profile complete.');
      console.log('Apply mode:', profile.apply?.mode, '| auto sources:', profile.apply?.autoSubmitSources?.join(', '));
      console.log('Boards configured:', JSON.stringify(profile.sources));
      console.log('Ledger:', ledger.summary());
      break;
    }
    case 'scan': {
      const { jobs, errors } = await scanBoards(profile);
      for (const e of errors) console.error('source error:', e);
      const inbox = [...readJson(inboxFile, []), ...jobs];
      writeFileSync(inboxFile, JSON.stringify(inbox, null, 2));
      console.log(`Scanned ${jobs.length} postings into inbox (${inbox.length} total). Run: node autopilot/src/cli.mjs screen`);
      break;
    }
    case 'import': {
      const file = args[0];
      if (!file) throw new Error('usage: import <file.json|urls.txt> [source]');
      const jobs = parseImport(readFileSync(file, 'utf8'), args[1] || 'import');
      const inbox = [...readJson(inboxFile, []), ...jobs];
      writeFileSync(inboxFile, JSON.stringify(inbox, null, 2));
      console.log(`Imported ${jobs.length} jobs (${inbox.length} in inbox).`);
      break;
    }
    case 'screen': {
      const inbox = readJson(inboxFile, []);
      const screened = screenJobs(inbox, profile, { ledgerKeys: ledger.appliedKeys() });
      for (const s of screened) {
        ledger.record(s.job, s.verdict === 'skip' ? 'skipped' : s.verdict === 'referral' ? 'referral_shortlisted' : 'screened',
          { score: s.score, verdict: s.verdict, reasons: s.reasons, flags: s.flags });
      }
      writeFileSync(join(STATE_DIR, 'screened.json'), JSON.stringify(screened, null, 2));
      report(screened);
      break;
    }
    case 'packets': {
      const screened = readJson(join(STATE_DIR, 'screened.json'), []);
      const cap = profile.targeting.dailyCap;
      let ready = screened.filter((s) => s.verdict === 'apply');
      if (cap) ready = ready.slice(0, cap); // a cap is a ceiling, never a quota to fill with weak matches
      const packets = ready.map((s) => buildPacket(s.job, s, profile));
      for (const p of packets) ledger.record(p, 'packet_ready', { score: p.score, resume: p.resume, proofPointsUsed: p.proofPointsUsed });
      writeFileSync(packetsFile, JSON.stringify(packets, null, 2));
      console.log(`${packets.length} application packets ready in autopilot/state/packets.json`);
      for (const p of packets) console.log(`- ${p.company} — ${p.title} [${p.score}] resume=${p.resume} proof=${p.proofPointsUsed.join('; ')}`);
      break;
    }
    case 'apply': {
      const approvedBatch = args.includes('--approved-batch');
      const packets = readJson(packetsFile, []);
      if (!packets.length) { console.log('No packets. Run screen, then packets.'); break; }
      for (const packet of packets) {
        const result = await applyToJob(packet, profile, { approvedBatch });
        ledger.record(packet, result.state, { detail: result.detail });
        console.log(`${packet.company} — ${packet.title}: ${result.state} (${result.detail})`);
      }
      console.log('Ledger:', ledger.summary());
      break;
    }
    case 'report': {
      const latest = [...ledger.latest().values()];
      for (const e of latest) console.log(`${e.state.padEnd(22)} ${e.company} — ${e.title}${e.detail ? ` (${e.detail})` : ''}`);
      console.log('\nCounts by state:', ledger.summary());
      console.log('Confirmed means a confirmation signal was seen. submitted_unverified / blocked / not_sent are NOT applications made.');
      break;
    }
    default:
      console.log('Usage: node autopilot/src/cli.mjs <init|doctor|scan|import|screen|packets|apply|report>');
      console.log('  apply [--approved-batch]   fill forms; submits only if profile.apply.mode="auto" and every gate passes');
  }
}

main().catch((err) => { console.error(err.message); process.exit(1); });
