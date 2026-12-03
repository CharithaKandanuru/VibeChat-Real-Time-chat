const express = require('express');
const { authenticate } = require('../middleware/auth');
const {
  getRecentChats,
  markConversationAsRead,
  deleteChat,
  deleteAllChats,
} = require('../controllers/chatsController');

const router = express.Router();

router.use(authenticate);

router.get('/', getRecentChats);
router.patch('/:userId/read', markConversationAsRead);
router.delete('/', deleteAllChats);
router.delete('/:userId', deleteChat);

module.exports = router;
