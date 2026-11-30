const crypto = require('crypto');

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

function clientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || null;
}

function randomCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i += 1) code += crypto.randomInt(0, 10).toString();
  return code;
}

function verificationCode() {
  return crypto.randomBytes(12).toString('base64url');
}

async function nextReferenceNo(db) {
  const year = new Date().getFullYear();
  const { count } = await db('requests').whereRaw('EXTRACT(YEAR FROM created_at) = ?', [year]).count('id as count').first();
  return `SF-${year}-${String(Number(count) + 1).padStart(5, '0')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

module.exports = { sha256, clientIp, randomCode, verificationCode, nextReferenceNo };
