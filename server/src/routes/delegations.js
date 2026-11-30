const express = require('express');
const { z } = require('zod');
const db = require('../db');
const audit = require('../services/audit');
const { notify } = require('../services/notify');
const { requireAuth, requireType } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/errors');
const { clientIp } = require('../utils/helpers');

const router = express.Router();
router.use(requireAuth, requireType('FACULTY', 'ADMIN'));

const cols = ['d.id', 'd.start_date', 'd.end_date', 'd.is_active', 'd.created_at'];

router.get('/', asyncHandler(async (req, res) => {
  const given = await db('delegations as d').join('users as u', 'u.id', 'd.delegate_id').where('d.delegator_id', req.user.id)
    .orderBy('d.start_date', 'desc').select(...cols, 'u.full_name as other_name');
  const received = await db('delegations as d').join('users as u', 'u.id', 'd.delegator_id').where('d.delegate_id', req.user.id)
    .orderBy('d.start_date', 'desc').select(...cols, 'u.full_name as other_name');
  res.json({ given, received });
}));

router.post('/', asyncHandler(async (req, res) => {
  const body = z.object({ delegateId: z.coerce.number(), startDate: z.string(), endDate: z.string() }).parse(req.body);
  if (body.delegateId === req.user.id) throw new HttpError(400, 'You cannot delegate to yourself');
  if (body.endDate < body.startDate) throw new HttpError(400, 'End date must be after start date');
  const delegate = await db('users').where({ id: body.delegateId, user_type: 'FACULTY', status: 'ACTIVE' }).first();
  if (!delegate) throw new HttpError(400, 'The delegate must be an active faculty member');
  const [d] = await db('delegations').insert({ delegator_id: req.user.id, delegate_id: delegate.id, start_date: body.startDate, end_date: body.endDate }).returning('*');
  await audit.record({ userId: req.user.id, action: 'DELEGATION_CREATED', details: { delegateId: delegate.id, from: body.startDate, to: body.endDate }, ip: clientIp(req) });
  await notify(delegate.id, {
    title: 'You have been given approval authority',
    message: `${req.user.full_name} delegated their approvals to you from ${body.startDate} to ${body.endDate}. Their requests will appear in your inbox.`,
    link: '/inbox',
  });
  res.status(201).json(d);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const n = await db('delegations').where({ id: Number(req.params.id) || 0, delegator_id: req.user.id }).update({ is_active: false });
  if (!n) throw new HttpError(404, 'Delegation not found');
  await audit.record({ userId: req.user.id, action: 'DELEGATION_ENDED', details: { delegationId: Number(req.params.id) }, ip: clientIp(req) });
  res.json({ ok: true });
}));

module.exports = router;
