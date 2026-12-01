const router = require('express').Router();
const { protect } = require('../middleware/auth');
const controller = require('../controllers/transactionController');
router.use(protect);
router.get('/', controller.history);
module.exports = router;
