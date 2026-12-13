const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ─── Bounded in-memory user cache (60 s TTL) ─────────────────────
// Eliminates one DB round-trip on every protected request.
const userCache = new Map(); // id -> { user, expiresAt }
const USER_CACHE_TTL = 60 * 1000; // 60 seconds
const USER_CACHE_MAX = 500;

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || typeof secret !== 'string' || secret.trim() === '' || secret === 'secret') {
    throw new Error('JWT_SECRET environment variable must be configured with a strong non-default secret');
  }
  return secret;
};

const getCachedUser = (id) => {
  const entry = userCache.get(id);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    userCache.delete(id);
    return null;
  }
  return entry.user;
};

const setCachedUser = (id, user) => {
  if (userCache.size >= USER_CACHE_MAX) {
    const now = Date.now();
    for (const [k, v] of userCache.entries()) {
      if (now > v.expiresAt) userCache.delete(k);
    }
    if (userCache.size >= USER_CACHE_MAX) {
      const oldestKey = userCache.keys().next().value;
      if (oldestKey !== undefined) userCache.delete(oldestKey);
    }
  }
  userCache.set(id, { user, expiresAt: Date.now() + USER_CACHE_TTL });
};

// Call this when an admin toggles a user's active status or credentials change,
// so the next request re-reads the updated record from the DB.
const invalidateUserCache = (id) => userCache.delete(String(id));

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, getJwtSecret());

      const id = String(decoded.id);
      let user = getCachedUser(id);

      if (!user) {
        // .lean() returns a plain JS object — no Mongoose hydration cost
        user = await User.findById(id).select('-password').lean();
        if (user) setCachedUser(id, user);
      }

      if (!user) {
        return res.status(401).json({ message: 'User no longer exists' });
      }
      if (user.isActive === false) {
        return res.status(403).json({ message: 'Your account has been deactivated' });
      }
      if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
        return res.status(401).json({ message: 'Session expired. Please sign in again.' });
      }

      req.user = user;
      return next();
    } catch (error) {
      console.error('Auth verification error:', error.message);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  return res.status(401).json({ message: 'Not authorized, no token' });
};

const admin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ message: 'Not authorized as an admin' });
};

module.exports = { protect, admin, invalidateUserCache, getJwtSecret };
