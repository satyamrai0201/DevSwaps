const express = require('express');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/roleCheck');
const controller = require('../controllers/interviewController');
const router = express.Router();
router.get('/mine', auth, requireRole('STUDENT'), controller.listMine);
router.put('/:id/respond', auth, requireRole('STUDENT'), controller.respond);
module.exports = router;
