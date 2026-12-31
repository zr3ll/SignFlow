/**
 * End-to-end API test of the main scenario from the report:
 * a student submits a credit overload request, it is returned, corrected,
 * approved by three approvers, and the signed PDF is verified by its QR code.
 */
require('./setup');
const request = require('supertest');
const fs = require('fs');
const path = require('path');
const db = require('../src/db');
const app = require('../src/app');
const { closeBrowser } = require('../src/services/pdf');
const { verifyChain } = require('../src/services/audit');

const PASSWORD = 'Password123!';

async function login(email) {
  const step1 = await request(app).post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  expect(step1.body.devOtp).toMatch(/^\d{6}$/);
  const step2 = await request(app).post('/api/auth/verify-otp').send({ challenge: step1.body.challenge, code: step1.body.devOtp }).expect(200);
  return step2.body.token;
}
const auth = (t) => ({ Authorization: `Bearer ${t}` });

async function approve(token, id, comment = 'Approved') {
  const otp = await request(app).post(`/api/requests/${id}/otp`).set(auth(token)).expect(200);
  return request(app).post(`/api/requests/${id}/approve`).set(auth(token)).send({ code: otp.body.devOtp, comment });
}

beforeAll(async () => {
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
  await db.seed.run();
}, 120000);

afterAll(async () => {
  await closeBrowser();
  await db.destroy();
  fs.rmSync(process.env.STORAGE_DIR, { recursive: true, force: true });
});

test('rejects a wrong password and a wrong one-time code', async () => {
  await request(app).post('/api/auth/login').send({ email: 'ali.hassan@std.asu.edu.jo', password: 'nope' }).expect(401);
  const s1 = await request(app).post('/api/auth/login').send({ email: 'ali.hassan@std.asu.edu.jo', password: PASSWORD }).expect(200);
  await request(app).post('/api/auth/verify-otp').send({ challenge: s1.body.challenge, code: '000000' === s1.body.devOtp ? '111111' : '000000' }).expect(400);
});

test('full credit overload workflow with return, approvals, PDF and QR verification', async () => {
  const student = await login('ali.hassan@std.asu.edu.jo');
  const forms = await request(app).get('/api/forms').set(auth(student)).expect(200);
  const overload = forms.body.find((f) => f.code === 'CREDIT_OVERLOAD');
  expect(overload.steps).toEqual(['Academic advisor', 'Head of department', 'Dean of Admission and Registration']);

  // Missing fields are rejected
  const bad = await request(app).post('/api/requests').set(auth(student)).field('formId', overload.id).field('submit', 'true').field('formData', JSON.stringify({ semester: 'FIRST' }));
  expect(bad.status).toBe(400);
  expect(Object.keys(bad.body.details)).toContain('requestedHours');

  // currentGpa is ignored: the server takes the GPA from the student's record (3.45)
  const formData = { semester: 'FIRST', currentGpa: 4.0, currentHours: 18, requestedHours: 3, courses: ['CS401 Compiler Construction', 'CS331 Computer Networks'], justification: 'Expected graduation this semester' };
  const created = await request(app).post('/api/requests').set(auth(student)).field('formId', overload.id).field('submit', 'true').field('formData', JSON.stringify(formData)).expect(201);
  const id = created.body.id;
  expect(created.body.status).toBe('IN_PROGRESS');
  expect((await db('requests').where({ id }).first()).form_data.currentGpa).toBe(3.45);

  // Advisor sees it, the department head does not yet
  const advisor = await login('ahmad.khalil@asu.edu.jo');
  const head = await login('omar.nasser@asu.edu.jo');
  expect((await request(app).get('/api/inbox').set(auth(advisor))).body.map((r) => r.id)).toContain(id);
  expect((await request(app).get('/api/inbox').set(auth(head))).body.map((r) => r.id)).not.toContain(id);
  await request(app).post(`/api/requests/${id}/otp`).set(auth(head)).expect(403);

  // Advisor returns it for correction; comment is mandatory
  await request(app).post(`/api/requests/${id}/return`).set(auth(advisor)).send({ comment: '' }).expect(400);
  await request(app).post(`/api/requests/${id}/return`).set(auth(advisor)).send({ comment: 'Please list the course names' }).expect(200);
  let detail = await request(app).get(`/api/requests/${id}`).set(auth(student)).expect(200);
  expect(detail.body.status).toBe('RETURNED');

  // Student corrects and resubmits -> back to the advisor
  await request(app).put(`/api/requests/${id}`).set(auth(student)).field('submit', 'true')
    .field('formData', JSON.stringify({ ...formData, courses: ['CS401 Compiler Construction', 'CS331 Computer Networks', 'CS492 Graduation Project 2'] })).expect(200);
  detail = await request(app).get(`/api/requests/${id}`).set(auth(student));
  expect(detail.body.status).toBe('IN_PROGRESS');
  expect(detail.body.currentApprover.full_name).toBe('Ahmad Khalil');

  // Wrong signing code is refused
  await request(app).post(`/api/requests/${id}/otp`).set(auth(advisor)).expect(200);
  await request(app).post(`/api/requests/${id}/approve`).set(auth(advisor)).send({ code: 'x' }).expect(400);

  expect((await approve(advisor, id)).status).toBe(200);
  expect((await approve(head, id)).status).toBe(200);
  // Student cannot cancel after an approval
  await request(app).post(`/api/requests/${id}/cancel`).set(auth(student)).expect(409);

  const dean = await login('rania.odeh@asu.edu.jo');
  const last = await approve(dean, id, 'Approved for this semester');
  expect(last.status).toBe(200);
  expect(last.body.completed).toBe(true);

  detail = await request(app).get(`/api/requests/${id}`).set(auth(student)).expect(200);
  expect(detail.body.status).toBe('APPROVED');
  expect(detail.body.document.verification_code).toBeTruthy();

  const pdf = await request(app).get(`/api/requests/${id}/document`).set(auth(student)).buffer(true).parse((res, cb) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  }).expect(200);
  expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.body.includes(Buffer.from('/ByteRange'))).toBe(true); // digitally signed
  fs.writeFileSync(path.join(__dirname, '..', '..', 'docs', 'sample-signed-document.pdf'), pdf.body);

  const code = detail.body.document.verification_code;
  const v = await request(app).get(`/api/verify/${code}`).expect(200);
  expect(v.body.valid).toBe(true);
  expect(v.body.signers.map((s) => s.step)).toEqual(['Academic advisor', 'Head of department', 'Dean of Admission and Registration']);

  const match = await request(app).post(`/api/verify/${code}/check`).attach('file', pdf.body, 'doc.pdf').expect(200);
  expect(match.body.match).toBe(true);
  const tampered = Buffer.from(pdf.body); tampered[tampered.length - 20] ^= 1;
  const nomatch = await request(app).post(`/api/verify/${code}/check`).attach('file', tampered, 'doc.pdf').expect(200);
  expect(nomatch.body.match).toBe(false);
  await request(app).get('/api/verify/does-not-exist').expect(404);

  expect((await verifyChain()).valid).toBe(true);
}, 120000);

test('role steps, delegation and rejection', async () => {
  const student = await login('ali.hassan@std.asu.edu.jo');
  const forms = (await request(app).get('/api/forms').set(auth(student))).body;
  const letter = forms.find((f) => f.code === 'OFFICIAL_LETTER');
  const r = await request(app).post('/api/requests').set(auth(student)).field('formId', letter.id).field('submit', 'true')
    .field('formData', JSON.stringify({ letterType: 'ENROLMENT', addressee: 'Ministry of Labour', language: 'EN' })).expect(201);

  // Registrar delegates to Dr. Lina (instructor), who can then act on the registrar's role step
  const registrar = await login('registrar@asu.edu.jo');
  const lina = await login('lina.haddad@asu.edu.jo');
  expect((await request(app).get('/api/inbox').set(auth(lina))).body.map((x) => x.id)).not.toContain(r.body.id);
  const today = new Date().toISOString().slice(0, 10);
  const linaId = (await db('users').where({ email: 'lina.haddad@asu.edu.jo' }).first()).id;
  await request(app).post('/api/delegations').set(auth(registrar)).send({ delegateId: linaId, startDate: today, endDate: today }).expect(201);
  expect((await request(app).get('/api/inbox').set(auth(lina))).body.map((x) => x.id)).toContain(r.body.id);

  await request(app).post(`/api/requests/${r.body.id}/reject`).set(auth(lina)).send({ comment: 'Please use the e-services portal' }).expect(200);
  const d = await request(app).get(`/api/requests/${r.body.id}`).set(auth(student));
  expect(d.body.status).toBe('REJECTED');
  const approval = await db('approvals').where({ request_id: r.body.id }).first();
  expect(approval.on_behalf_of_id).toBeTruthy();
  const notes = await request(app).get('/api/notifications').set(auth(student));
  expect(notes.body.items.some((n) => n.title === 'Request rejected')).toBe(true);
});

test('students cannot reach admin pages, admin can view reports and audit chain', async () => {
  const student = await login('ali.hassan@std.asu.edu.jo');
  await request(app).get('/api/admin/users').set(auth(student)).expect(403);
  const admin = await login('admin@asu.edu.jo');
  const rep = await request(app).get('/api/admin/reports').set(auth(admin)).expect(200);
  expect(rep.body.total).toBeGreaterThanOrEqual(2);
  const chain = await request(app).get('/api/admin/audit/verify').set(auth(admin)).expect(200);
  expect(chain.body.valid).toBe(true);
  await expect(db('audit_logs').where({ id: 1 }).update({ action: 'HACKED' })).rejects.toThrow(/append-only/);
});

test('admin builds a new workflow and form; CSV import', async () => {
  const admin = await login('admin@asu.edu.jo');
  const roles = (await request(app).get('/api/admin/roles').set(auth(admin))).body;
  const wf = await request(app).post('/api/admin/workflows').set(auth(admin)).send({
    name: 'Training letter approval',
    steps: [{ stepName: 'Academic advisor', approverRule: 'STUDENT_ADVISOR' }, { stepName: 'Dean', approverRule: 'ROLE', roleId: roles.find((x) => x.name === 'DEAN').id }],
  }).expect(201);
  expect(wf.body.steps).toHaveLength(2);
  const form = await request(app).post('/api/admin/forms').set(auth(admin)).send({
    code: 'TRAINING_REQUEST', title: 'Field Training Request', titleAr: 'طلب تدريب ميداني', workflowId: wf.body.id,
    fields: [{ key: 'company', label: 'Company', labelAr: 'الشركة', fieldType: 'text', isRequired: true }],
  }).expect(201);
  expect(form.body.is_active).toBe(true);
  const student = await login('ali.hassan@std.asu.edu.jo');
  expect((await request(app).get('/api/forms').set(auth(student))).body.map((f) => f.code)).toContain('TRAINING_REQUEST');

  const csv = 'full_name,email,user_type,department,student_no,major,academic_year,advisor_email,password\n'
    + 'Test Student,test.student@std.asu.edu.jo,student,Computer Science,202499999,Computer Science,1,ahmad.khalil@asu.edu.jo,Password123!\n'
    + 'Broken Row,not-an-email,student,,,,,,\n';
  const imp = await request(app).post('/api/admin/users/import').set(auth(admin)).attach('file', Buffer.from(csv), 'users.csv').expect(200);
  expect(imp.body.created).toHaveLength(1);
  expect(imp.body.errors).toHaveLength(1);
});
