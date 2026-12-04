type Verdict = 'approve' | 'reject';
type Condition = 'raw' | 'author' | 'independent';
type Evidence = { label: string; value: unknown };
export type StudyCase = {
  id: string; title: string; metric: string; claim: string; schema: string;
  split: string; origin: string; truth: boolean; records: unknown[];
  author: Evidence[]; independent: Evidence[]; checker_response: string;
};
type StudySplit = 'development' | 'held-out';
type Dependencies = { split?: string; db: D1Database; cases: StudyCase[]; researchKey?: string; now?: () => number };
type Person = { id: string; withdrawal_code: string; practice_response: Verdict | null };
type Assignment = {
  position: number; case_id: string; status: string; snapshot: string; first_display_at: number | null;
};
const conditions: Condition[] = ['raw', 'author', 'independent'];
const windowMs = 180_000;
const total = 6;
const cookieName = 'folio_session';
const openStudy = 'COALESCE((SELECT closed FROM study_state WHERE id=1),0)=0';
const decision = (v: unknown): v is Verdict => v === 'approve' || v === 'reject';

async function digest(value: string) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  return Array.from(hash, x => x.toString(16).padStart(2, '0')).join('');
}

function fail(message: string, status = 400): never {
  throw new ApiError(message, status);
}
class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

function json(body: unknown, status = 200, cookie?: string) {
  const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
  if (cookie) headers.set('set-cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}
function cookie(request: Request, token: string) {
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  return cookieName + '=' + token + '; Path=/; HttpOnly; Max-Age=2592000' +
    (secure ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax');
}
async function input(request: Request) {
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site' ||
      (origin && origin !== new URL(request.url).origin && request.headers.get('sec-fetch-site') !== 'same-origin')) {
    fail('Open the study in its original tab to continue.', 403);
  }
  if (!request.headers.get('content-type')?.startsWith('application/json')) fail('JSON is required.', 415);
  const result = await request.json().catch(() => fail('Invalid request.'));
  if (!result || typeof result !== 'object' || Array.isArray(result)) fail('Invalid request.');
  return result as Record<string, unknown>;
}
async function guarded(fn: () => Promise<Response>) {
  try { return await fn(); }
  catch (err) {
    if (err instanceof ApiError) return json({ error: err.message }, err.status);
    console.error('Study request failed', err instanceof Error ? err.name : 'Server error');
    return json({ error: 'The study could not be saved or loaded. Please retry.' }, 503);
  }
}

function view(item: StudyCase, condition: Condition) {
  const { id, title, metric, claim, schema, records } = item;
  return { id, title, metric, claim, schema, records, condition, evidence: condition === 'raw' ? [] : item[condition] };
}

// Within a development block, share the origin strata across five groups.
// The same records never recur for one reviewer (including the true/false pair).
function developmentGroups(pool: StudyCase[]) {
  const groups: StudyCase[][] = Array.from({ length: 5 }, () => []);
  const used = groups.map(() => new Set<string>());
  const sources = new Map(pool.map(x => [x.id, JSON.stringify(x.records)]));
  const ordered = [...pool].sort((a,b) => a.origin.localeCompare(b.origin) || a.id.localeCompare(b.id));
  for (const item of ordered) {
    const source = sources.get(item.id)!;
    const candidates = groups.map((group, i) => ({ group, i, sameOrigin: group.filter(x => x.origin === item.origin).length }))
      .filter(({group,i}) => group.length < total && !used[i].has(source))
      .sort((a,b) => a.sameOrigin - b.sameOrigin || a.group.length - b.group.length || a.i-b.i);
    if (!candidates.length) throw new Error('Cannot allocate unique sources for the frozen case set.');
    const {group,i} = candidates[0];
    group.push(item);
    used[i].add(source);
  }
  return groups.map(group => group.sort((a,b) => a.id.localeCompare(b.id)));
}

export function allocate(cases: StudyCase[], sequence: number, split: StudySplit = 'development') {
  const pool = cases.filter(x => x.split === split).sort((a,b) => a.id.localeCompare(b.id));
  const expected = split === 'held-out' ? 6 : 30;
  if (pool.length !== expected) throw new Error('Unexpected case count for the frozen study split.');
  const groups = split === 'held-out' ? [pool] : developmentGroups(pool);
  const block = Math.floor(sequence / 3) % groups.length;
  const cycle = Math.floor(sequence / (3 * groups.length));
  return Array.from({ length: total }, (_, position) => {
    const slot = (position + cycle + sequence % 3) % total;
    return { item: groups[block][slot], condition: conditions[(slot + sequence) % 3], position };
  });
}

async function configuredSplit(deps: Dependencies): Promise<StudySplit> {
  const split = deps.split ?? 'development';
  if (split !== 'development' && split !== 'held-out') fail('The configured study split is invalid.',503);
  // Databases created by v1.0 had only development assignments.
  const lock = await deps.db.prepare('SELECT active_split,next_number,EXISTS(SELECT 1 FROM assignments WHERE split<>?) AS conflict FROM study_state WHERE id=1')
    .bind(split).first<{active_split: string | null; next_number: number; conflict: number}>();
  const lockedSplit = lock?.active_split ?? (lock?.next_number ? 'development' : undefined);
  if (lock?.conflict || (lockedSplit && lockedSplit !== split)) fail('This database belongs to a different study split. Restore the configured split or deploy a fresh study.',409);
  return split;
}

function expired(db: D1Database, now: number, personId?: string) {
  const limit = personId ? ' AND participant=?' : '';
  return db.prepare("UPDATE assignments SET status='timeout',decided_at=first_display_at+?,elapsed_ms=? " +
    "WHERE status='open' AND first_display_at <= ? AND " + openStudy + limit)
    .bind(windowMs, windowMs, now - windowMs, ...(personId ? [personId] : []));
}
function participant(db: D1Database, session: string) {
  return db.prepare('SELECT id,withdrawal_code,practice_response FROM participants WHERE session=?').bind(session).first<Person>();
}

async function enroll(deps: Dependencies, session: string, now: number, split: StudySplit) {
  const { db, cases } = deps;
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO study_state(id,active_split) VALUES (1,?)').bind(split),
    db.prepare('UPDATE study_state SET active_split=? WHERE id=1 AND active_split IS NULL').bind(split),
  ]);
  await configuredSplit(deps);
  for (let attempt = 0; attempt < 8; attempt++) {
    if (await participant(db, session)) return;
    const config = await db.prepare('SELECT next_number,closed FROM study_state WHERE id=1').first<{next_number:number;closed:number}>();
    if (!config || config.closed) fail('Enrollment and review have closed.', 409);
    const number = config.next_number;
    const id = crypto.randomUUID();
    const code = crypto.randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase();
    const queries = [db.prepare("INSERT OR IGNORE INTO participants(id,session,withdrawal_code,consent_version,consent_at) " +
      "SELECT ?,?,?,'1',? WHERE EXISTS(SELECT 1 FROM study_state WHERE id=1 AND closed=0 AND next_number=? AND active_split=?)")
      .bind(id, session, code, now, number, split)];
    for (const { item, condition, position } of allocate(cases, number, split)) {
      const snapshot = JSON.stringify(view(item, condition));
      queries.push(db.prepare('INSERT INTO assignments(participant,position,case_id,condition,snapshot,evidence_hash,origin,truth,split,checker_response) ' +
        'SELECT id,?,?,?,?,?,?,?,?,? FROM participants WHERE id=?')
        .bind(position, item.id, condition, snapshot, await digest(snapshot), item.origin, Number(item.truth), item.split, item.checker_response, id));
    }
    queries.push(db.prepare('UPDATE study_state SET next_number=next_number+1 WHERE id=1 AND next_number=? AND EXISTS(SELECT 1 FROM participants WHERE id=?)').bind(number,id));
    await db.batch(queries);
    if (await participant(db, session)) return;
  }
  fail('Another reviewer is enrolling. Please retry.', 503);
}

async function loadState(deps: Dependencies, session: string, now: number) {
  const { db } = deps;
  const base = { completed: 0, total, serverNow: now, studySplit: deps.split ?? 'development' };
  if (await db.prepare('SELECT closed FROM study_state WHERE id=1').first('closed')) return { ...base, stage: 'closed' };
  const person = await participant(db, session);
  if (!person) return { ...base, stage: 'consent' };
  const identity = { ...base, participantKey: person.withdrawal_code };
  const practice = deps.cases.find(x => x.split === 'practice');
  if (!practice) throw new Error('Missing practice task');
  if (!person.practice_response) {
    return { ...identity, stage: 'practice', task: { ...view(practice, 'raw'), startedAt: null, deadline: null } };
  }
  const { results } = await db.prepare('SELECT position,case_id,status,snapshot,first_display_at FROM assignments WHERE participant=? ORDER BY position')
    .bind(person.id).all<Assignment>();
  const completed = results.filter(x => x.status === 'timeout' || x.status === 'completed').length;
  const current = results.find(x => x.status === 'open');
  const previous = results[completed - 1];
  const summary = { ...identity, completed, lastOutcome: previous ? (previous.status === 'timeout' ? 'timeout' : 'recorded') : undefined };
  if (current && current.first_display_at !== null) {
    return { ...summary, stage: 'review', task: { ...JSON.parse(current.snapshot), startedAt: current.first_display_at, deadline: current.first_display_at + windowMs } };
  }
  const expected = practice.truth ? 'approve' : 'reject';
  const rationale = (practice as StudyCase & {adjudication?: string}).adjudication || practice.independent.map(e => e.label + ': ' + e.value).join('. ');
  const practiceFeedback = (person.practice_response === expected ? 'Correct. ' : 'The practice verdict is ' + expected + '. ') + rationale;
  return { ...summary, stage: completed === total ? 'complete' : 'ready', ...(completed === 0 ? { practiceFeedback } : {}) };
}

export async function studyHandler(request: Request, deps: Dependencies) {
  return guarded(async () => {
    const { db } = deps;
    const split = await configuredSplit(deps);
    const now = deps.now?.() ?? Date.now();
    const match = (request.headers.get('cookie') || '').match(/(?:^|;\s*)folio_session=([0-9a-f-]{36})(?:;|$)/);
    const token = match?.[1] ?? crypto.randomUUID();
    const session = await digest(token);
    const person = await participant(db, session);
    if (person) await expired(db, now, person.id).run();
    if (request.method === 'POST') {
      const body = await input(request);
      if (await db.prepare('SELECT closed FROM study_state WHERE id=1').first('closed')) fail('Enrollment and review have closed.', 409);
      if (body.action === 'consent') {
        if (!match) fail('Enable cookies and reload the study before enrolling.', 409);
        if (body.consent !== true) fail('Consent is required.');
        await enroll(deps, session, now, split);
      } else {
        if (!person) fail('Open this study in the browser where you gave consent.', 401);
        if (body.action === 'withdraw') {
          await db.prepare('DELETE FROM participants WHERE id=? AND ' + openStudy).bind(person.id).run();
          return json(await loadState(deps, session, now), 200, cookie(request, crypto.randomUUID()));
        } else if (body.action === 'practice') {
          if (!decision(body.response)) fail('Select a practice verdict.');
          await db.prepare('UPDATE participants SET practice_response=? WHERE id=? AND practice_response IS NULL AND ' + openStudy).bind(body.response,person.id).run();
        } else if (body.action === 'start') {
          if (!person.practice_response) fail('Complete the practice task first.', 409);
          const ordinal = body.expectedOrdinal;
          if (typeof ordinal !== 'number' || !Number.isInteger(ordinal) || ordinal < 1 || ordinal > total)
            fail('Refresh this page in your browser before opening a report.');
          await db.prepare("UPDATE assignments SET status='open',first_display_at=? WHERE participant=? AND status='assigned' AND position=? AND position=" +
            "(SELECT MIN(position) FROM assignments WHERE participant=? AND status IN ('assigned','open')) AND " + openStudy)
            .bind(now,person.id,ordinal - 1,person.id).run();
        } else if (body.action === 'submit') {
          if (typeof body.caseId !== 'string') fail('Missing case ID.');
          const row = await db.prepare('SELECT status,first_display_at FROM assignments WHERE participant=? AND case_id=?')
            .bind(person.id,body.caseId).first<Pick<Assignment,'status'|'first_display_at'>>();
          if (!row || row.status === 'assigned') fail('Open the assigned case first.', 409);
          if (row.status === 'open') {
            if (body.timeout === true) fail('The review timer is still running.', 409);
            if (!decision(body.response) || typeof body.confidence !== 'number' || !Number.isInteger(body.confidence) || body.confidence<1 || body.confidence>5)
              fail('Select a verdict and a confidence level from 1 to 5.');
            await db.prepare("UPDATE assignments SET status='completed',response=?,confidence=?,decided_at=?,elapsed_ms=max(0,?-first_display_at) " +
              "WHERE participant=? AND case_id=? AND status='open' AND first_display_at>? AND " + openStudy)
              .bind(body.response,body.confidence,now,now,person.id,body.caseId,now-windowMs).run();
          }
        } else fail('Unknown review action.');
      }
    } else if (request.method !== 'GET') fail('Method not allowed.', 405);
    return json(await loadState(deps, session, now), 200, match ? undefined : cookie(request, token));
  });
}

async function allowResearch(request: Request, key: string | undefined) {
  if (!key) fail('Coordinator access has not been configured.', 503);
  const supplied = request.headers.get('authorization') || '';
  if (!supplied.startsWith('Bearer ') || supplied.length > 1024) fail('Enter your coordinator key.', 403);
  const [candidate, expected] = await Promise.all([digest(supplied.slice(7)), digest(key)]);
  let mismatch = 0;
  for (let i=0; i<expected.length; i++) mismatch |= candidate.charCodeAt(i) ^ expected.charCodeAt(i);
  if (mismatch !== 0) fail('The coordinator key was not recognized.', 403);
}

export async function researchHandler(request: Request, deps: Dependencies) {
  return guarded(async () => {
    await allowResearch(request, deps.researchKey);
    const { db } = deps;
    const split = await configuredSplit(deps);
    const now = deps.now?.() ?? Date.now();
    if (request.method === 'POST') {
      const body = await input(request);
      if (body.action === 'close') {
        if (body.confirm !== 'CLOSE AND ANONYMIZE') fail('Enter the confirmation phrase to close the study.');
        await db.batch([
          db.prepare('INSERT OR IGNORE INTO study_state(id,active_split) VALUES (1,?)').bind(split),
          expired(db,now),
          db.prepare('UPDATE study_state SET closed=1 WHERE id=1'),
          db.prepare('UPDATE participants SET session=NULL,withdrawal_code=NULL,consent_at=NULL,practice_response=NULL'),
          db.prepare('UPDATE assignments SET first_display_at=NULL,decided_at=NULL'),
        ]);
      } else if (body.action === 'withdraw') {
        if (typeof body.participantKey !== 'string') fail('Enter the participant ID.');
        if (await db.prepare('SELECT closed FROM study_state WHERE id=1').first('closed')) fail('The study has already been anonymized.',409);
        const result = await db.prepare('DELETE FROM participants WHERE withdrawal_code=? AND ' + openStudy)
          .bind(body.participantKey.trim().toUpperCase()).run();
        if (!result.meta.changes) fail('No active participant matches that ID.',404);
      } else fail('Unknown coordinator action.');
    } else if (request.method !== 'GET') fail('Method not allowed.',405);
    await expired(db,now).run();
    const closed = Boolean(await db.prepare('SELECT closed FROM study_state WHERE id=1').first('closed'));
    const { results } = await db.prepare("SELECT participant AS participant_key,case_id,split,origin,truth,condition,response,confidence," +
      "elapsed_ms/1000.0 AS elapsed_s,status='timeout' AS timeout,evidence_hash,status,checker_response," +
      "NULL AS first_display_at,NULL AS decided_at FROM assignments ORDER BY participant,position").all();
    return json({ version: 1, closed, studySplit: split, rows: results.map(row => ({ ...row, timeout: Boolean(row.timeout), truth: Boolean(row.truth) })) });
  });
}
