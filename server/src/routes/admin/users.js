const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { parse } = require('csv-parse/sync');
const { z } = require('zod');
const db = require('../../db');
const audit = require('../../services/audit');
const { sendMail } = require('../../services/mailer');
const upload = require('../../middleware/upload');
const { publicUser } = require('../../middleware/auth');
const config = require('../../config');
const { asyncHandler, HttpError } = require('../../utils/errors');
const { clientIp } = require('../../utils/helpers');

const router = express.Router();

const userSchema = z.object({
  fullName: z.string().min(2),
  fullNameAr: z.string().optional().nullable(),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  userType: z.enum(['STUDENT', 'FACULTY', 'ADMIN']),
  title: z.string().optional().nullable(),
  departmentId: z.coerce.number().optional().nullable(),
  roles: z.array(z.string()).optional().default([]),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  password: z.string().min(8).optional(),
  studentNo: z.string().optional().nullable(),
  major: z.string().optional().nullable(),
  academicYear: z.coerce.number().optional().nullable(),
  gpa: z.coerce.number().min(0).max(4).optional().nullable(),
  advisorId: z.coerce.number().optional().nullable(),
});

async function withRoles(users) {
  const ids = users.map((u) => u.id);
  const links = ids.length ? await db('user_roles').join('roles', 'roles.id', 'user_roles.role_id').whereIn('user_id', ids).select('user_id', 'roles.name') : [];
  return users.map((u) => ({ ...publicUser(u), roles: links.filter((l) => l.user_id === u.id).map((l) => l.name) }));
}

async function setRoles(trx, userId, names) {
  await trx('user_roles').where({ user_id: userId }).del();
  if (!names.length) return;
  const roles = await trx('roles').whereIn('name', names);
  if (roles.length) await trx('user_roles').insert(roles.map((r) => ({ user_id: userId, role_id: r.id })));
}

async function upsertProfile(trx, userId, b) {
  if (!b.studentNo) throw new HttpError(400, 'Student number is required for students');
  const row = { student_no: b.studentNo, major: b.major || 'Computer Science', academic_year: b.academicYear || 1, gpa: b.gpa ?? null, advisor_id: b.advisorId || null };
  const exists = await trx('student_profiles').where({ user_id: userId }).first();
  if (exists) await trx('student_profiles').where({ user_id: userId }).update(row);
  else await trx('student_profiles').insert({ user_id: userId, ...row });
}

async function createUser(trx, b) {
  const password = b.password || crypto.randomBytes(6).toString('base64url');
  const [u] = await trx('users').insert({
    full_name: b.fullName,
    full_name_ar: b.fullNameAr || null,
    email: b.email.toLowerCase(),
    phone: b.phone || null,
    user_type: b.userType,
    title: b.title || null,
    department_id: b.departmentId || null,
    password_hash: await bcrypt.hash(password, 10),
  }).returning('*');
  await setRoles(trx, u.id, b.userType === 'ADMIN' ? [...new Set([...b.roles, 'ADMIN'])] : b.roles);
  if (b.userType === 'STUDENT') await upsertProfile(trx, u.id, b);
  return { user: u, password };
}

router.get('/', asyncHandler(async (req, res) => {
  const q = db('users').orderBy('full_name');
  if (req.query.type) q.where('user_type', req.query.type);
  if (req.query.search) q.where((w) => w.whereILike('full_name', `%${req.query.search}%`).orWhereILike('email', `%${req.query.search}%`));
  const users = await withRoles(await q.limit(500));
  const profiles = await db('student_profiles').whereIn('user_id', users.map((u) => u.id));
  res.json(users.map((u) => ({ ...u, profile: profiles.find((p) => p.user_id === u.id) || null })));
}));

router.post('/', asyncHandler(async (req, res) => {
  const b = userSchema.parse(req.body);
  if (await db('users').whereRaw('LOWER(email) = ?', [b.email.toLowerCase()]).first()) throw new HttpError(409, 'A user with this e-mail already exists');
  let result;
  await db.transaction(async (trx) => {
    result = await createUser(trx, b);
    await audit.record({ userId: req.user.id, action: 'USER_CREATED', details: { userId: result.user.id, email: b.email }, ip: clientIp(req) }, trx);
  });
  await sendMail(b.email, 'Your SignFlow account', `An account was created for you.\nE-mail: ${b.email}\nTemporary password: ${result.password}\nLog in at ${config.appUrl} and change your password.`);
  res.status(201).json({ ...(await withRoles([result.user]))[0], tempPassword: b.password ? undefined : result.password });
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const b = userSchema.partial({ email: true, userType: true, fullName: true }).parse(req.body);
  const user = await db('users').where({ id }).first();
  if (!user) throw new HttpError(404, 'User not found');
  await db.transaction(async (trx) => {
    const patch = {};
    if (b.fullName) patch.full_name = b.fullName;
    if (b.fullNameAr !== undefined) patch.full_name_ar = b.fullNameAr;
    if (b.email) patch.email = b.email.toLowerCase();
    if (b.phone !== undefined) patch.phone = b.phone;
    if (b.title !== undefined) patch.title = b.title;
    if (b.departmentId !== undefined) patch.department_id = b.departmentId || null;
    if (b.status) patch.status = b.status;
    if (b.password) patch.password_hash = await bcrypt.hash(b.password, 10);
    if (Object.keys(patch).length) await trx('users').where({ id }).update(patch);
    if (b.roles) await setRoles(trx, id, user.user_type === 'ADMIN' ? [...new Set([...b.roles, 'ADMIN'])] : b.roles);
    if (user.user_type === 'STUDENT' && (b.studentNo || b.advisorId !== undefined || b.major)) {
      const p = await trx('student_profiles').where({ user_id: id }).first();
      await upsertProfile(trx, id, {
        studentNo: b.studentNo || p?.student_no,
        major: b.major || p?.major,
        academicYear: b.academicYear || p?.academic_year,
        gpa: b.gpa !== undefined ? b.gpa : p?.gpa,
        advisorId: b.advisorId !== undefined ? b.advisorId : p?.advisor_id,
      });
    }
    await audit.record({ userId: req.user.id, action: b.status === 'INACTIVE' ? 'USER_DEACTIVATED' : 'USER_UPDATED', details: { userId: id }, ip: clientIp(req) }, trx);
  });
  res.json((await withRoles([await db('users').where({ id }).first()]))[0]);
}));

/**
 * CSV import. Columns: full_name,email,user_type,department,title,roles,student_no,major,academic_year,advisor_email,password
 * (roles separated by "|"). Valid rows are imported, invalid rows are reported.
 */
router.post('/import', upload.csv.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Please choose a CSV file');
  let rows;
  try {
    rows = parse(req.file.buffer.toString('utf8').replace(/^﻿/, ''), { columns: true, skip_empty_lines: true, trim: true });
  } catch (e) {
    throw new HttpError(400, `The CSV file could not be read: ${e.message}`);
  }
  const departments = await db('departments');
  const created = [];
  const errors = [];
  for (const [i, row] of rows.entries()) {
    try {
      const dept = departments.find((d) => d.name.toLowerCase() === String(row.department || '').toLowerCase());
      const advisor = row.advisor_email ? await db('users').whereRaw('LOWER(email) = ?', [row.advisor_email.toLowerCase()]).first() : null;
      const b = userSchema.parse({
        fullName: row.full_name,
        email: row.email,
        userType: String(row.user_type || '').toUpperCase(),
        title: row.title || null,
        departmentId: dept?.id || null,
        roles: row.roles ? row.roles.split('|').map((s) => s.trim().toUpperCase()).filter(Boolean) : [],
        studentNo: row.student_no || null,
        major: row.major || null,
        academicYear: row.academic_year || null,
        advisorId: advisor?.id || null,
        password: row.password || undefined,
      });
      if (await db('users').whereRaw('LOWER(email) = ?', [b.email.toLowerCase()]).first()) throw new Error('e-mail already exists');
      await db.transaction(async (trx) => {
        const r = await createUser(trx, b);
        created.push({ email: r.user.email, tempPassword: b.password ? undefined : r.password });
      });
    } catch (e) {
      errors.push({ row: i + 2, email: row.email, error: e.errors ? e.errors.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') : e.message });
    }
  }
  await audit.record({ userId: req.user.id, action: 'USERS_IMPORTED', details: { created: created.length, failed: errors.length }, ip: clientIp(req) });
  res.json({ created, errors });
}));

module.exports = router;
