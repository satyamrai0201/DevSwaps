const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const auth = require('../middleware/auth');

router.get('/me', auth, authController.getMe);
router.post('/google', authController.googleSignIn);
router.post('/logout', auth, authController.logout);

module.exports = router;
