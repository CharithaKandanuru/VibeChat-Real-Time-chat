const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getPrivacySettings, updatePrivacySettingsHandler } = require('../controllers/privacyController');

const router = express.Router();

router.use(authenticate);

router.get('/', getPrivacySettings);
router.put('/', updatePrivacySettingsHandler);

module.exports = router;
