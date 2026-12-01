const rateLimit = require('express-rate-limit');

/**
 * General API rate limiter
 * Allow both clients to refresh every 30 seconds, plus normal interaction.
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again later.' },
});

/**
 * Strict rate limiter for auth endpoints (login/signup)
 * 10 attempts per 15 minutes per IP — prevents brute force
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts, please try again after 15 minutes.' },
});

module.exports = { apiLimiter, authLimiter };
