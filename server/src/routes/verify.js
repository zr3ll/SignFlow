// Public document verification (no login): used by the QR code on every final PDF.
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const audit = require('../services/audit');
const upload = require('../middleware/upload');
const { asyncHandler } = require('../utils/errors');
const { sha256, clientIp } = require('../utils/helpers');
const config = require('../config');

const router = express.Router();
router.use(rateLimit({ windowMs: 60 * 1000, limit: config.env === 'test' ? 1000 : 30 }));

async function lookup(code) {
  const doc = await db('signed_documents').where({ verification_code: String(code).slice(0, 64) }).first();
  if (!doc) return null;
  const r = await db('requests as r').join('form_templates as f', 'f.id', 'r.form_id').join('users as u', 'u.id', 'r.student_id')
    .leftJoin('student_profiles as p', 'p.user_id', 'r.student_id').where('r.id', doc.request_id)
    .first('r.id', 'r.reference_no', 'r.status', 'r.submitted_at', 'r.completed_at', 'f.title', 'f.title_ar', 'u.full_name', 'p.student_no');
  const approvals = await db('approvals as a').join('users as u', 'u.id', 'a.approver_id').join('workflow_steps as s', 's.id', 'a.step_id')
    .leftJoin('users as ob', 'ob.id', 'a.on_behalf_of_id')
    .where({ 'a.request_id': doc.request_id, 'a.action': 'APPROVE' }).orderBy('a.acted_at')
    .select('s.step_name', 's.step_order', 'u.full_name', 'u.title', 'ob.full_name as on_behalf_name', 'a.acted_at');
  const latest = new Map();
  approvals.forEach((a) => latest.set(a.step_name, a));
  // Only show part of the student number publicly.
  const studentNo = r.student_no ? `${r.student_no.slice(0, 3)}****${r.student_no.slice(-2)}` : null;
  return { doc, r: { ...r, student_no: studentNo }, signers: [...latest.values()].sort((a, b) => a.step_order - b.step_order) };
}

router.get('/:code', asyncHandler(async (req, res) => {
  const found = await lookup(req.params.code);
  if (!found) return res.status(404).json({ valid: false, message: 'Document not found. It may be forged.' });
  await audit.record({ action: 'DOCUMENT_VERIFIED', requestId: found.r.id, details: { method: 'QR' }, ip: null });
  res.json({
    valid: found.r.status === 'APPROVED',
    referenceNo: found.r.reference_no,
    form: found.r.title,
    formAr: found.r.title_ar,
    studentName: found.r.full_name,
    studentNo: found.r.student_no,
    submittedAt: found.r.submitted_at,
    issuedAt: found.doc.generated_at,
    signers: found.signers.map((s) => ({ step: s.step_name, name: `${s.title ? `${s.title} ` : ''}${s.full_name}`, onBehalfOf: s.on_behalf_name, signedAt: s.acted_at })),
    sha256: found.doc.sha256_hash,
  });
}));

// Upload a PDF to check that it is byte-for-byte the document that was issued.
router.post('/:code/check', upload.anyPdf.single('file'), asyncHandler(async (req, res) => {
  const found = await lookup(req.params.code);
  if (!found) return res.status(404).json({ match: false, message: 'Document not found' });
  if (!req.file) return res.status(400).json({ error: 'Please choose the PDF file' });
  const hash = sha256(req.file.buffer);
  await audit.record({ action: 'DOCUMENT_VERIFIED', requestId: found.r.id, details: { method: 'FILE', match: hash === found.doc.sha256_hash }, ip: clientIp(req) ? 'hidden' : null });
  res.json({ match: hash === found.doc.sha256_hash, uploadedHash: hash, expectedHash: found.doc.sha256_hash });
}));

module.exports = router;
