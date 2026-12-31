const express = require('express');
const { z } = require('zod');
const db = require('../../db');
const audit = require('../../services/audit');
const { buildHtml } = require('../../services/pdf');
const { asyncHandler, HttpError } = require('../../utils/errors');
const { clientIp } = require('../../utils/helpers');

const router = express.Router();

const fieldSchema = z.object({
  key: z.string().min(1).regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'Keys use letters, numbers and _ only'),
  label: z.string().min(1),
  labelAr: z.string().min(1),
  fieldType: z.enum(['text', 'textarea', 'number', 'date', 'select', 'faculty', 'course', 'courses', 'gpa']),
  // select: a list of options; number: an optional { min, max } range.
  options: z.union([
    z.array(z.object({ value: z.string(), label: z.string(), labelAr: z.string().optional() })),
    z.object({ min: z.number().nullable().optional(), max: z.number().nullable().optional() }),
  ]).optional().nullable(),
  isRequired: z.boolean().default(true),
});
const formSchema = z.object({
  code: z.string().min(2).regex(/^[A-Z0-9_]+$/, 'Use capital letters, numbers and _ only'),
  title: z.string().min(2),
  titleAr: z.string().min(2),
  description: z.string().optional().nullable(),
  descriptionAr: z.string().optional().nullable(),
  htmlTemplate: z.string().optional().nullable(),
  needsAttachment: z.boolean().default(false),
  workflowId: z.coerce.number().optional().nullable(),
  isActive: z.boolean().default(true),
  fields: z.array(fieldSchema).min(1, 'Add at least one field'),
});

async function insertForm(trx, b, version) {
  const keys = new Set();
  for (const f of b.fields) {
    if (keys.has(f.key)) throw new HttpError(400, `Field key "${f.key}" is used twice`);
    keys.add(f.key);
    if (f.fieldType === 'select' && !(Array.isArray(f.options) && f.options.length)) throw new HttpError(400, `Field "${f.label}" needs options`);
    const r = f.fieldType === 'number' && f.options && !Array.isArray(f.options) ? f.options : null;
    if (r && r.min != null && r.max != null && r.min > r.max) throw new HttpError(400, `Field "${f.label}": minimum is larger than maximum`);
  }
  const optionsOf = (f) => {
    if (f.fieldType === 'select') return JSON.stringify(f.options);
    if (f.fieldType === 'number' && f.options && !Array.isArray(f.options) && (f.options.min != null || f.options.max != null)) return JSON.stringify(f.options);
    return null;
  };
  const [form] = await trx('form_templates').insert({
    code: b.code, title: b.title, title_ar: b.titleAr, description: b.description || null, description_ar: b.descriptionAr || null,
    html_template: b.htmlTemplate || null, needs_attachment: b.needsAttachment, workflow_id: b.workflowId || null,
    is_active: b.isActive && Boolean(b.workflowId), version,
  }).returning('*');
  await trx('form_fields').insert(b.fields.map((f, i) => ({
    form_id: form.id, key: f.key, label: f.label, label_ar: f.labelAr, field_type: f.fieldType,
    options: optionsOf(f), is_required: f.isRequired, display_order: i + 1,
  })));
  return form;
}

router.get('/', asyncHandler(async (_req, res) => {
  const forms = await db('form_templates as f').leftJoin('workflows as w', 'w.id', 'f.workflow_id')
    .whereRaw('f.version = (SELECT MAX(version) FROM form_templates g WHERE g.code = f.code)')
    .orderBy('f.title').select('f.*', 'w.name as workflow_name');
  const counts = await db('requests').join('form_templates as f', 'f.id', 'requests.form_id').groupBy('f.code').select('f.code').count('requests.id as count');
  res.json(forms.map((f) => ({ ...f, requestCount: Number(counts.find((c) => c.code === f.code)?.count || 0) })));
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const form = await db('form_templates').where({ id: Number(req.params.id) || 0 }).first();
  if (!form) throw new HttpError(404, 'Form not found');
  res.json({ ...form, fields: await db('form_fields').where({ form_id: form.id }).orderBy('display_order') });
}));

router.post('/', asyncHandler(async (req, res) => {
  const b = formSchema.parse(req.body);
  if (await db('form_templates').where({ code: b.code }).first()) throw new HttpError(409, 'A form with this code already exists');
  let form;
  await db.transaction(async (trx) => {
    form = await insertForm(trx, b, 1);
    await audit.record({ userId: req.user.id, action: 'FORM_CREATED', details: { formId: form.id, code: b.code }, ip: clientIp(req) }, trx);
  });
  res.status(201).json(form);
}));

// Editing creates a new version; submitted requests keep the version they were made with.
router.put('/:id', asyncHandler(async (req, res) => {
  const old = await db('form_templates').where({ id: Number(req.params.id) || 0 }).first();
  if (!old) throw new HttpError(404, 'Form not found');
  const b = formSchema.parse({ ...req.body, code: old.code });
  let form;
  await db.transaction(async (trx) => {
    const { max } = await trx('form_templates').where({ code: old.code }).max('version as max').first();
    await trx('form_templates').where({ code: old.code }).update({ is_active: false });
    form = await insertForm(trx, b, Number(max) + 1);
    await audit.record({ userId: req.user.id, action: 'FORM_UPDATED', details: { code: old.code, version: form.version }, ip: clientIp(req) }, trx);
  });
  res.json(form);
}));

router.post('/:id/toggle', asyncHandler(async (req, res) => {
  const form = await db('form_templates').where({ id: Number(req.params.id) || 0 }).first();
  if (!form) throw new HttpError(404, 'Form not found');
  if (!form.is_active && !form.workflow_id) throw new HttpError(400, 'Link a workflow before publishing the form');
  await db('form_templates').where({ id: form.id }).update({ is_active: !form.is_active });
  await audit.record({ userId: req.user.id, action: form.is_active ? 'FORM_UNPUBLISHED' : 'FORM_PUBLISHED', details: { code: form.code }, ip: clientIp(req) });
  res.json({ ok: true, isActive: !form.is_active });
}));

module.exports = router;
module.exports.buildHtml = buildHtml;
