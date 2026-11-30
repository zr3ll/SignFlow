const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { HttpError } = require('../utils/errors');

async function loadUser(id) {
  const user = await db('users').where({ id }).first();
  if (!user) return null;
  const roles = await db('user_roles').join('roles', 'roles.id', 'user_roles.role_id').where('user_roles.user_id', id).pluck('roles.name');
  return { ...user, roles };
}

function signToken(user) {
  return jwt.sign({ sub: user.id, type: user.user_type }, config.jwtSecret, { expiresIn: '8h' });
}

async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : req.query.token;
    if (!token) throw new HttpError(401, 'Not logged in');
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      throw new HttpError(401, 'Session expired, please log in again');
    }
    const user = await loadUser(payload.sub);
    if (!user || user.status !== 'ACTIVE') throw new HttpError(401, 'Account is not active');
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

const requireType = (...types) => (req, _res, next) => {
  if (!types.includes(req.user.user_type)) return next(new HttpError(403, 'You do not have access to this page'));
  next();
};

const isAdmin = (user) => user.user_type === 'ADMIN' || user.roles.includes('ADMIN');
const requireAdmin = (req, _res, next) => (isAdmin(req.user) ? next() : next(new HttpError(403, 'Administrator access required')));

function publicUser(u) {
  if (!u) return null;
  const { password_hash, failed_logins, locked_until, ...rest } = u;
  return rest;
}

module.exports = { requireAuth, requireType, requireAdmin, isAdmin, signToken, loadUser, publicUser };
