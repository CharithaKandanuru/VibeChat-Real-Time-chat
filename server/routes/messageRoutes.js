const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getChatHistory } = require('../controllers/messageController');

const router = express.Router();

router.use(authenticate);

router.get('/:userId', getChatHistory);

module.exports = router;
