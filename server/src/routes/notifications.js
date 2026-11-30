const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');

const router = express.Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const items = await db('notifications').where({ user_id: req.user.id }).orderBy('sent_at', 'desc').limit(50);
  const { count } = await db('notifications').where({ user_id: req.user.id, is_read: false }).count('id as count').first();
  res.json({ items, unread: Number(count) });
}));

router.post('/read-all', asyncHandler(async (req, res) => {
  await db('notifications').where({ user_id: req.user.id, is_read: false }).update({ is_read: true });
  res.json({ ok: true });
}));

router.post('/:id/read', asyncHandler(async (req, res) => {
  await db('notifications').where({ id: Number(req.params.id) || 0, user_id: req.user.id }).update({ is_read: true });
  res.json({ ok: true });
}));

module.exports = router;
