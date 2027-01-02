/**
 * Discovery from public, no-auth ATS APIs (Greenhouse / Lever / Ashby) plus
 * file import. Login-walled portals (LinkedIn, Naukri, Instahyre) are NOT
 * scraped: their terms forbid it and sessions/CAPTCHAs make it brittle.
 * Those enter through `import` (exported/dropped links) or through the
 * agent mode in modes/autopilot.md driving the user's own logged-in browser.
 */

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

const stripHtml = (html = '') => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&amp;/g, ' ').replace(/\s+/g, ' ').trim();

export async function fetchGreenhouse(board) {
  const data = await getJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
  return (data.jobs || []).map((j) => ({
    company: board, title: j.title, location: j.location?.name || '',
    url: j.absolute_url, description: stripHtml(j.content || ''), source: 'greenhouse',
    postedAt: j.updated_at || null,
  }));
}

export async function fetchLever(board) {
  const data = await getJson(`https://api.lever.co/v0/postings/${board}?mode=json`);
  return data.map((j) => ({
    company: board, title: j.text, location: j.categories?.location || '',
    workMode: j.workplaceType || '', url: j.hostedUrl,
    description: stripHtml(j.descriptionPlain || j.description || ''), source: 'lever',
    postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null,
  }));
}

export async function fetchAshby(board) {
  const data = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=false`);
  return (data.jobs || []).map((j) => ({
    company: board, title: j.title, location: j.location || '',
    workMode: j.workplaceType || '', remote: j.isRemote === true,
    url: j.jobUrl || j.applyUrl, description: stripHtml(j.descriptionHtml || ''),
    source: 'ashby', postedAt: j.publishedAt || null,
  }));
}

export async function scanBoards(profile) {
  const s = profile.sources || {};
  const tasks = [
    ...(s.greenhouseBoards || []).map((b) => fetchGreenhouse(b)),
    ...(s.leverBoards || []).map((b) => fetchLever(b)),
    ...(s.ashbyBoards || []).map((b) => fetchAshby(b)),
  ];
  const settled = await Promise.allSettled(tasks);
  const jobs = [];
  const errors = [];
  for (const r of settled) {
    if (r.status === 'fulfilled') jobs.push(...r.value);
    else errors.push(String(r.reason?.message || r.reason));
  }
  return { jobs, errors };
}

/** Import jobs dropped from anywhere: a JSON array, or one URL per line. */
export function parseImport(text, source = 'import') {
  const trimmed = text.trim();
  if (trimmed.startsWith('[')) {
    return JSON.parse(trimmed).map((j) => ({ source, ...j }));
  }
  return trimmed.split('\n').map((l) => l.trim()).filter(Boolean).map((url) => ({
    company: 'Unknown (verify on posting)', title: 'Unknown (verify on posting)', url, source, description: '',
  }));
}
