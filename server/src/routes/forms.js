const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/errors');

const router = express.Router();
router.use(requireAuth);

/** Latest active version of each form. */
async function activeForms() {
  return db('form_templates as f')
    .where('f.is_active', true)
    .whereNotNull('f.workflow_id')
    .whereRaw('f.version = (SELECT MAX(version) FROM form_templates g WHERE g.code = f.code AND g.is_active = true)')
    .orderBy('f.title');
}

router.get('/', asyncHandler(async (_req, res) => {
  const forms = await activeForms();
  const steps = await db('workflow_steps').whereIn('workflow_id', forms.map((f) => f.workflow_id)).orderBy('step_order');
  res.json(forms.map((f) => ({ ...f, steps: steps.filter((s) => s.workflow_id === f.workflow_id).map((s) => s.step_name) })));
}));

router.get('/faculty', asyncHandler(async (_req, res) => {
  res.json(await db('users').where({ user_type: 'FACULTY', status: 'ACTIVE' }).orderBy('full_name').select('id', 'full_name', 'title', 'department_id'));
}));

// Course list for the course picker, sorted A to Z by name.
router.get('/courses', asyncHandler(async (_req, res) => {
  res.json(await db('courses').where({ is_active: true }).orderBy('name').select('id', 'code', 'name', 'name_ar', 'credit_hours'));
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const form = await db('form_templates').where({ id: req.params.id }).first();
  if (!form) throw new HttpError(404, 'Form not found');
  const fields = await db('form_fields').where({ form_id: form.id }).orderBy('display_order');
  const steps = form.workflow_id ? await db('workflow_steps').where({ workflow_id: form.workflow_id }).orderBy('step_order') : [];
  res.json({ ...form, fields, steps });
}));

module.exports = router;
module.exports.activeForms = activeForms;
