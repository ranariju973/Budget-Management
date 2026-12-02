const { supabaseAdmin } = require('../config/supabase');
const { createSupabaseCRUD, mapToApi } = require('../utils/supabaseCrudFactory');
const { handleError } = require('../utils/errorHandler');

/**
 * Borrow CRUD — generated via factory pattern for Supabase
 */
const { getAll, getOne, create, update, remove } = createSupabaseCRUD('borrows', 'Borrow record', {
  fields: ['personName', 'amount', 'date', 'reason', 'dueDate'],
  requiredFields: ['personName', 'amount', 'date'],
  fieldMap: { dueDate: 'due_date', personName: 'person_name', isPaid: 'is_paid', paidDate: 'paid_date' },
});

/**
 * @desc    Mark a borrow as paid — creates an expense and updates status
 * @route   PATCH /api/borrows/:id/mark-paid
 * @access  Private
 */
const markBorrowAsPaid = async (req, res) => {
  try {
    const { UUID, indiaDate } = require('../utils/finance');
    if (!UUID.test(req.params.id)) return res.status(400).json({ message: 'Invalid record ID' });
    const { data, error } = await supabaseAdmin.rpc('settle_financial_debt', { p_user: req.user.id, p_kind: 'borrow', p_id: req.params.id, p_date: indiaDate() });
    if (error) throw error;
    res.json(mapToApi(data, { dueDate: 'due_date', personName: 'person_name', isPaid: 'is_paid', paidDate: 'paid_date' }));
  } catch (error) { handleError(res, error, 'Debt settlement'); }
};

module.exports = {
  getBorrow: getOne,
  getBorrows: getAll,
  createBorrow: create,
  updateBorrow: update,
  deleteBorrow: remove,
  markBorrowAsPaid,
};
