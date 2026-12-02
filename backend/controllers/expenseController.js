const { createSupabaseCRUD } = require('../utils/supabaseCrudFactory');

/**
 * Expense CRUD — generated via factory pattern for Supabase
 */
const { getAll, getOne, create, update, remove } = createSupabaseCRUD('expenses', 'Expense', {
  fields: ['title', 'amount', 'date', 'category'],
  requiredFields: ['title', 'amount', 'date'],
  fieldMap: {},
});

module.exports = {
  getExpense: getOne,
  getExpenses: getAll,
  createExpense: create,
  updateExpense: update,
  deleteExpense: remove,
};
