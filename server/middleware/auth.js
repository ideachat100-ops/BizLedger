const jwt = require('jsonwebtoken');
const { db, sanitizeUser } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'bizledger-super-secret-change-in-production-2026';

function signToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '30d' });
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId);
    if (!user) {
      return res.status(401).json({ error: 'User account not found' });
    }
    req.user = sanitizeUser(user);
    req.rawUser = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

function requireActiveSubscription(req, res, next) {
  if (!req.user || req.user.subscription_status !== 'active') {
    return res.status(402).json({
      code: 'SUBSCRIPTION_REQUIRED',
      error: 'An active subscription is required to add new records. Please manage your subscription in Settings.'
    });
  }
  next();
}

module.exports = {
  JWT_SECRET,
  signToken,
  authenticate,
  requireActiveSubscription
};
