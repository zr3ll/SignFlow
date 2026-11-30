// Local file storage. Files live under server/storage and are never served
// directly; routes check permissions and then stream them.
// (Can be swapped for MinIO/S3 later by replacing these three functions.)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function save(folder, buffer, ext) {
  const dir = path.join(config.storageDir, folder);
  ensureDir(dir);
  const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(dir, name), buffer);
  return `${folder}/${name}`;
}

function absolute(relPath) {
  const p = path.resolve(config.storageDir, relPath);
  if (!p.startsWith(path.resolve(config.storageDir))) throw new Error('Invalid path');
  return p;
}

function read(relPath) {
  return fs.readFileSync(absolute(relPath));
}

function exists(relPath) {
  return fs.existsSync(absolute(relPath));
}

module.exports = { save, read, absolute, exists, ensureDir };
