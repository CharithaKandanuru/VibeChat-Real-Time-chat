const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getCallHistory, clearCallHistory } = require('../controllers/callController');

const router = express.Router();

router.use(authenticate);

router.get('/', getCallHistory);
router.delete('/', clearCallHistory);

module.exports = router;
