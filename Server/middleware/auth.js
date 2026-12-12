const jwt = require('jsonwebtoken');
const { config } = require('../config');
const { getDb } = require('../db/db');
const { unauthorized, forbidden } = require('../utils/http');

function signToken(user) {
  return jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

async function userFromToken(token) {
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const db = getDb();
    const user = await db.get('SELECT id, username, display_name, role FROM users WHERE id = ?', [payload.sub]);
    if (!user) return null;
    const ban = await db.get('SELECT 1 FROM global_bans WHERE user_id = ?', [user.id]);
    user.is_globally_banned = !!ban;
    return user;
  } catch {
    return null;
  }
}

async function optionalAuth(req, _res, next) {
  try {
    const token = req.cookies ? req.cookies[config.cookieName] : null;
    req.user = token ? await userFromToken(token) : null;
    next();
  } catch (err) { next(err); }
}

const BANNED_ALLOWED_PATHS = ['/auth/me', '/auth/logout', '/appeals', '/health'];

async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies ? req.cookies[config.cookieName] : null;
    req.user = token ? await userFromToken(token) : null;
    if (!req.user) return next(unauthorized());

    if (req.user.is_globally_banned) {
      const allowed = BANNED_ALLOWED_PATHS.some(p => req.path === p || req.path.startsWith(p + '/'));
      if (!allowed) {
        return next(forbidden('Вы забанены на платформе. Подайте апелляцию через /appeals.'));
      }
    }
    next();
  } catch (err) { next(err); }
}

const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden());
  next();
};

module.exports = { signToken, userFromToken, optionalAuth, requireAuth, requireRole };