const express = require('express');
const db = require('../db');
const workflow = require('../services/workflow');
const { requireAuth, requireType } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');

const router = express.Router();
router.use(requireAuth, requireType('FACULTY', 'ADMIN'));

// Requests currently waiting for me (or for someone I am delegated by), oldest first.
router.get('/', asyncHandler(async (req, res) => {
  const { query } = await workflow.inboxQuery(req.user);
  const rows = await query
    .join('form_templates as f', 'f.id', 'requests.form_id')
    .join('users as st', 'st.id', 'requests.student_id')
    .leftJoin('student_profiles as p', 'p.user_id', 'requests.student_id')
    .orderBy('requests.step_started_at', 'asc')
    .select('requests.id', 'requests.reference_no', 'requests.status', 'requests.submitted_at', 'requests.step_started_at', 'requests.assignee_id',
      'f.title as form_title', 'f.title_ar as form_title_ar', 's.step_name as current_step', 's.due_hours',
      'st.full_name as student_name', 'p.student_no');
  res.json(rows.map((r) => ({
    ...r,
    overdue: r.step_started_at && Date.now() - new Date(r.step_started_at).getTime() > r.due_hours * 3600 * 1000,
    delegated: r.assignee_id && r.assignee_id !== req.user.id,
  })));
}));

// Requests I have already decided on.
router.get('/history', asyncHandler(async (req, res) => {
  const rows = await db('approvals as a')
    .join('requests as r', 'r.id', 'a.request_id')
    .join('form_templates as f', 'f.id', 'r.form_id')
    .join('users as st', 'st.id', 'r.student_id')
    .join('workflow_steps as s', 's.id', 'a.step_id')
    .where('a.approver_id', req.user.id)
    .orderBy('a.acted_at', 'desc')
    .limit(200)
    .select('a.id', 'a.action', 'a.comment', 'a.acted_at', 'r.id as request_id', 'r.reference_no', 'r.status',
      'f.title as form_title', 'st.full_name as student_name', 's.step_name');
  res.json(rows);
}));

module.exports = router;
