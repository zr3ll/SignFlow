const multer = require('multer');
const { HttpError } = require('../utils/errors');

const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png'];

// Files are kept in memory, validated, then written by the storage service.
const attachments = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => (ALLOWED.includes(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'Only PDF, JPG and PNG files are allowed'))),
});

const signatureImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 },
  fileFilter: (_req, file, cb) => (file.mimetype === 'image/png' ? cb(null, true) : cb(new HttpError(400, 'Signature must be a PNG image'))),
});

const anyPdf = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const csv = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

module.exports = { attachments, signatureImage, anyPdf, csv };
