const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getExpense,  getExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
} = require('../controllers/expenseController');

router.get('/:id', protect, getExpense);
router.get('/', protect, getExpenses);
router.post('/', protect, createExpense);
router.put('/:id', protect, updateExpense);
router.delete('/:id', protect, deleteExpense);

module.exports = router;
