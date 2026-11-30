const express = require('express');
const db = require('../db');
const storage = require('../services/storage');
const audit = require('../services/audit');
const { issueOtp, verifyOtp } = require('../services/otp');
const { requireAuth, requireType } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { asyncHandler, HttpError } = require('../utils/errors');
const { clientIp } = require('../utils/helpers');

const router = express.Router();
router.use(requireAuth, requireType('FACULTY', 'ADMIN'));

router.get('/', asyncHandler(async (req, res) => {
  const sig = await db('signatures').where({ user_id: req.user.id, is_active: true }).orderBy('id', 'desc').first('id', 'uploaded_at');
  res.json({ signature: sig || null });
}));

// The image is only ever shown to its owner.
router.get('/image', asyncHandler(async (req, res) => {
  const sig = await db('signatures').where({ user_id: req.user.id, is_active: true }).orderBy('id', 'desc').first();
  if (!sig) throw new HttpError(404, 'No signature yet');
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'no-store');
  res.send(storage.read(sig.image_path));
}));

router.post('/otp', asyncHandler(async (req, res) => {
  res.json(await issueOtp(req.user, 'SIGNATURE_UPDATE'));
}));

// Accepts either an uploaded PNG ("file") or a drawn signature as a PNG data URL ("dataUrl").
router.post('/', upload.signatureImage.single('file'), asyncHandler(async (req, res) => {
  await verifyOtp(req.user.id, 'SIGNATURE_UPDATE', req.body.code);
  let buffer = req.file?.buffer;
  if (!buffer && req.body.dataUrl) {
    const m = /^data:image\/png;base64,(.+)$/.exec(req.body.dataUrl);
    if (!m) throw new HttpError(400, 'Invalid signature image');
    buffer = Buffer.from(m[1], 'base64');
  }
  if (!buffer || buffer.length < 100) throw new HttpError(400, 'Please draw or upload a signature');
  if (buffer.length > 1024 * 1024) throw new HttpError(400, 'Signature image must be under 1 MB');
  if (buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new HttpError(400, 'Signature must be a PNG image');
  const imagePath = storage.save('signatures', buffer, '.png');
  await db.transaction(async (trx) => {
    await trx('signatures').where({ user_id: req.user.id }).update({ is_active: false });
    await trx('signatures').insert({ user_id: req.user.id, image_path: imagePath, is_active: true });
    await audit.record({ userId: req.user.id, action: 'SIGNATURE_UPDATED', ip: clientIp(req) }, trx);
  });
  res.json({ ok: true });
}));

module.exports = router;
