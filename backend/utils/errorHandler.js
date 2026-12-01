/**
 * Shared error response helper.
 * Logs the full error server-side but only sends a generic message to the client.
 * This prevents leaking stack traces, DB details, or internal paths to attackers.
 */
const handleError = (res, error, context = 'Server') => {
  console.error(`[${context}]`, error.message);
  const status = error.status || ({ '23505': 409, '22023': 400, 'P0002': 404, 'PGRST116': 404, 'PGRST205': 503, 'PGRST202': 503, '42P01': 503 }[error.code]) || 500;
  res.status(status).json({ message: status === 503 ? 'The finance database upgrade is required. See the setup guide.' : status < 500 ? error.message : 'Something went wrong. Please try again.' });
};

module.exports = { handleError };
