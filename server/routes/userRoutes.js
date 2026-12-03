const express = require('express');
const { authenticate } = require('../middleware/auth');
const { searchUsers, getUserById, getMyProfile, updateMyPhone } = require('../controllers/userController');

const router = express.Router();

router.use(authenticate);
router.get('/me', getMyProfile);
router.put('/me/phone', updateMyPhone);
router.get('/search', searchUsers);
router.get('/:id', getUserById);

module.exports = router;
