const express = require('express');
const { requireAuth, requireAdmin } = require('../../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireAdmin);
router.use('/users', require('./users'));
router.use('/forms', require('./forms'));
router.use('/workflows', require('./workflows'));
router.use('/audit', require('./audit'));
router.use('/reports', require('./reports'));
router.use('/', require('./meta'));

module.exports = router;
