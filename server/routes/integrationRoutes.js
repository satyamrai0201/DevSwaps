const express = require('express');
const auth = require('../middleware/auth');
const calendar = require('../controllers/googleCalendarController');
const router = express.Router();

router.get('/google-calendar/callback', calendar.callback);
router.use(auth);
router.get('/google-calendar/status', calendar.status);
router.post('/google-calendar/connect', calendar.connect);
router.delete('/google-calendar', calendar.disconnect);

module.exports = router;
