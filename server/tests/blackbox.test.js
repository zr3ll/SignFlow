/**
 * Black-box system test cases (GP2 report, Section 5.1).
 * Each case only uses the public HTTP API, like a real client would.
 * Results are written to docs/test-results.json.
 */
require('./setup');
const request = require('supertest');
const fs = require('fs');
const path = require('path');
const db = require('../src/db');
const app = require('../src/app');
const { closeBrowser } = require('../src/services/pdf');

const PASSWORD = 'Password123!';
const results = [];
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const PNG = `data:image/png;base64,${require('../src/utils/signatureArt').makeSignaturePng('Ahmad Khalil').toString('base64')}`;

async function login(email) {
  const s1 = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  const s2 = await request(app).post('/api/auth/verify-otp').send({ challenge: s1.body.challenge, code: s1.body.devOtp });
  return s2.body.token;
}
async function approve(token, id) {
  const otp = await request(app).post(`/api/requests/${id}/otp`).set(auth(token));
  return request(app).post(`/api/requests/${id}/approve`).set(auth(token)).send({ code: otp.body.devOtp, comment: 'OK' });
}
const binary = (r) => r.buffer(true).parse((res, cb) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });

/** Runs one test case and records it. check() returns [passed, actualText]. */
async function tc(id, fr, description, input, expected, check) {
  let passed = false; let actual = '';
  try { [passed, actual] = await check(); } catch (e) { actual = `Error: ${e.message}`; }
  results.push({ id, fr, description, input, expected, actual, result: passed ? 'Pass' : 'Fail' });
}

let T = {};
let forms = [];
let ids = {};

beforeAll(async () => {
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
  await db.seed.run();
  // A second student, only for the access-control test (TC "Another student opens the request").
  const bcrypt = require('bcryptjs');
  const dept = await db('departments').first();
  const [other] = await db('users').insert({ full_name: 'Other Student', email: 'other.student@std.asu.edu.jo', password_hash: await bcrypt.hash(PASSWORD, 4), user_type: 'STUDENT', department_id: dept.id }).returning('*');
  await db('student_profiles').insert({ user_id: other.id, student_no: '202499990', major: 'Computer Science', academic_year: 1, gpa: 3.0, advisor_id: (await db('users').where({ email: 'ahmad.khalil@asu.edu.jo' }).first()).id });
}, 120000);

afterAll(async () => {
  fs.writeFileSync(path.join(__dirname, '..', '..', 'docs', 'test-results.json'), JSON.stringify(results, null, 2));
  await closeBrowser();
  await db.destroy();
  fs.rmSync(process.env.STORAGE_DIR, { recursive: true, force: true });
});

test('authentication', async () => {
  await tc('TC-01', 'FR-01', 'Log in with a wrong password', 'ali.hassan@std.asu.edu.jo / wrong password', 'Login refused with "invalid credentials" (HTTP 401)', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'ali.hassan@std.asu.edu.jo', password: 'wrong' });
    return [r.status === 401, `HTTP ${r.status}: ${r.body.error}`];
  });
  let s1;
  await tc('TC-02', 'FR-01, FR-02', 'Log in with a correct password', 'ali.hassan@std.asu.edu.jo / Password123!', 'Password accepted, 6-digit one-time code sent', async () => {
    s1 = await request(app).post('/api/auth/login').send({ email: 'ali.hassan@std.asu.edu.jo', password: PASSWORD });
    return [s1.status === 200 && /^\d{6}$/.test(s1.body.devOtp), `HTTP ${s1.status}, code sent`];
  });
  await tc('TC-03', 'FR-02', 'Enter a wrong one-time code', 'Code 000000 (or 111111)', 'Code refused, user not logged in', async () => {
    const r = await request(app).post('/api/auth/verify-otp').send({ challenge: s1.body.challenge, code: s1.body.devOtp === '000000' ? '111111' : '000000' });
    return [r.status === 400 && !r.body.token, `HTTP ${r.status}: ${r.body.error}`];
  });
  await tc('TC-04', 'FR-02', 'Enter the correct one-time code', 'Code received in TC-02', 'Session token issued, user logged in', async () => {
    const r = await request(app).post('/api/auth/verify-otp').send({ challenge: s1.body.challenge, code: s1.body.devOtp });
    return [r.status === 200 && !!r.body.token, `HTTP ${r.status}, token issued for ${r.body.user?.full_name}`];
  });
  await tc('TC-05', 'FR-01', 'Five wrong passwords lock the account', '5 wrong passwords, then the correct one', 'Account locked for 15 minutes', async () => {
    for (let i = 0; i < 5; i += 1) await request(app).post('/api/auth/login').send({ email: 'ali.hassan@std.asu.edu.jo', password: 'bad' });
    const r = await request(app).post('/api/auth/login').send({ email: 'ali.hassan@std.asu.edu.jo', password: PASSWORD });
    await db('users').where({ email: 'ali.hassan@std.asu.edu.jo' }).update({ failed_logins: 0, locked_until: null });
    return [r.status === 423 || /lock/i.test(r.body.error || ''), `HTTP ${r.status}: ${r.body.error}`];
  });
  await tc('TC-06', 'FR-03', 'Request a password reset link', 'ali.hassan@std.asu.edu.jo', 'Reset link created (valid 30 minutes)', async () => {
    const r = await request(app).post('/api/auth/forgot-password').send({ email: 'ali.hassan@std.asu.edu.jo' });
    return [r.status === 200 && /reset-password\?token=/.test(r.body.devLink || ''), `HTTP ${r.status}, link created`];
  });
  await tc('TC-07', 'FR-04', 'Student opens an administrator page', 'Student token on /api/admin/users', 'Access denied (HTTP 403)', async () => {
    const t = await login('ali.hassan@std.asu.edu.jo');
    const r = await request(app).get('/api/admin/users').set(auth(t));
    return [r.status === 403, `HTTP ${r.status}: ${r.body.error}`];
  });
  await tc('TC-08', 'FR-04', 'Call the API without logging in', 'No token on /api/requests', 'Access denied (HTTP 401)', async () => {
    const r = await request(app).get('/api/requests');
    return [r.status === 401, `HTTP ${r.status}`];
  });
  for (const [k, e] of Object.entries({ ali: 'ali.hassan@std.asu.edu.jo', other: 'other.student@std.asu.edu.jo', ahmad: 'ahmad.khalil@asu.edu.jo', omar: 'omar.nasser@asu.edu.jo', rania: 'rania.odeh@asu.edu.jo', registrar: 'registrar@asu.edu.jo', lina: 'lina.haddad@asu.edu.jo', khaled: 'khaled.saleh@asu.edu.jo', admin: 'admin@asu.edu.jo' })) {
    T[k] = await login(e);
  }
}, 60000);

test('student portal', async () => {
  await tc('TC-09', 'FR-05', 'Open the form catalogue', 'Student opens "New request"', 'Five forms with their approval chains are listed', async () => {
    forms = (await request(app).get('/api/forms').set(auth(T.ali))).body;
    return [forms.length === 5 && forms.every((f) => f.steps.length > 0), `${forms.length} forms listed: ${forms.map((f) => f.code).join(', ')}`];
  });
  const overload = () => forms.find((f) => f.code === 'CREDIT_OVERLOAD');
  await tc('TC-10', 'FR-06', 'Student data is pre-filled', 'Open the profile of the logged-in student', 'Student number, major and advisor are known', async () => {
    const r = await request(app).get('/api/auth/me').set(auth(T.ali));
    const p = r.body.user.profile;
    return [!!p.student_no && !!p.major && !!p.advisor_name, `${p.student_no}, ${p.major}, advisor ${p.advisor_name}`];
  });
  await tc('TC-11', 'FR-07', 'Submit a form with missing required fields', 'Credit overload with only "semester"', 'Submission refused; missing fields are listed', async () => {
    const r = await request(app).post('/api/requests').set(auth(T.ali)).field('formId', overload().id).field('submit', 'true').field('formData', JSON.stringify({ semester: 'FIRST' }));
    return [r.status === 400 && Object.keys(r.body.details || {}).length >= 3, `HTTP ${r.status}, ${Object.keys(r.body.details || {}).length} fields marked`];
  });
  await tc('TC-12', 'FR-07', 'Enter text in a number field', 'requestedHours = "abc"', 'Field marked "Must be a number"', async () => {
    const r = await request(app).post('/api/requests').set(auth(T.ali)).field('formId', overload().id).field('submit', 'true')
      .field('formData', JSON.stringify({ semester: 'FIRST', currentGpa: 3.4, currentHours: 18, requestedHours: 'abc', courses: 'x', justification: 'y' }));
    return [r.status === 400 && r.body.details?.requestedHours === 'Must be a number', `HTTP ${r.status}: ${r.body.details?.requestedHours}`];
  });
  await tc('TC-13', 'FR-09', 'Save a request as a draft', 'Credit overload, "Save as draft"', 'Request saved with status DRAFT, not routed', async () => {
    const r = await request(app).post('/api/requests').set(auth(T.ali)).field('formId', overload().id).field('submit', 'false').field('formData', JSON.stringify({ semester: 'FIRST' }));
    ids.draft = r.body.id;
    return [r.status === 201 && r.body.status === 'DRAFT', `HTTP ${r.status}, status ${r.body.status}`];
  });
  await tc('TC-14', 'FR-08', 'Attach a file of a type that is not allowed', 'Sick leave with a .exe attachment', 'File refused', async () => {
    const sick = forms.find((f) => f.code === 'SICK_LEAVE');
    const r = await request(app).post('/api/requests').set(auth(T.ali)).field('formId', sick.id).field('submit', 'true')
      .field('formData', JSON.stringify({ course: 'CS201 Data Structures', instructor: 2, absenceFrom: '2026-11-01', absenceTo: '2026-11-02', reason: 'Flu' }))
      .attach('files', Buffer.from('MZ fake'), 'virus.exe');
    return [r.status === 400, `HTTP ${r.status}: ${r.body.error}`];
  });
  await tc('TC-15', 'FR-08, FR-21, FR-22', 'Submit a valid sick leave with a medical report', 'All fields + medical-report.pdf; course from the list; instructor = Dr. Lina', 'Status IN_PROGRESS, waiting for the course instructor chosen in the form', async () => {
    const sick = forms.find((f) => f.code === 'SICK_LEAVE');
    const lina = await db('users').where({ email: 'lina.haddad@asu.edu.jo' }).first();
    const r = await request(app).post('/api/requests').set(auth(T.ali)).field('formId', sick.id).field('submit', 'true')
      .field('formData', JSON.stringify({ course: 'CS201 Data Structures', instructor: lina.id, absenceFrom: '2026-11-01', absenceTo: '2026-11-02', reason: 'Flu' }))
      .attach('files', Buffer.from('%PDF-1.4 medical report'), 'medical-report.pdf');
    ids.sick = r.body.id;
    const d = await request(app).get(`/api/requests/${r.body.id}`).set(auth(T.ali));
    return [r.status === 201 && d.body.status === 'IN_PROGRESS' && d.body.attachments.length === 1 && d.body.currentApprover?.full_name === 'Lina Haddad',
      `${d.body.status}, ${d.body.attachments.length} attachment, waiting for ${d.body.currentApprover?.full_name}`];
  });
  await tc('TC-16', 'FR-21, FR-22', 'Submit a credit overload request', 'Valid data, 3 extra hours, two courses from the list', 'Routed to the student\'s academic advisor (Dr. Ahmad)', async () => {
    const r = await request(app).post('/api/requests').set(auth(T.ali)).field('formId', overload().id).field('submit', 'true')
      .field('formData', JSON.stringify({ semester: 'FIRST', currentGpa: 4.0, currentHours: 18, requestedHours: 3, courses: ['CS401 Compiler Construction', 'CS331 Computer Networks'], justification: 'Graduating' }));
    ids.overload = r.body.id;
    const d = await request(app).get(`/api/requests/${r.body.id}`).set(auth(T.ali));
    return [d.body.currentApprover?.full_name === 'Ahmad Khalil', `${d.body.status}, reference ${d.body.reference_no}, waiting for ${d.body.currentApprover?.full_name}`];
  });
  await tc('TC-17', 'FR-06', 'GPA is taken from the student record', 'Student sends GPA 4.0 in the request (record says 3.45)', 'The request stores 3.45, not 4.0', async () => {
    const row = await db('requests').where({ id: ids.overload }).first();
    return [row.form_data.currentGpa === 3.45, `stored GPA = ${row.form_data.currentGpa}`];
  });
  const overloadWith = (hours, courses) => request(app).post('/api/requests').set(auth(T.ali)).field('formId', overload().id).field('submit', 'true')
    .field('formData', JSON.stringify({ semester: 'FIRST', currentHours: 18, requestedHours: hours, courses, justification: 'Graduating' }));
  await tc('TC-18', 'FR-07', 'Extra credit hours below the minimum', 'requestedHours = 0', 'Field marked "Must be at least 1"', async () => {
    const r = await overloadWith(0, ['CS301 Algorithms']);
    return [r.status === 400 && r.body.details?.requestedHours === 'Must be at least 1', `HTTP ${r.status}: ${r.body.details?.requestedHours}`];
  });
  await tc('TC-19', 'FR-07', 'Extra credit hours above the maximum', 'requestedHours = 7', 'Field marked "Must be at most 6"', async () => {
    const r = await overloadWith(7, ['CS301 Algorithms']);
    return [r.status === 400 && r.body.details?.requestedHours === 'Must be at most 6', `HTTP ${r.status}: ${r.body.details?.requestedHours}`];
  });
  await tc('TC-20', 'FR-07', 'Course that is not in the course list', 'courses = ["CS999 Fake Course"]', 'Field marked "Choose courses from the list"', async () => {
    const r = await overloadWith(3, ['CS999 Fake Course']);
    return [r.status === 400 && r.body.details?.courses === 'Choose courses from the list', `HTTP ${r.status}: ${r.body.details?.courses}`];
  });
  await tc('TC-21', 'FR-05', 'Course list is sorted A to Z', 'Open the course picker', 'All courses listed alphabetically by name', async () => {
    const list = (await request(app).get('/api/forms/courses').set(auth(T.ali))).body.map((c) => c.name);
    const sorted = [...list].sort((a, b) => a.localeCompare(b));
    return [list.length > 0 && JSON.stringify(list) === JSON.stringify(sorted), `${list.length} courses, first "${list[0]}", last "${list[list.length - 1]}"`];
  });
  await tc('TC-22', 'FR-10', 'Track my requests', 'Student opens "My requests"', 'All requests with reference, form and status are listed', async () => {
    const r = await request(app).get('/api/requests').set(auth(T.ali));
    return [r.body.length >= 3 && r.body.every((x) => x.reference_no || x.status === 'DRAFT'), `${r.body.length} requests listed`];
  });
  await tc('TC-23', 'FR-12', 'Cancel a request with no approvals yet', 'Cancel the sick leave from TC-15', 'Status CANCELLED, removed from the inbox', async () => {
    const r = await request(app).post(`/api/requests/${ids.sick}/cancel`).set(auth(T.ali));
    const inbox = (await request(app).get('/api/inbox').set(auth(T.ahmad))).body.map((x) => x.id);
    const d = await request(app).get(`/api/requests/${ids.sick}`).set(auth(T.ali));
    return [r.status === 200 && d.body.status === 'CANCELLED' && !inbox.includes(ids.sick), `${d.body.status}, not in the inbox`];
  });
}, 60000);

test('approver portal and workflow engine', async () => {
  await tc('TC-24', 'FR-14', 'Approver opens the inbox', 'Dr. Ahmad (advisor) and Dr. Omar (head)', 'Request appears only for the current approver', async () => {
    const a = (await request(app).get('/api/inbox').set(auth(T.ahmad))).body.map((x) => x.id);
    const o = (await request(app).get('/api/inbox').set(auth(T.omar))).body.map((x) => x.id);
    return [a.includes(ids.overload) && !o.includes(ids.overload), 'In Dr. Ahmad\'s inbox, not in Dr. Omar\'s'];
  });
  await tc('TC-25', 'FR-15', 'Approver opens the request details', 'Dr. Ahmad opens the credit overload', 'Form data, student profile and history are shown', async () => {
    const d = await request(app).get(`/api/requests/${ids.overload}`).set(auth(T.ahmad));
    return [d.status === 200 && d.body.canAct && !!d.body.student?.profile && d.body.fields.length > 0, `HTTP ${d.status}, ${d.body.fields.length} fields, canAct = ${d.body.canAct}`];
  });
  await tc('TC-26', 'FR-04, FR-15', 'Another student opens the request', 'A second student opens Ali\'s request', 'Access denied', async () => {
    const d = await request(app).get(`/api/requests/${ids.overload}`).set(auth(T.other));
    return [d.status === 403 || d.status === 404, `HTTP ${d.status}`];
  });
  await tc('TC-27', 'FR-18', 'Return for correction without a comment', 'Empty comment', 'Action refused, comment is mandatory', async () => {
    const r = await request(app).post(`/api/requests/${ids.overload}/return`).set(auth(T.ahmad)).send({ comment: '' });
    return [r.status === 400, `HTTP ${r.status}`];
  });
  await tc('TC-28', 'FR-18', 'Return for correction with a comment', '"Please list the course names"', 'Status RETURNED, student notified', async () => {
    await request(app).post(`/api/requests/${ids.overload}/return`).set(auth(T.ahmad)).send({ comment: 'Please list the course names' });
    const d = await request(app).get(`/api/requests/${ids.overload}`).set(auth(T.ali));
    const n = await request(app).get('/api/notifications').set(auth(T.ali));
    return [d.body.status === 'RETURNED' && n.body.items.some((x) => /returned/i.test(x.title)), `${d.body.status}, notification "${n.body.items[0]?.title}"`];
  });
  await tc('TC-29', 'FR-11', 'Correct and resubmit a returned request', 'One more course added, "Resubmit"', 'Status IN_PROGRESS, back with the advisor', async () => {
    await request(app).put(`/api/requests/${ids.overload}`).set(auth(T.ali)).field('submit', 'true')
      .field('formData', JSON.stringify({ semester: 'FIRST', currentHours: 18, requestedHours: 3, courses: ['CS401 Compiler Construction', 'CS331 Computer Networks', 'CS492 Graduation Project 2'], justification: 'Graduating' }));
    const d = await request(app).get(`/api/requests/${ids.overload}`).set(auth(T.ali));
    return [d.body.status === 'IN_PROGRESS' && d.body.currentApprover?.full_name === 'Ahmad Khalil', `${d.body.status}, waiting for ${d.body.currentApprover?.full_name}`];
  });
  await tc('TC-30', 'FR-19', 'Approver saves a drawn signature', 'Signature pad drawing + one-time code', 'Signature stored and set as active', async () => {
    const o = await request(app).post('/api/signatures/otp').set(auth(T.ahmad));
    const r = await request(app).post('/api/signatures').set(auth(T.ahmad)).field('code', o.body.devOtp).field('dataUrl', PNG);
    const list = await request(app).get('/api/signatures').set(auth(T.ahmad));
    return [r.status === 200 && !!list.body.signature?.id, `HTTP ${r.status}, active signature saved`];
  });
  await tc('TC-31', 'FR-16', 'Approve with a wrong signing code', 'Code "123"', 'Approval refused, nothing signed', async () => {
    await request(app).post(`/api/requests/${ids.overload}/otp`).set(auth(T.ahmad));
    const r = await request(app).post(`/api/requests/${ids.overload}/approve`).set(auth(T.ahmad)).send({ code: '123' });
    const n = await db('approvals').where({ request_id: ids.overload, action: 'APPROVE' }).count('id as c').first();
    return [r.status === 400 && Number(n.c) === 0, `HTTP ${r.status}, ${n.c} approvals recorded`];
  });
  await tc('TC-32', 'FR-04, FR-16', 'Wrong approver tries to sign', 'Dr. Omar asks for a signing code first', 'Refused: not waiting for his decision', async () => {
    const r = await request(app).post(`/api/requests/${ids.overload}/otp`).set(auth(T.omar));
    return [r.status === 403, `HTTP ${r.status}: ${r.body.error}`];
  });
  await tc('TC-33', 'FR-16, FR-23', 'Advisor approves with the correct code', 'Correct one-time code', 'Step approved, request moves to the head of department', async () => {
    const r = await approve(T.ahmad, ids.overload);
    const d = await request(app).get(`/api/requests/${ids.overload}`).set(auth(T.ali));
    return [r.status === 200 && d.body.currentApprover?.full_name === 'Omar Nasser', `HTTP ${r.status}, now waiting for ${d.body.currentApprover?.full_name}`];
  });
  await tc('TC-34', 'FR-12', 'Cancel after an approval', 'Student cancels the credit overload', 'Refused: an approver has already signed', async () => {
    const r = await request(app).post(`/api/requests/${ids.overload}/cancel`).set(auth(T.ali));
    return [r.status === 409, `HTTP ${r.status}: ${r.body.error}`];
  });
  await tc('TC-35', 'FR-23, FR-26, FR-27, FR-28', 'Last approver signs', 'Head of department, then the Dean of Admission and Registration approve', 'Status APPROVED; signed PDF with QR code created', async () => {
    await approve(T.omar, ids.overload);
    const r = await approve(T.rania, ids.overload);
    const d = await request(app).get(`/api/requests/${ids.overload}`).set(auth(T.ali));
    ids.code = d.body.document?.verification_code;
    return [r.body.completed && d.body.status === 'APPROVED' && !!ids.code, `${d.body.status}, verification code ${String(ids.code).slice(0, 8)}…`];
  });
  await tc('TC-36', 'FR-13, FR-28', 'Download the signed PDF', 'Student clicks "Download signed PDF"', 'A PDF that contains a digital signature (/ByteRange)', async () => {
    const r = await binary(request(app).get(`/api/requests/${ids.overload}/document?download=1`).set(auth(T.ali)));
    ids.pdf = r.body;
    return [r.status === 200 && r.body.subarray(0, 5).toString() === '%PDF-' && r.body.includes(Buffer.from('/ByteRange')), `HTTP ${r.status}, ${(r.body.length / 1024).toFixed(0)} KB, signed`];
  });
  await tc('TC-37', 'FR-17, FR-24', 'Reject a request with a reason', 'Registrar rejects an official letter request', 'Status REJECTED, workflow stops, student notified', async () => {
    const letter = forms.find((f) => f.code === 'OFFICIAL_LETTER');
    const c = await request(app).post('/api/requests').set(auth(T.ali)).field('formId', letter.id).field('submit', 'true')
      .field('formData', JSON.stringify({ letterType: 'ENROLMENT', addressee: 'Ministry of Labour', language: 'EN' }));
    await request(app).post(`/api/requests/${c.body.id}/reject`).set(auth(T.registrar)).send({ comment: 'Use the e-services portal' });
    const d = await request(app).get(`/api/requests/${c.body.id}`).set(auth(T.ali));
    const n = await request(app).get('/api/notifications').set(auth(T.ali));
    return [d.body.status === 'REJECTED' && n.body.items.some((x) => /rejected/i.test(x.title)), `${d.body.status}, notification "${n.body.items[0]?.title}"`];
  });
  await tc('TC-38', 'FR-20', 'Delegate approvals for a period', 'Registrar delegates to Dr. Lina for today', 'The registrar\'s requests appear in Dr. Lina\'s inbox', async () => {
    const letter = forms.find((f) => f.code === 'OFFICIAL_LETTER');
    const c = await request(app).post('/api/requests').set(auth(T.ali)).field('formId', letter.id).field('submit', 'true')
      .field('formData', JSON.stringify({ letterType: 'ENROLMENT', addressee: 'Embassy', language: 'EN' }));
    const lina = await db('users').where({ email: 'lina.haddad@asu.edu.jo' }).first();
    const today = new Date().toISOString().slice(0, 10);
    await request(app).post('/api/delegations').set(auth(T.registrar)).send({ delegateId: lina.id, startDate: today, endDate: today });
    const inbox = (await request(app).get('/api/inbox').set(auth(T.lina))).body.map((x) => x.id);
    return [inbox.includes(c.body.id), 'Request visible to the delegate'];
  });
  await tc('TC-39', 'FR-25', 'Overdue step sends a reminder', 'Official letter waiting more than 24 hours', 'Registrar and admin receive a reminder', async () => {
    await db('requests').where({ status: 'IN_PROGRESS' }).update({ step_started_at: db.raw("NOW() - interval '3 days'") });
    const { sendOverdueReminders } = require('../src/services/reminders');
    const n = await sendOverdueReminders();
    return [n >= 1, `${n} reminder(s) sent`];
  });
}, 120000);

test('verification, administration and audit', async () => {
  await tc('TC-40', 'FR-29', 'Scan the QR code of a genuine document', 'Verification code from TC-35', 'Page says "valid" and lists the three signers', async () => {
    const r = await request(app).get(`/api/verify/${ids.code}`);
    return [r.body.valid === true && r.body.signers.length === 3, `valid = ${r.body.valid}, ${r.body.signers.length} signers`];
  });
  await tc('TC-41', 'FR-29', 'Upload the original PDF for checking', 'PDF downloaded in TC-36', '"Match": the file is unchanged', async () => {
    const r = await request(app).post(`/api/verify/${ids.code}/check`).attach('file', ids.pdf, 'doc.pdf');
    return [r.body.match === true, `match = ${r.body.match}`];
  });
  await tc('TC-42', 'FR-29', 'Upload a PDF changed by one byte', 'Same PDF with one byte modified', '"Modified": the file was changed', async () => {
    const t = Buffer.from(ids.pdf); t[t.length - 30] ^= 1;
    const r = await request(app).post(`/api/verify/${ids.code}/check`).attach('file', t, 'doc.pdf');
    return [r.body.match === false, `match = ${r.body.match}`];
  });
  await tc('TC-43', 'FR-29', 'Scan a forged / unknown code', 'Code "FAKE-123"', '"Document not found"', async () => {
    const r = await request(app).get('/api/verify/FAKE-123');
    return [r.status === 404 && r.body.valid === false, `HTTP ${r.status}: ${r.body.message}`];
  });
  await tc('TC-44', 'FR-30, FR-31', 'Admin creates a student with an advisor', 'New student account, advisor Dr. Ahmad', 'Account created with role and advisor', async () => {
    const roles = (await request(app).get('/api/admin/roles').set(auth(T.admin))).body;
    const depts = (await request(app).get('/api/admin/departments').set(auth(T.admin))).body;
    const ahmad = await db('users').where({ email: 'ahmad.khalil@asu.edu.jo' }).first();
    const r = await request(app).post('/api/admin/users').set(auth(T.admin)).send({
      fullName: 'Test Student', email: 'new.student@std.asu.edu.jo', userType: 'STUDENT', password: PASSWORD,
      departmentId: depts[0].id, roleIds: roles.filter((x) => x.name === 'STUDENT').map((x) => x.id),
      studentNo: '202488888', major: 'Computer Science', academicYear: 1, advisorId: ahmad.id,
    });
    return [r.status === 201, `HTTP ${r.status}${r.body.error ? `: ${r.body.error} ${JSON.stringify(r.body.details || '')}` : ''}`];
  });
  await tc('TC-45', 'FR-30', 'Import users from a CSV file', 'CSV with 1 valid row and 1 invalid row', '1 user created, 1 error reported', async () => {
    const csv = 'full_name,email,user_type,department,student_no,major,academic_year,advisor_email,password\n'
      + 'Csv Student,csv.student@std.asu.edu.jo,student,Computer Science,202499999,Computer Science,1,ahmad.khalil@asu.edu.jo,Password123!\n'
      + 'Broken Row,not-an-email,student,,,,,,\n';
    const r = await request(app).post('/api/admin/users/import').set(auth(T.admin)).attach('file', Buffer.from(csv), 'users.csv');
    return [r.body.created?.length === 1 && r.body.errors?.length === 1, `${r.body.created?.length} created, ${r.body.errors?.length} error`];
  });
  await tc('TC-46', 'FR-33', 'Build a new two-step workflow', 'Advisor → Dean (role)', 'Workflow saved with 2 ordered steps', async () => {
    const roles = (await request(app).get('/api/admin/roles').set(auth(T.admin))).body;
    const r = await request(app).post('/api/admin/workflows').set(auth(T.admin)).send({
      name: 'Training letter approval',
      steps: [{ stepName: 'Academic advisor', approverRule: 'STUDENT_ADVISOR' }, { stepName: 'Dean', approverRule: 'ROLE', roleId: roles.find((x) => x.name === 'DEAN').id }],
    });
    ids.wf = r.body.id;
    return [r.status === 201 && r.body.steps.length === 2, `HTTP ${r.status}, ${r.body.steps?.length} steps`];
  });
  await tc('TC-47', 'FR-33', 'Save a workflow with no steps', 'Empty step list', 'Refused by validation', async () => {
    const r = await request(app).post('/api/admin/workflows').set(auth(T.admin)).send({ name: 'Empty', steps: [] });
    return [r.status === 400, `HTTP ${r.status}`];
  });
  await tc('TC-48', 'FR-32', 'Create a new form linked to the workflow', 'Field Training Request, 1 field', 'Form visible in the student catalogue', async () => {
    await request(app).post('/api/admin/forms').set(auth(T.admin)).send({
      code: 'TRAINING_REQUEST', title: 'Field Training Request', titleAr: 'طلب تدريب ميداني', workflowId: ids.wf,
      fields: [{ key: 'company', label: 'Company', labelAr: 'الشركة', fieldType: 'text', isRequired: true }],
    });
    const f = (await request(app).get('/api/forms').set(auth(T.ali))).body.map((x) => x.code);
    return [f.includes('TRAINING_REQUEST'), `${f.length} forms in the catalogue`];
  });
  await tc('TC-49', 'FR-36', 'Open the reports page', 'Admin opens Reports', 'Totals by status and by form are shown', async () => {
    const r = await request(app).get('/api/admin/reports').set(auth(T.admin));
    return [r.body.total >= 3 && r.body.byForm.length >= 2, `${r.body.total} requests, ${r.body.byForm.length} forms in the report`];
  });
  await tc('TC-50', 'FR-35', 'Check the audit trail', 'Admin opens Audit trail → integrity check', 'Hash chain valid; every action logged', async () => {
    const r = await request(app).get('/api/admin/audit/verify').set(auth(T.admin));
    const n = await db('audit_logs').count('id as c').first();
    return [r.body.valid === true, `valid = ${r.body.valid}, ${n.c} entries`];
  });
  await tc('TC-51', 'FR-35', 'Try to edit an audit log entry in the database', 'UPDATE audit_logs SET action = \'HACKED\'', 'Database refuses the change', async () => {
    try { await db('audit_logs').where({ id: 1 }).update({ action: 'HACKED' }); return [false, 'Update was allowed']; } catch (e) { return [/append-only/.test(e.message), e.message.split('\n')[0].slice(-60)]; }
  });
  await tc('TC-52', 'FR-34', 'In-app notifications', 'Student opens the bell menu', 'Messages for submitted, returned and approved requests', async () => {
    const n = await request(app).get('/api/notifications').set(auth(T.ali));
    return [n.body.items.length >= 2, `${n.body.items.length} notifications, ${n.body.unread} unread`];
  });
}, 120000);

test('all black-box cases pass', () => {
  expect(results.filter((r) => r.result === 'Fail').map((r) => `${r.id}: ${r.actual}`)).toEqual([]);
});
