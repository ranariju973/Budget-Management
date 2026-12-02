const router = require('express').Router();
const { protect } = require('../middleware/auth');
const { createSupabaseCRUD } = require('../utils/supabaseCrudFactory');
const c = createSupabaseCRUD('income_entries', 'Income', { fields: ['title', 'amount', 'date', 'category'], requiredFields: ['title', 'amount', 'date'] });
router.use(protect);
router.get('/:id', c.getOne); router.get('/', c.getAll); router.post('/', c.create); router.put('/:id', c.update); router.delete('/:id', c.remove);
module.exports = router;
