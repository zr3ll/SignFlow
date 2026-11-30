const express = require('express');
const { z } = require('zod');
const db = require('../../db');
const audit = require('../../services/audit');
const { asyncHandler, HttpError } = require('../../utils/errors');
const { clientIp } = require('../../utils/helpers');

const router = express.Router();

const stepSchema = z.object({
  stepName: z.string().min(2),
  approverRule: z.enum(['STUDENT_ADVISOR', 'DEPT_HEAD', 'ROLE', 'FIXED_USER', 'FIELD_USER']),
  roleId: z.coerce.number().optional().nullable(),
  fixedUserId: z.coerce.number().optional().nullable(),
  fieldKey: z.string().optional().nullable(),
  dueHours: z.coerce.number().min(1).max(720).default(48),
});
const workflowSchema = z.object({ name: z.string().min(2), steps: z.array(stepSchema).min(1, 'A workflow needs at least one step') });

function checkSteps(steps) {
  const problems = {};
  steps.forEach((s, i) => {
    if (s.approverRule === 'ROLE' && !s.roleId) problems[i] = 'Choose a role';
    if (s.approverRule === 'FIXED_USER' && !s.fixedUserId) problems[i] = 'Choose a user';
    if (s.approverRule === 'FIELD_USER' && !s.fieldKey) problems[i] = 'Enter the form field key';
  });
  if (Object.keys(problems).length) throw new HttpError(400, 'Some steps are incomplete', problems);
}

async function withSteps(workflows) {
  const steps = await db('workflow_steps as s').leftJoin('roles as r', 'r.id', 's.role_id').leftJoin('users as u', 'u.id', 's.fixed_user_id')
    .whereIn('s.workflow_id', workflows.map((w) => w.id)).orderBy('s.step_order').select('s.*', 'r.name as role_name', 'u.full_name as fixed_user_name');
  const forms = await db('form_templates').whereIn('workflow_id', workflows.map((w) => w.id)).where('is_active', true).select('id', 'title', 'workflow_id');
  return workflows.map((w) => ({ ...w, steps: steps.filter((s) => s.workflow_id === w.id), forms: forms.filter((f) => f.workflow_id === w.id) }));
}

async function insertSteps(trx, workflowId, steps) {
  await trx('workflow_steps').insert(steps.map((s, i) => ({
    workflow_id: workflowId,
    step_order: i + 1,
    step_name: s.stepName,
    approver_rule: s.approverRule,
    role_id: s.approverRule === 'ROLE' ? s.roleId : null,
    fixed_user_id: s.approverRule === 'FIXED_USER' ? s.fixedUserId : null,
    field_key: s.approverRule === 'FIELD_USER' ? s.fieldKey : null,
    due_hours: s.dueHours,
  })));
}

// Only the newest version of each workflow is listed.
router.get('/', asyncHandler(async (_req, res) => {
  const rows = await db('workflows as w').whereRaw('w.version = (SELECT MAX(version) FROM workflows x WHERE x.name = w.name)').orderBy('w.name');
  res.json(await withSteps(rows));
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const w = await db('workflows').where({ id: Number(req.params.id) || 0 }).first();
  if (!w) throw new HttpError(404, 'Workflow not found');
  res.json((await withSteps([w]))[0]);
}));

router.post('/', asyncHandler(async (req, res) => {
  const b = workflowSchema.parse(req.body);
  checkSteps(b.steps);
  let wf;
  await db.transaction(async (trx) => {
    [wf] = await trx('workflows').insert({ name: b.name, version: 1, created_by: req.user.id }).returning('*');
    await insertSteps(trx, wf.id, b.steps);
    await audit.record({ userId: req.user.id, action: 'WORKFLOW_CREATED', details: { workflowId: wf.id, name: b.name, steps: b.steps.length }, ip: clientIp(req) }, trx);
  });
  res.status(201).json((await withSteps([wf]))[0]);
}));

// Editing saves a NEW version, so requests already in progress keep their original steps.
router.put('/:id', asyncHandler(async (req, res) => {
  const old = await db('workflows').where({ id: Number(req.params.id) || 0 }).first();
  if (!old) throw new HttpError(404, 'Workflow not found');
  const b = workflowSchema.parse(req.body);
  checkSteps(b.steps);
  let wf;
  await db.transaction(async (trx) => {
    const { max } = await trx('workflows').where({ name: old.name }).max('version as max').first();
    [wf] = await trx('workflows').insert({ name: b.name, version: Number(max) + 1, created_by: req.user.id }).returning('*');
    if (b.name !== old.name) await trx('workflows').where({ id: wf.id }).update({ version: 1 });
    await insertSteps(trx, wf.id, b.steps);
    await trx('form_templates').where({ workflow_id: old.id }).update({ workflow_id: wf.id });
    await audit.record({ userId: req.user.id, action: 'WORKFLOW_UPDATED', details: { from: old.id, to: wf.id, steps: b.steps.length }, ip: clientIp(req) }, trx);
  });
  res.json((await withSteps([await db('workflows').where({ id: wf.id }).first()]))[0]);
}));

module.exports = router;
