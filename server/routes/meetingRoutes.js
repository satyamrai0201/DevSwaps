const express = require('express');
const rateLimit = require('express-rate-limit');
const auth = require('../middleware/auth');
const controller = require('../controllers/meetingController');

const router = express.Router();
const codeLimiter = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { message: 'Code execution is rate limited. Wait a minute and try again.' } });
const messageLimiter = rateLimit({ windowMs: 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false, message: { message: 'You are sending messages too quickly.' } });

router.use(auth);
router.get('/:id', controller.meetingInfo);
router.post('/:id/token', controller.meetingToken);
router.put('/:id/state', controller.saveState);
router.put('/:id/notes', controller.savePersonalNotes);
router.get('/:id/messages', controller.listMessages);
router.post('/:id/messages', messageLimiter, controller.sendMessage);
router.post('/:id/run', codeLimiter, controller.runCode);
router.post('/:id/leave', controller.finishMeeting);

module.exports = router;
