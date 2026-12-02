const express = require('express');
const auth = require('../middleware/auth');
const controller = require('../controllers/meetingController');

const router = express.Router();
router.use(auth);
router.get('/:id', controller.meetingInfo);
router.put('/:id/notes', controller.saveNotes);
router.post('/:id/action', controller.updateStatus);
router.get('/:id/calendar.ics', controller.downloadIcs);

module.exports = router;
