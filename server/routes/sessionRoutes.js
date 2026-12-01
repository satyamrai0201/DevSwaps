const express = require('express');
const router = express.Router();
const sessionController = require('../controllers/sessionController');
const auth = require('../middleware/auth');

router.post('/request', auth, sessionController.requestSession);
router.put('/:id/respond', auth, sessionController.respondSession);
router.get('/mine', auth, sessionController.getMySessions);
router.get('/:id', auth, sessionController.getSessionById);
router.put('/:id/meeting', auth, sessionController.updateSessionMeeting);
router.put('/:id/room-state', auth, sessionController.updateRoomState);
router.post('/:id/complete', auth, sessionController.completeSession);

module.exports = router;
