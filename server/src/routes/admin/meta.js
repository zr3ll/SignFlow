const express = require('express');
const { z } = require('zod');
const db = require('../../db');
const audit = require('../../services/audit');
const { asyncHandler, HttpError } = require('../../utils/errors');
const { clientIp } = require('../../utils/helpers');

const router = express.Router();

router.get('/roles', asyncHandler(async (_req, res) => res.json(await db('roles').orderBy('name'))));

router.post('/roles', asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().min(2).regex(/^[A-Z_]+$/, 'Use capital letters and _ only'), description: z.string().optional() }).parse(req.body);
  const [r] = await db('roles').insert({ name: b.name, description: b.description || null }).returning('*');
  await audit.record({ userId: req.user.id, action: 'ROLE_CREATED', details: { name: b.name }, ip: clientIp(req) });
  res.status(201).json(r);
}));

router.get('/departments', asyncHandler(async (_req, res) => {
  res.json(await db('departments as d').leftJoin('users as u', 'u.id', 'd.head_id').orderBy('d.name').select('d.*', 'u.full_name as head_name'));
}));

router.post('/departments', asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().min(2), nameAr: z.string().optional(), faculty: z.string().min(2), headId: z.coerce.number().optional().nullable() }).parse(req.body);
  const [d] = await db('departments').insert({ name: b.name, name_ar: b.nameAr || null, faculty: b.faculty, head_id: b.headId || null }).returning('*');
  await audit.record({ userId: req.user.id, action: 'DEPARTMENT_CREATED', details: { name: b.name }, ip: clientIp(req) });
  res.status(201).json(d);
}));

router.put('/departments/:id', asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().min(2).optional(), nameAr: z.string().optional(), faculty: z.string().optional(), headId: z.coerce.number().optional().nullable() }).parse(req.body);
  const patch = {};
  if (b.name) patch.name = b.name;
  if (b.nameAr !== undefined) patch.name_ar = b.nameAr;
  if (b.faculty) patch.faculty = b.faculty;
  if (b.headId !== undefined) {
    if (b.headId) await db('departments').where({ head_id: b.headId }).whereNot({ id: Number(req.params.id) }).update({ head_id: null });
    patch.head_id = b.headId || null;
  }
  const n = await db('departments').where({ id: Number(req.params.id) || 0 }).update(patch);
  if (!n) throw new HttpError(404, 'Department not found');
  await audit.record({ userId: req.user.id, action: 'DEPARTMENT_UPDATED', details: { id: Number(req.params.id), ...b }, ip: clientIp(req) });
  res.json(await db('departments').where({ id: Number(req.params.id) }).first());
}));

module.exports = router;
