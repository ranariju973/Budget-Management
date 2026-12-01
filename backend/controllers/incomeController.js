const { supabaseAdmin } = require('../config/supabase');
const { handleError } = require('../utils/errorHandler');
const { mapToApi } = require('../utils/supabaseCrudFactory');

/**
 * @desc    Get income for user (filter by month/year)
 * @route   GET /api/income
 * @access  Private
 */
const getIncome = async (req, res) => {
  try {
    const { month, year } = req.query;
    
    let query = supabaseAdmin
      .from('incomes')
      .select('*')
      .eq('user_id', req.user.id)
      .order('year', { ascending: false })
      .order('month', { ascending: false });

    if (month) query = query.eq('month', parseInt(month));
    if (year) query = query.eq('year', parseInt(year));

    const { data, error } = await query;

    if (error) throw error;

    const mapped = data.map((row) => mapToApi(row));
    res.json(mapped);
  } catch (error) {
    handleError(res, error, 'Income');
  }
};

module.exports = { getIncome };
