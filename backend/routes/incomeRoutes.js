const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getIncome } = require('../controllers/incomeController');

router.get('/', protect, getIncome);
const retired = (_req, res) => res.status(410).json({ message: 'Monthly income has been replaced by individual income entries. Please update FinKart.', code: 'UPGRADE_REQUIRED' });
router.post('/', protect, retired);
router.put('/:id', protect, retired);

module.exports = router;
