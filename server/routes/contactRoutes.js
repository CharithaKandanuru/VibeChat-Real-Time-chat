const express = require('express');
const { authenticate } = require('../middleware/auth');
const {
  sendContactRequest,
  listContactRequests,
  acceptContactRequest,
  rejectContactRequest,
  listContacts,
  removeContact,
  blockUser,
  unblockUser,
  listBlocked,
  syncDeviceContacts,
  addDirectContact,
} = require('../controllers/contactController');

const router = express.Router();

router.use(authenticate);

router.post('/sync', syncDeviceContacts);
router.post('/direct', addDirectContact);

router.get('/blocked', listBlocked);
router.get('/requests', listContactRequests);
router.post('/requests', sendContactRequest);
router.post('/requests/:requestId/accept', acceptContactRequest);
router.post('/requests/:requestId/reject', rejectContactRequest);
router.get('/', listContacts);
router.delete('/:userId/block', unblockUser);
router.post('/:userId/block', blockUser);
router.delete('/:userId', removeContact);

module.exports = router;
