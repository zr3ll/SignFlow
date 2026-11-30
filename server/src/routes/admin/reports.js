const express = require('express');
const db = require('../../db');
const { asyncHandler } = require('../../utils/errors');

const router = express.Router();

router.get('/', asyncHandler(async (_req, res) => {
  const byStatus = await db('requests').whereNot('status', 'DRAFT').groupBy('status').select('status').count('id as count');
  const byForm = await db('requests as r').join('form_templates as f', 'f.id', 'r.form_id').whereNot('r.status', 'DRAFT')
    .groupBy('f.code', 'f.title').select('f.code', 'f.title')
    .count('r.id as total')
    .select(db.raw("SUM(CASE WHEN r.status = 'APPROVED' THEN 1 ELSE 0 END)::int as approved"))
    .select(db.raw("SUM(CASE WHEN r.status = 'REJECTED' THEN 1 ELSE 0 END)::int as rejected"))
    .select(db.raw("SUM(CASE WHEN r.status IN ('IN_PROGRESS','RETURNED') THEN 1 ELSE 0 END)::int as open"))
    .select(db.raw("ROUND(AVG(EXTRACT(EPOCH FROM (r.completed_at - r.submitted_at)) / 3600) FILTER (WHERE r.status = 'APPROVED')::numeric, 1) as avg_hours"));
  const avgStep = await db('approvals as a').join('workflow_steps as s', 's.id', 'a.step_id').groupBy('s.step_name')
    .select('s.step_name').count('a.id as decisions');
  const overdue = await db('requests as r').join('workflow_steps as s', 's.id', 'r.current_step_id').where('r.status', 'IN_PROGRESS')
    .whereRaw("r.step_started_at < NOW() - (s.due_hours || ' hours')::interval").count('r.id as count').first();
  const perMonth = await db('requests').whereNotNull('submitted_at').select(db.raw("to_char(submitted_at, 'YYYY-MM') as month")).count('id as count').groupBy('month').orderBy('month');
  const totals = await db('requests').whereNot('status', 'DRAFT').count('id as count').first();
  res.json({
    total: Number(totals.count),
    overdue: Number(overdue.count),
    byStatus: byStatus.map((r) => ({ ...r, count: Number(r.count) })),
    byForm: byForm.map((r) => ({ ...r, total: Number(r.total), avg_hours: r.avg_hours === null ? null : Number(r.avg_hours) })),
    decisionsByStep: avgStep.map((r) => ({ ...r, decisions: Number(r.decisions) })),
    perMonth: perMonth.map((r) => ({ ...r, count: Number(r.count) })),
  });
}));

router.get('/requests', asyncHandler(async (req, res) => {
  const q = db('requests as r').join('form_templates as f', 'f.id', 'r.form_id').join('users as u', 'u.id', 'r.student_id')
    .leftJoin('workflow_steps as s', 's.id', 'r.current_step_id').whereNot('r.status', 'DRAFT').orderBy('r.created_at', 'desc').limit(500)
    .select('r.id', 'r.reference_no', 'r.status', 'r.submitted_at', 'r.completed_at', 'f.title as form_title', 'u.full_name as student_name', 's.step_name as current_step');
  if (req.query.status) q.where('r.status', req.query.status);
  res.json(await q);
}));

module.exports = router;
