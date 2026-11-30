const express = require('express');
const auth = require('../middleware/auth');
const controller = require('../controllers/activityController');
const router = express.Router();
router.get('/me', auth, controller.mine);
router.post('/check-in', auth, controller.checkIn);
module.exports = router;
