const jwt = require('jsonwebtoken');
const { UUID } = require('../utils/finance');
const { supabaseAdmin } = require('../config/supabase');

/**
 * JWT Authentication Middleware (Supabase version)
 * Extracts token from Authorization header, verifies it,
 * and attaches user to request object.
 */
const protect = async (req, res, next) => {
  const authorization = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(req.headers.authorization || '');

  if (!authorization) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const decoded = jwt.verify(authorization[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof decoded.id !== 'string' || !UUID.test(decoded.id) || !Number.isFinite(decoded.exp)) {
      return res.status(401).json({ message: 'Invalid session' });
    }

    // Fetch user from Supabase
    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select('id, name, email, google_id, push_subscriptions, created_at')
      .eq('id', decoded.id)
      .single();

    if (error && error.code !== 'PGRST116') {
      return res.status(503).json({ message: 'Account verification is temporarily unavailable' });
    }
    if (!user) {
      return res.status(401).json({ message: 'User not found' });
    }

    // Map to API format for compatibility
    req.user = {
      _id: user.id,
      id: user.id,
      name: user.name,
      email: user.email,
      googleId: user.google_id,
      pushSubscriptions: user.push_subscriptions || [],
      createdAt: user.created_at,
    };

    return next();
  } catch {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

module.exports = { protect };
