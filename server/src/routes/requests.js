const express = require('express');
const path = require('path');
const db = require('../db');
const workflow = require('../services/workflow');
const audit = require('../services/audit');
const storage = require('../services/storage');
const { generateFinalDocument } = require('../services/pdf');
const { issueOtp, verifyOtp } = require('../services/otp');
const { requireAuth, isAdmin } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { asyncHandler, HttpError } = require('../utils/errors');
const { clientIp, nextReferenceNo } = require('../utils/helpers');

// The address the user opened SignFlow with (used for the QR code link).
const baseUrlOf = (req) => (/^https?:\/\/[\w.:-]+$/.test(req.headers.origin || '') ? req.headers.origin : null);

const router = express.Router();
router.use(requireAuth);

// ---------- helpers ----------
const courseLabel = (c) => `${c.code} ${c.name}`;

/**
 * Checks the submitted values against the form's fields.
 * - "gpa" fields are never typed by the student: the GPA comes from the student's record.
 * - "course" / "courses" must be courses from the course list.
 * - "number" fields can have a minimum and maximum (options.min / options.max).
 */
async function validateFormData(formId, raw, studentId) {
  const fields = await db('form_fields').where({ form_id: formId }).orderBy('display_order');
  const data = {};
  const errors = {};
  let courses = null;
  const courseSet = async () => {
    if (!courses) courses = new Set((await db('courses').where({ is_active: true })).map(courseLabel));
    return courses;
  };
  for (const f of fields) {
    if (f.field_type === 'gpa') {
      const profile = await db('student_profiles').where({ user_id: studentId }).first();
      if (profile?.gpa == null) errors[f.key] = 'No GPA in your record. Please contact the registrar.';
      else data[f.key] = Number(profile.gpa);
      continue;
    }
    let v = raw[f.key];
    if (typeof v === 'string') v = v.trim();
    if (f.field_type === 'courses') v = (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean);
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) {
      if (f.is_required) errors[f.key] = 'This field is required';
      continue;
    }
    const opt = f.options && !Array.isArray(f.options) ? f.options : {};
    if (f.field_type === 'number') {
      if (Number.isNaN(Number(v))) errors[f.key] = 'Must be a number';
      else if (opt.min != null && Number(v) < opt.min) errors[f.key] = `Must be at least ${opt.min}`;
      else if (opt.max != null && Number(v) > opt.max) errors[f.key] = `Must be at most ${opt.max}`;
    }
    if (f.field_type === 'date' && Number.isNaN(Date.parse(v))) errors[f.key] = 'Must be a valid date';
    if (f.field_type === 'select' && !(f.options || []).some?.((o) => String(o.value) === String(v))) errors[f.key] = 'Choose one of the options';
    if (f.field_type === 'faculty' && !(await db('users').where({ id: Number(v) || 0, user_type: 'FACULTY' }).first())) errors[f.key] = 'Choose a faculty member';
    if (f.field_type === 'course' && !(await courseSet()).has(String(v))) errors[f.key] = 'Choose a course from the list';
    if (f.field_type === 'courses') {
      const set = await courseSet();
      if (v.some((c) => !set.has(c))) errors[f.key] = 'Choose courses from the list';
      v = [...new Set(v)];
    }
    if (String(v).length > 2000) errors[f.key] = 'Too long';
    data[f.key] = f.field_type === 'number' ? Number(v) : v;
  }
  return { data, errors, fields };
}

function parseFormData(body) {
  if (!body.formData) return {};
  if (typeof body.formData === 'object') return body.formData;
  try {
    return JSON.parse(body.formData);
  } catch {
    throw new HttpError(400, 'Invalid form data');
  }
}

async function saveAttachments(requestId, files = []) {
  for (const file of files) {
    const ext = path.extname(file.originalname).toLowerCase() || (file.mimetype === 'application/pdf' ? '.pdf' : '.png');
    const filePath = storage.save('attachments', file.buffer, ext);
    await db('attachments').insert({ request_id: requestId, file_name: file.originalname.slice(0, 200), file_path: filePath, mime_type: file.mimetype, size: file.size });
  }
}

/** Who may view a request: its student, admins, anyone who acted on it, or the current approver. */
async function canView(user, request) {
  if (request.student_id === user.id || isAdmin(user)) return true;
  const acted = await db('approvals').where({ request_id: request.id }).where((q) => q.where('approver_id', user.id).orWhere('on_behalf_of_id', user.id)).first();
  if (acted) return true;
  return (await workflow.permission(user, request)).allowed;
}

async function loadRequest(id, user) {
  const request = await db('requests').where({ id: Number(id) || 0 }).first();
  if (!request) throw new HttpError(404, 'Request not found');
  if (!(await canView(user, request))) throw new HttpError(403, 'You cannot view this request');
  return request;
}

const listColumns = [
  'requests.id', 'requests.reference_no', 'requests.status', 'requests.created_at', 'requests.submitted_at', 'requests.completed_at',
  'requests.updated_at', 'requests.step_started_at', 'f.title as form_title', 'f.title_ar as form_title_ar', 's.step_name as current_step',
];

// ---------- student: list and create ----------
router.get('/', asyncHandler(async (req, res) => {
  const rows = await db('requests')
    .join('form_templates as f', 'f.id', 'requests.form_id')
    .leftJoin('workflow_steps as s', 's.id', 'requests.current_step_id')
    .where('requests.student_id', req.user.id)
    .orderBy('requests.created_at', 'desc')
    .select(listColumns);
  res.json(rows);
}));

router.post('/', upload.attachments.array('files', 5), asyncHandler(async (req, res) => {
  if (req.user.user_type !== 'STUDENT') throw new HttpError(403, 'Only students can submit requests');
  const formId = Number(req.body.formId);
  const form = await db('form_templates').where({ id: formId, is_active: true }).first();
  if (!form) throw new HttpError(404, 'Form not found');
  const submit = String(req.body.submit) === 'true';
  const { data, errors } = await validateFormData(formId, parseFormData(req.body), req.user.id);
  if (submit && Object.keys(errors).length) throw new HttpError(400, 'Please correct the highlighted fields', errors);
  if (submit && form.needs_attachment && !(req.files || []).length) throw new HttpError(400, 'Please attach the supporting document', { files: 'Required' });

  const [created] = await db('requests').insert({
    reference_no: await nextReferenceNo(db),
    student_id: req.user.id,
    form_id: formId,
    form_data: JSON.stringify(data),
    status: 'DRAFT',
  }).returning('*');
  await saveAttachments(created.id, req.files);
  await audit.record({ userId: req.user.id, requestId: created.id, action: 'REQUEST_CREATED', details: { form: form.code }, ip: clientIp(req) });
  if (submit) await workflow.start(created.id, req.user.id, clientIp(req));
  res.status(201).json(await db('requests').where({ id: created.id }).first());
}));

// ---------- details ----------
router.get('/:id', asyncHandler(async (req, res) => {
  const r = await loadRequest(req.params.id, req.user);
  const form = await db('form_templates').where({ id: r.form_id }).first();
  const fields = await db('form_fields').where({ form_id: form.id }).orderBy('display_order');
  const steps = form.workflow_id ? await db('workflow_steps').where({ workflow_id: form.workflow_id }).orderBy('step_order') : [];
  const approvals = await db('approvals as a')
    .join('users as u', 'u.id', 'a.approver_id')
    .join('workflow_steps as s', 's.id', 'a.step_id')
    .leftJoin('users as ob', 'ob.id', 'a.on_behalf_of_id')
    .where('a.request_id', r.id)
    .orderBy('a.acted_at')
    .select('a.id', 'a.action', 'a.comment', 'a.acted_at', 's.step_name', 's.step_order', 'u.full_name as approver_name', 'u.title as approver_title', 'ob.full_name as on_behalf_name');
  const attachments = await db('attachments').where({ request_id: r.id }).select('id', 'file_name', 'mime_type', 'size', 'created_at');
  const student = await db('users').where({ id: r.student_id }).first('id', 'full_name', 'email', 'department_id');
  const profile = await db('student_profiles').where({ user_id: r.student_id }).first();
  const document = await db('signed_documents').where({ request_id: r.id }).first('verification_code', 'sha256_hash', 'generated_at');
  const perm = await workflow.permission(req.user, r);
  let currentApprover = null;
  if (r.assignee_id) currentApprover = await db('users').where({ id: r.assignee_id }).first('full_name', 'title');
  const facultyNames = {};
  for (const f of fields.filter((x) => x.field_type === 'faculty')) {
    const id = Number((r.form_data || {})[f.key]);
    if (id) facultyNames[id] = (await db('users').where({ id }).first('full_name', 'title')) || null;
  }
  res.json({
    ...r, form, fields, steps, approvals, attachments, student: { ...student, profile }, document, facultyNames,
    currentApprover, canAct: perm.allowed, actingOnBehalfOf: perm.onBehalfOfId || null,
    isOwner: r.student_id === req.user.id,
  });
}));

// ---------- student: edit draft / returned, cancel ----------
router.put('/:id', upload.attachments.array('files', 5), asyncHandler(async (req, res) => {
  const r = await db('requests').where({ id: Number(req.params.id) || 0, student_id: req.user.id }).first();
  if (!r) throw new HttpError(404, 'Request not found');
  if (!['DRAFT', 'RETURNED'].includes(r.status)) throw new HttpError(409, 'Only drafts and returned requests can be edited');
  const form = await db('form_templates').where({ id: r.form_id }).first();
  const submit = String(req.body.submit) === 'true';
  const { data, errors } = await validateFormData(r.form_id, parseFormData(req.body), req.user.id);
  if (submit && Object.keys(errors).length) throw new HttpError(400, 'Please correct the highlighted fields', errors);

  const removeIds = String(req.body.removeAttachments || '').split(',').map(Number).filter(Boolean);
  if (removeIds.length) await db('attachments').where({ request_id: r.id }).whereIn('id', removeIds).del();
  await saveAttachments(r.id, req.files);
  if (submit && form.needs_attachment && !(await db('attachments').where({ request_id: r.id }).first())) {
    throw new HttpError(400, 'Please attach the supporting document', { files: 'Required' });
  }
  await db('requests').where({ id: r.id }).update({ form_data: JSON.stringify(data), updated_at: db.fn.now() });
  await audit.record({ userId: req.user.id, requestId: r.id, action: 'REQUEST_EDITED', ip: clientIp(req) });
  if (submit) {
    if (r.status === 'DRAFT') await workflow.start(r.id, req.user.id, clientIp(req));
    else await workflow.resubmit(r.id, req.user.id, clientIp(req));
  }
  res.json(await db('requests').where({ id: r.id }).first());
}));

router.post('/:id/cancel', asyncHandler(async (req, res) => {
  const r = await db('requests').where({ id: Number(req.params.id) || 0, student_id: req.user.id }).first();
  if (!r) throw new HttpError(404, 'Request not found');
  const approved = await db('approvals').where({ request_id: r.id, action: 'APPROVE' }).first();
  if (!['DRAFT', 'RETURNED', 'IN_PROGRESS'].includes(r.status) || (r.status === 'IN_PROGRESS' && approved)) {
    throw new HttpError(409, 'This request can no longer be cancelled because an approver has already approved it.');
  }
  await db('requests').where({ id: r.id }).update({ status: 'CANCELLED', current_step_id: null, assignee_id: null, completed_at: db.fn.now(), updated_at: db.fn.now() });
  await audit.record({ userId: req.user.id, requestId: r.id, action: 'REQUEST_CANCELLED', ip: clientIp(req) });
  res.json({ ok: true });
}));

// ---------- files ----------
router.get('/:id/attachments/:attId', asyncHandler(async (req, res) => {
  const r = await loadRequest(req.params.id, req.user);
  const a = await db('attachments').where({ id: Number(req.params.attId) || 0, request_id: r.id }).first();
  if (!a) throw new HttpError(404, 'File not found');
  res.setHeader('Content-Type', a.mime_type);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(a.file_name)}"`);
  res.send(storage.read(a.file_path));
}));

router.get('/:id/document', asyncHandler(async (req, res) => {
  const r = await loadRequest(req.params.id, req.user);
  if (r.status !== 'APPROVED') throw new HttpError(409, 'The document is available once the request is fully approved');
  let doc = await db('signed_documents').where({ request_id: r.id }).first();
  if (!doc || !storage.exists(doc.file_path)) {
    await generateFinalDocument(r.id, { userId: req.user.id, ip: clientIp(req), baseUrl: baseUrlOf(req) });
    doc = await db('signed_documents').where({ request_id: r.id }).first();
  }
  await audit.record({ userId: req.user.id, requestId: r.id, action: 'DOCUMENT_DOWNLOADED', ip: clientIp(req) });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${r.reference_no}.pdf"`);
  res.send(storage.read(doc.file_path));
}));

// ---------- approver actions ----------
router.post('/:id/otp', asyncHandler(async (req, res) => {
  const r = await loadRequest(req.params.id, req.user);
  if (!(await workflow.permission(req.user, r)).allowed) throw new HttpError(403, 'This request is not waiting for your decision');
  res.json(await issueOtp(req.user, 'SIGN'));
}));

router.post('/:id/approve', asyncHandler(async (req, res) => {
  const id = Number(req.params.id) || 0;
  await loadRequest(id, req.user);
  await verifyOtp(req.user.id, 'SIGN', req.body.code);
  const { completed } = await workflow.approve(id, req.user, req.body.comment, clientIp(req));
  if (completed) await generateFinalDocument(id, { userId: req.user.id, ip: clientIp(req), baseUrl: baseUrlOf(req) });
  res.json({ ok: true, completed });
}));

router.post('/:id/reject', asyncHandler(async (req, res) => {
  await loadRequest(req.params.id, req.user);
  await workflow.decline(Number(req.params.id), req.user, 'REJECT', req.body.comment, clientIp(req));
  res.json({ ok: true });
}));

router.post('/:id/return', asyncHandler(async (req, res) => {
  await loadRequest(req.params.id, req.user);
  await workflow.decline(Number(req.params.id), req.user, 'RETURN', req.body.comment, clientIp(req));
  res.json({ ok: true });
}));

module.exports = router;
module.exports.listColumns = listColumns;
