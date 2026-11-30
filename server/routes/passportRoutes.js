const express = require('express');
const router = express.Router();
const passportController = require('../controllers/passportController');
const auth = require('../middleware/auth');

router.post('/sync', auth, passportController.syncPassport);
router.get('/me', auth, passportController.getMyPassport);
router.get('/public/:identifier', passportController.getPublicPassport);
router.get('/history', auth, passportController.getHistory);
router.post('/self-report', auth, passportController.selfReportStats);

module.exports = router;
