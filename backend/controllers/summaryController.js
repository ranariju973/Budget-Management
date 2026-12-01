const { dashboardData } = require('../services/financeData');
const { handleError } = require('../utils/errorHandler');
exports.getSummary = async (req, res) => {
  try { const data = await dashboardData(req.user.id, req.query.month, req.query.year); res.json({ ...data.summary, dailyActivity: data.dailyActivity }); }
  catch (e) { handleError(res, e, 'Summary'); }
};
