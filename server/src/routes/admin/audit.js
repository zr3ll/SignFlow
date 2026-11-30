const express = require('express');
const db = require('../../db');
const { verifyChain } = require('../../services/audit');
const { asyncHandler } = require('../../utils/errors');

const router = express.Router();

router.get('/', asyncHandler(async (req, res) => {
  const q = db('audit_logs as a').leftJoin('users as u', 'u.id', 'a.user_id').leftJoin('requests as r', 'r.id', 'a.request_id')
    .orderBy('a.id', 'desc').limit(Math.min(Number(req.query.limit) || 200, 1000))
    .select('a.id', 'a.action', 'a.details', 'a.ip_address', 'a.created_at', 'a.hash', 'u.full_name as user_name', 'u.email as user_email', 'r.reference_no');
  if (req.query.action) q.where('a.action', req.query.action);
  if (req.query.user) q.where((w) => w.whereILike('u.full_name', `%${req.query.user}%`).orWhereILike('u.email', `%${req.query.user}%`));
  if (req.query.reference) q.whereILike('r.reference_no', `%${req.query.reference}%`);
  if (req.query.from) q.where('a.created_at', '>=', req.query.from);
  if (req.query.to) q.where('a.created_at', '<=', `${req.query.to} 23:59:59`);
  const actions = await db('audit_logs').distinct('action').orderBy('action').pluck('action');
  res.json({ items: await q, actions });
}));

router.get('/verify', asyncHandler(async (_req, res) => res.json(await verifyChain())));

router.get('/export', asyncHandler(async (_req, res) => {
  const rows = await db('audit_logs as a').leftJoin('users as u', 'u.id', 'a.user_id').leftJoin('requests as r', 'r.id', 'a.request_id')
    .orderBy('a.id').select('a.id', 'a.created_at', 'u.email', 'a.action', 'r.reference_no', 'a.details', 'a.ip_address', 'a.hash');
  const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['id,created_at,user,action,reference,details,ip,hash', ...rows.map((r) => [r.id, new Date(r.created_at).toISOString(), r.email, r.action, r.reference_no, JSON.stringify(r.details ?? ''), r.ip_address, r.hash].map(csvEsc).join(','))];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="signflow-audit-log.csv"');
  res.send(`﻿${lines.join('\n')}`);
}));

module.exports = router;
