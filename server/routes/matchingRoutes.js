const express = require('express');
const router = express.Router();
const matchingController = require('../controllers/matchingController');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/roleCheck');

router.get('/', auth, requireRole('STUDENT'), matchingController.getMatches);

module.exports = router;
