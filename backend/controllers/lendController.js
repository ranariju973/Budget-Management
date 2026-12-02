const { supabaseAdmin } = require('../config/supabase');
const { createSupabaseCRUD, mapToApi } = require('../utils/supabaseCrudFactory');
const { handleError } = require('../utils/errorHandler');

/**
 * Lend CRUD — generated via factory pattern for Supabase
 */
const { getAll, getOne, create, update, remove } = createSupabaseCRUD('lends', 'Lend record', {
  fields: ['personName', 'amount', 'date', 'reason', 'dueDate'],
  requiredFields: ['personName', 'amount', 'date'],
  fieldMap: { dueDate: 'due_date', personName: 'person_name', isPaid: 'is_paid', paidDate: 'paid_date' },
});

/**
 * @desc    Mark a lend as paid — credits the amount back to balance
 * @route   PATCH /api/lends/:id/mark-paid
 * @access  Private
 */
const markLendAsPaid = async (req, res) => {
  try {
    const { UUID, indiaDate } = require('../utils/finance');
    if (!UUID.test(req.params.id)) return res.status(400).json({ message: 'Invalid record ID' });
    const { data, error } = await supabaseAdmin.rpc('settle_financial_debt', { p_user: req.user.id, p_kind: 'lend', p_id: req.params.id, p_date: indiaDate() });
    if (error) throw error;
    res.json(mapToApi(data, { dueDate: 'due_date', personName: 'person_name', isPaid: 'is_paid', paidDate: 'paid_date' }));
  } catch (error) { handleError(res, error, 'Debt settlement'); }
};

module.exports = {
  getLend: getOne,
  getLends: getAll,
  createLend: create,
  updateLend: update,
  deleteLend: remove,
  markLendAsPaid,
};
