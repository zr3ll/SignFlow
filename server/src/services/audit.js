// Tamper-evident audit trail: every row stores the hash of the previous row,
// and the table itself is append-only (enforced by a database trigger).
const db = require('../db');
const { sha256 } = require('../utils/helpers');

const GENESIS = '0'.repeat(64);

// JSONB does not keep key order, so hash a canonical (sorted-key) form.
function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

function rowHash(prevHash, row) {
  return sha256(`${prevHash}|${row.user_id ?? ''}|${row.request_id ?? ''}|${row.action}|${canonical(row.details)}|${row.created_at.toISOString()}`);
}

async function log({ userId = null, requestId = null, action, details = null, ip = null }, trx = db) {
  // Serialise writers so the chain never forks.
  await trx.raw('SELECT pg_advisory_xact_lock(424242)');
  const last = await trx('audit_logs').orderBy('id', 'desc').first('hash');
  const prevHash = last ? last.hash : GENESIS;
  const createdAt = new Date();
  createdAt.setMilliseconds(createdAt.getMilliseconds()); // keep ms precision
  const row = { user_id: userId, request_id: requestId, action, details, created_at: createdAt };
  const hash = rowHash(prevHash, row);
  await trx('audit_logs').insert({ ...row, details: details ? JSON.stringify(details) : null, ip_address: ip, prev_hash: prevHash, hash });
}

/** Wraps log() in its own transaction when not called inside one. */
async function record(entry, trx) {
  if (trx) return log(entry, trx);
  return db.transaction((t) => log(entry, t));
}

/** Walks the whole chain and reports the first broken row, if any. */
async function verifyChain() {
  const rows = await db('audit_logs').orderBy('id', 'asc');
  let prev = GENESIS;
  for (const r of rows) {
    const expected = rowHash(prev, { ...r, created_at: new Date(r.created_at) });
    if (r.prev_hash !== prev || r.hash !== expected) return { valid: false, brokenAt: r.id, total: rows.length };
    prev = r.hash;
  }
  return { valid: true, total: rows.length };
}

module.exports = { record, verifyChain };
