/**
 * Reproduces the "create a scheme of work" flow against the built worker in
 * workerd, with an isolated in-memory D1. Covers per-lesson (LSN, CBC format)
 * scheme rows and verifies the curated KICD curriculum database serves strands
 * across grades.
 *
 *   node scripts/schemes-probe.mjs
 */
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

const ORIGIN = 'http://127.0.0.1:8787';

const mf = new Miniflare({
  modules: true,
  scriptPath: 'dist-worker/index.js',
  compatibilityDate: '2025-06-01',
  compatibilityFlags: ['nodejs_compat'],
  serviceBindings: { ASSETS: async (req) => {
    const u = new URL(req.url);
    if (u.pathname === '/cbc-curriculum.json') {
      try { return new Response(readFileSync('public/cbc-curriculum.json'), { headers: { 'content-type': 'application/json' } }); }
      catch {}
    }
    return new Response('Not found', { status: 404 });
  } },
  d1Databases: { DB: 'schemes-probe' },
  bindings: { APP_ORIGIN: ORIGIN, FREEBUFF_CLIENT_ID: 'test-client-id', FREEBUFF_ISSUER: 'https://freebuff.com/oidc' },
});

const log = (label, res, body) => {
  const head = typeof body === 'string' ? body.slice(0, 350) : JSON.stringify(body).slice(0, 350);
  console.log(`${String(res.status).padEnd(4)} ${label}\n     ${head}\n`);
};

let failures = 0;
const expect = (ok, msg) => { if (!ok) { failures++; console.log('FAIL', msg); } };

try {
  const db = await mf.getD1Database('DB');
  const schema = readFileSync('worker/schema.sql', 'utf8')
    .split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
  for (const stmt of schema.split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => /^(CREATE|INSERT|DROP|ALTER|UPDATE|DELETE|PRAGMA)\b/i.test(s))) {
    await db.exec(stmt);
  }

  const salt = Buffer.from(webcrypto.getRandomValues(new Uint8Array(16))).toString('hex');
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode('Passw0rd!23'), 'PBKDF2', false, ['deriveBits']);
  const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', salt: Buffer.from(salt, 'hex'), iterations: 60000, hash: 'SHA-256' }, key, 256);
  const hash = Buffer.from(bits).toString('hex');
  for (const stmt of [
    `INSERT INTO tenants (id, name, owner_sub, plan) VALUES ('ten_p','Probe School','sub_p','standard')`,
    `INSERT INTO staff (id, tenant_id, name, username, password_hash, salt, must_change_login, active) VALUES ('stf_p','ten_p','Probe Teacher','probe.teacher','${hash}','${salt}',0,1)`,
    `INSERT INTO staff_classes (staff_id, tenant_id, stream) VALUES ('stf_p','ten_p','Grade 1 Alpha')`,
    `INSERT INTO staff_services (staff_id, tenant_id, service) VALUES ('stf_p','ten_p','schemes')`,
    `INSERT INTO staff_services (staff_id, tenant_id, service) VALUES ('stf_p','ten_p','kicd')`,
    `INSERT INTO staff_services (staff_id, tenant_id, service) VALUES ('stf_p','ten_p','lesson_plans')`,
    `INSERT INTO staff_services (staff_id, tenant_id, service) VALUES ('stf_p','ten_p','recordwork')`,
    `INSERT INTO staff_services (staff_id, tenant_id, service) VALUES ('stf_p','ten_p','dashboard')`,
  ]) await db.exec(stmt);
  // Simulate the old default template already stored for a school.
  await db.prepare("INSERT INTO lesson_plan_templates (tenant_id, name, sections) VALUES (?, ?, ?)").bind(
    'ten_p', 'KICD CBC Lesson Plan', JSON.stringify([
      { key: 'sec1', label: 'Specific Learning Outcomes' },
      { key: 'sec2', label: 'Key Inquiry Questions' },
      { key: 'sec3', label: 'Core Competencies' },
      { key: 'sec4', label: 'Values' },
      { key: 'sec5', label: 'Pertinent & Contemporary Issues (PCIs)' },
      { key: 'sec6', label: 'Learning Resources' },
      { key: 'sec7', label: 'Introduction' },
      { key: 'sec8', label: 'Lesson Development (Steps 1-3)' },
      { key: 'sec9', label: 'Conclusion' },
      { key: 'sec10', label: 'Extended Activities' },
      { key: 'sec11', label: 'Assessment' },
      { key: 'sec12', label: "Teacher's Reflection" },
    ])
  ).run();

  let res = await mf.dispatchFetch(`${ORIGIN}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify({ username: 'probe.teacher', password: 'Passw0rd!23' }),
  });
  const body = await res.json();
  log('POST /api/auth/login', res, body);
  expect(res.status === 200, 'login 200');
  const cookie = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const auth = { Cookie: cookie, Origin: ORIGIN };

  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes`, { headers: auth });
  log('GET /api/schemes (empty)', res, await res.json());

  const draft = {
    stream: 'Grade 1 Alpha', subjectId: 'math_p', term: 'Term 1 2026',
    week: 1, lesson: 1, strand: 'Numbers', subStrand: 'Whole numbers 0-9',
    outcomes: 'Count objects up to 9\nRead and write numbers 1-9',
    experiences: 'Grouping counters', inquiry: 'How many?', resources: 'Counters', assessment: 'Observation', remarks: '',
  };

  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
  });
  const created = await res.json();
  log('POST /api/schemes (W1 L1)', res, created);
  expect(res.status === 201 && created?.row?.lesson === 1, 'create W1 L1');

  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, week: 1, lesson: 2, subStrand: 'Whole numbers 10-20' }),
  });
  log('POST /api/schemes (W1 L2 same week allowed)', res, await res.json());
  expect(res.status === 201, 'W1 L2 allowed (per-lesson)');

  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, week: 2, lesson: 1 }),
  });
  log('POST /api/schemes (W2 L1)', res, await res.json());
  expect(res.status === 201, 'W2 L1');

  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, week: 1, lesson: 1 }),
  });
  const dup = await res.json();
  log('POST /api/schemes (duplicate W1 L1)', res, dup);
  expect(res.status === 409 && (dup.code === 'DUPLICATE_LESSON' || dup.code === 'DUPLICATE_WEEK'), 'duplicate slot 409');

  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes`, { headers: auth });
  const listed = await res.json();
  log('GET /api/schemes (after inserts)', res, { count: (listed.rows||[]).length, sample: (listed.rows||[])[0] });
  expect((listed.rows||[]).length === 3, '3 rows listed');

  // Bulk creation: choosing strands for a term writes all their lessons.
  const bulkRows = [
    { ...draft, week: 1, lesson: 1, term: 'Term 2 2026', subStrand: 'Whole numbers 0-9' },
    { ...draft, week: 1, lesson: 2, term: 'Term 2 2026', subStrand: 'Whole numbers 10-20' },
  ];
  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes/bulk`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ stream: draft.stream, subjectId: draft.subjectId, term: 'Term 2 2026', rows: bulkRows }),
  });
  const bulk = await res.json();
  log('POST /api/schemes/bulk (strands for term)', res, bulk);
  expect(res.status === 201 && bulk.created === 2, 'bulk created two lessons');

  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes/bulk`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ stream: draft.stream, subjectId: draft.subjectId, term: 'Term 2 2026', rows: bulkRows }),
  });
  const bulkAgain = await res.json();
  log('POST /api/schemes/bulk (repeat)', res, bulkAgain);
  expect(bulkAgain.created === 0 && bulkAgain.skipped === 2, 'bulk skips occupied slots');

  // A scheme saved before the curriculum merge can have blank content in an
  // occupied slot. Regenerating must repair it instead of skipping forever.
  await db.exec("UPDATE scheme_rows SET outcomes = '', experiences = '', inquiry = '' WHERE term = 'Term 2 2026'");
  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes/bulk`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ stream: draft.stream, subjectId: draft.subjectId, term: 'Term 2 2026', rows: bulkRows }),
  });
  const bulkRepair = await res.json();
  log('POST /api/schemes/bulk (repair blank rows)', res, bulkRepair);
  expect(bulkRepair.created === 0 && bulkRepair.repaired === 2, 'bulk fills existing blank rows');
  const repairedRows = await db.prepare("SELECT outcomes, experiences FROM scheme_rows WHERE term = 'Term 2 2026'").all();
  expect((repairedRows.results || []).every((r) => String(r.outcomes).includes('Count objects')), 'repaired rows now have outcomes');

  // The lesson plan is prepared against an exact scheme row (WK/LSN).
  res = await mf.dispatchFetch(`${ORIGIN}/api/lesson-plans`, { headers: auth });
  const planList = await res.json();
  log('GET /api/lesson-plans (template)', res, planList.template);
  expect((planList.template?.sections || []).some((s) => /organization of learning/i.test(s.label)), 'lesson template includes organization of learning');
  expect((planList.template?.sections || []).some((s) => /extended activity$/i.test(s.label)), 'old stored template is upgraded to Extended Activity');
  expect(!(planList.template?.sections || []).some((s) => /^(values|assessment)$/i.test(s.label)), 'old template sections are replaced');

  const schemeId = created?.row?.id;
  res = await mf.dispatchFetch(`${ORIGIN}/api/lesson-plans`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stream: draft.stream, subjectId: draft.subjectId, lessonDate: '2026-01-12',
      topic: draft.subStrand, subStrand: draft.subStrand, strand: draft.strand,
      schemeId, term: draft.term, week: 1, lesson: 1,
      content: { sec1: draft.outcomes, sec2: draft.inquiry, sec8: draft.experiences },
    }),
  });
  const lp = await res.json();
  log('POST /api/lesson-plans (from scheme)', res, lp);
  expect(res.status === 201 && lp?.plan?.schemeId === schemeId, 'lesson plan linked to scheme');

  res = await mf.dispatchFetch(`${ORIGIN}/api/recordwork`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stream: draft.stream, subjectId: draft.subjectId, term: draft.term, day: '2026-01-12',
      week: 1, lesson: 1, topic: draft.subStrand, strand: draft.strand, subStrand: draft.subStrand,
      workCovered: draft.outcomes, schemeId, lessonPlanId: lp?.plan?.id || '',
      classSize: 40, absences: '1', homework: 'Exercise 2', remarks: 'Most learners met the outcome',
    }),
  });
  log('POST /api/recordwork (after lesson)', res, await res.json());
  expect(res.status === 201, 'record of work saved');
  const rowList = await (await mf.dispatchFetch(`${ORIGIN}/api/recordwork`, { headers: auth })).json();
  const savedRow = (rowList.rows || []).find((r) => r.term === draft.term && r.subStrand === draft.subStrand);
  expect(!!savedRow && savedRow.remarks === 'Most learners met the outcome', 'record of work keeps term, sub-strand and reflection');

  res = await mf.dispatchFetch(`${ORIGIN}/api/schemes`, { headers: auth });
  const tracked = await res.json();
  const trackedRow = (tracked.rows || []).find((r) => r.id === schemeId);
  log('GET /api/schemes (tracking)', res, trackedRow);
  expect(!!trackedRow?.lessonPlanId, 'scheme shows lesson plan ready');
  expect(!!trackedRow?.recordOfWorkId, 'scheme shows record of work / taught');

  // KICD curated database coverage across grades/levels (the seeded asset).
  const kChecks = [
    ['Grade 1', 'math_p', 'Lower Primary'],
    ['Grade 1', 'eng_p', 'Lower Primary'],
    ['Grade 3', 'env_p', 'Lower Primary'],
    ['Grade 4', 'eng_p', 'Upper Primary'],
    ['Grade 6', 'math_p', 'Upper Primary'],
    ['Grade 7', 'math', 'Junior School'],
    ['Grade 7', 'isci', 'Junior School'],
    ['Grade 8', 'math', 'Junior School'],
    ['Grade 9', 'math', 'Junior School'],
    ['Grade 9', 'sost', 'Junior School'],
  ];
  for (const [grade, subject, level] of kChecks) {
    res = await mf.dispatchFetch(`${ORIGIN}/api/kicd?grade=${encodeURIComponent(grade)}&subject=${encodeURIComponent(subject)}`, { headers: auth });
    const k = await res.json();
    const n = (k.designs||[]).length;
    const strands = (k.strands||[]).length;
    log(`GET /api/kicd ${grade} ${subject}`, res, { designs: n, strands, sample: (k.strands||[])[0] });
    expect(n > 0 && strands > 0, `KICD ${grade} ${subject} has designs`);
  }

  // Regression: Grade 1 Measurement → Mass used to be an empty skeleton while
  // the full Mass record sat under the plural strand "Measurements".
  res = await mf.dispatchFetch(`${ORIGIN}/api/kicd?grade=Grade%201&subject=math_p`, { headers: auth });
  const math1 = await res.json();
  const mass = (math1.designs || []).find((d) => /^mass$/i.test(String(d.subStrand || '').trim()));
  log('GET /api/kicd Grade 1 math_p Mass', res, mass);
  expect(!!mass, 'Grade 1 Mass exists');
  expect(!!mass && (mass.outcomes || []).length > 0, 'Grade 1 Mass has outcomes');
  expect(!!mass && (mass.experiences || []).length > 0, 'Grade 1 Mass has learning experiences');
  const shapes = (await (await mf.dispatchFetch(`${ORIGIN}/api/kicd?grade=Grade%201&subject=math_p`, { headers: auth })).json()).designs
    ?.find((d) => /^shapes$/i.test(String(d.subStrand || '').trim()));
  expect(!!shapes && (shapes.experiences || []).length > 0, 'Grade 1 Shapes has learning experiences');

  // Regression: a scheme generated before the Shapes experiences were extracted
  // still has outcomes and inquiry but a blank LEARNING EXPERIENCES cell.
  await db.prepare(
    `INSERT INTO scheme_rows (id, tenant_id, staff_id, author, stream, subject_id, term, week, lesson,
       strand, sub_strand, outcomes, experiences, inquiry, resources, assessment, remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    'sch_blank_shapes', 'ten_p', 'stf_p', 'Probe Teacher', 'Grade 1 Alpha', 'math_p', 'Term 3 2026',
    19, 1, 'Geometry', 'Shapes',
    'By the end of the lesson the learner should be able to:\n• identify rectangles, triangles and circles in objects from the environment.',
    '', 'What shapes can you identify in your class?', '', '', ''
  ).run();
  const repairedShapes = (await (await mf.dispatchFetch(`${ORIGIN}/api/schemes`, { headers: auth })).json()).rows
    ?.find((r) => r.id === 'sch_blank_shapes');
  expect(!!repairedShapes && /patterns/i.test(repairedShapes.experiences), 'blank scheme experiences repaired from curriculum');
  expect(!!repairedShapes && /identify rectangles/i.test(repairedShapes.outcomes), 'existing scheme outcomes are not overwritten');

  // Assessment methods/learning resources come from the curriculum appendix.
  res = await mf.dispatchFetch(`${ORIGIN}/api/kicd?grade=Grade%205&subject=math_p`, { headers: auth });
  const math5 = await res.json();
  const mass5 = (math5.designs || []).find((d) => /^mass$/i.test(String(d.subStrand || '').trim()));
  log('GET /api/kicd Grade 5 math_p Mass', res, mass5);
  expect(!!mass5 && (mass5.assessment || []).length > 0, 'Grade 5 Mass has assessment methods');
  expect(!!mass5 && (mass5.resources || []).length > 0, 'Grade 5 Mass has learning resources');

  if (created?.row?.id) {
    res = await mf.dispatchFetch(`${ORIGIN}/api/schemes`, {
      method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...draft, id: created.row.id, lesson: 1, remarks: 'Edited REFL' }),
    });
    log('PUT /api/schemes', res, await res.json());
    expect(res.status === 200, 'update 200');
  }

  console.log(failures ? `\n${failures} FAILURE(S)` : '\nAll probe checks passed.');
  if (failures) process.exitCode = 1;
} finally {
  await mf.dispose();
}
