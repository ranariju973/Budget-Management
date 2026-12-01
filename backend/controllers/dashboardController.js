const { dashboardData } = require('../services/financeData');
const { handleError } = require('../utils/errorHandler');
exports.getDashboardData = async (req, res) => {
  try { res.json(await dashboardData(req.user.id, req.query.month, req.query.year)); }
  catch (e) { handleError(res, e, 'Dashboard'); }
};
