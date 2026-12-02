const { summaryData, monthlyTotals } = require('../services/financeData');
const { handleError } = require('../utils/errorHandler');
exports.getSummary = async (req, res) => {
  try { const data = await summaryData(req.user.id, req.query.month, req.query.year); res.json({ ...data.summary, dailyActivity: data.dailyActivity }); }
  catch (e) { handleError(res, e, 'Summary'); }
};

exports.getMonthlyTotals = async (req, res) => {
  try { res.json(await monthlyTotals(req.user.id)); }
  catch (e) { handleError(res, e, 'Monthly totals'); }
};
