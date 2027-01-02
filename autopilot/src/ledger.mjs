import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STATE_DIR } from './profile.mjs';
import { jobKey } from './screen.mjs';

/**
 * Append-only ledger. States are kept strictly separate so a blocked or
 * unverified application is never reported as submitted:
 *   discovered -> screened -> packet_ready -> awaiting_approval
 *   -> submitted_unverified -> confirmed
 *   side states: blocked, not_sent, skipped, referral_shortlisted
 */
export const STATES = ['discovered', 'screened', 'packet_ready', 'awaiting_approval', 'submitted_unverified', 'confirmed', 'blocked', 'not_sent', 'skipped', 'referral_shortlisted'];

export class Ledger {
  constructor(dir = STATE_DIR) {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'ledger.jsonl');
  }

  entries() {
    if (!existsSync(this.file)) return [];
    return readFileSync(this.file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  }

  record(job, state, detail = {}) {
    if (!STATES.includes(state)) throw new Error(`unknown ledger state: ${state}`);
    const entry = {
      at: new Date().toISOString(), key: jobKey(job), company: job.company, title: job.title,
      url: job.url || null, source: job.source || null, state, ...detail,
    };
    appendFileSync(this.file, JSON.stringify(entry) + '\n');
    return entry;
  }

  /** Latest state per company+role. */
  latest() {
    const map = new Map();
    for (const e of this.entries()) map.set(e.key, e);
    return map;
  }

  /** Keys that must not be applied to again. */
  appliedKeys() {
    const done = new Set(['submitted_unverified', 'confirmed', 'awaiting_approval', 'packet_ready']);
    return new Set([...this.latest().values()].filter((e) => done.has(e.state)).map((e) => e.key));
  }

  summary() {
    const counts = {};
    for (const e of this.latest().values()) counts[e.state] = (counts[e.state] || 0) + 1;
    return counts;
  }
}
