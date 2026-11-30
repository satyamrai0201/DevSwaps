const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const auth = require('../middleware/auth');

router.put('/me', auth, userController.updateMe);
router.get('/:id', userController.getPublicUser);

module.exports = router;
