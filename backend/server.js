const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const hpp = require('hpp');
const compression = require('compression');
const dotenv = require('dotenv');
const passport = require('passport');

// Load environment variables FIRST before any other imports that might need them
dotenv.config();

const { apiLimiter } = require('./middleware/rateLimiter');
const { sanitizeInput } = require('./middleware/sanitize');
const { initCronJobs } = require('./services/cronJobs');

// Initialize passport config AFTER dotenv.config()
require('./config/passport');

// Initialize Cron Jobs
initCronJobs();

const app = express();

// Initialize Passport
app.use(passport.initialize());

// Trust first proxy (Render, Heroku, etc.) so rate-limiter reads real client IP
app.set('trust proxy', 1);

// ─── Security Middleware ─────────────────────────────────────────────

// Helmet: sets secure HTTP headers (XSS filter, HSTS, no-sniff, etc.)
app.use(helmet());

// Gzip/Brotli compression — reduces JSON payload by ~70%
app.use(compression());

// CORS: restrict origins in production
const allowedOrigins = new Set([
  process.env.FRONTEND_URL,
  'https://finkert.vercel.app',
  ...(process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://localhost:5174').split(','),
].filter(Boolean).map(value => value.trim().replace(/\/$/, '')));

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, server-to-server)
    if (!origin) return callback(null, true);
    if (allowedOrigins.has(origin)) {
      callback(null, true);
    } else {
      callback(Object.assign(new Error('Origin is not allowed'), { status: 403 }));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400, // Cache preflight for 24 hours
}));


// Body parser with size limit
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

// Custom input sanitization (NoSQL injection + XSS + null bytes)
app.use(sanitizeInput);

// Prevent HTTP parameter pollution
app.use(hpp());

// Rate limiting — global
app.use('/api', apiLimiter);

// Do not let shared HTTP caches retain credentials or finance responses.
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});

// Disable X-Powered-By header (Helmet does this too, but belt & suspenders)
app.disable('x-powered-by');

// ─── API Routes ──────────────────────────────────────────────────────
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/income', require('./routes/incomeRoutes'));
app.use('/api/income-entries', require('./routes/incomeEntryRoutes'));
app.use('/api/transactions', require('./routes/transactionRoutes'));
app.use('/api/expenses', require('./routes/expenseRoutes'));
app.use('/api/borrows', require('./routes/borrowRoutes'));
app.use('/api/lends', require('./routes/lendRoutes'));
app.use('/api/summary', require('./routes/summaryRoutes'));
app.use('/api/budget-goals', require('./routes/budgetGoalRoutes'));
app.use('/api/search', require('./routes/searchRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/split-groups', require('./routes/splitGroupRoutes'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', capabilities: ['offline-mutations-v1'], timestamp: new Date().toISOString() });
});

// 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Global error handler — never leak stack traces in production
app.use((err, req, res, _next) => {
  console.error(err.stack);
  const status = err.status || 500;
  res.status(status).json({
    message: status === 500 ? 'Internal server error' : err.message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});


// Start server with graceful shutdown
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
  console.log('Database: Supabase (PostgreSQL)');
});

// Graceful shutdown
const gracefulShutdown = (signal) => {
  console.log(`${signal} received. Shutting down gracefully...`);
  server.close(() => {
    console.log('Server closed.');
    process.exit(0);
  });
  // Force kill after 10s if connections don't drain
  setTimeout(() => process.exit(1), 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
