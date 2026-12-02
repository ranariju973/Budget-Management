const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getSummary, getMonthlyTotals } = require('../controllers/summaryController');

router.get('/', protect, getSummary);
router.get('/months', protect, getMonthlyTotals);

module.exports = router;
