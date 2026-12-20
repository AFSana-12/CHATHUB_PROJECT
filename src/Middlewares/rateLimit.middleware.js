import redis from '../../Config/redis.js';
import crypto from 'crypto';
// Atomic: increment once, set expiry only on the first request of the window.
const incrementScript = `
  local current = redis.call('INCR', KEYS[1])
  if current == 1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
  end
  return current
`;

export function rateLimit({ keyPrefix, limit, windowSeconds, failClosed = false }) {
  return async function rateLimitMiddleware(req, res, next) {
      if (process.env.NODE_ENV === 'test') {
      return next();
    }
    // Behind a reverse proxy this needs `app.set('trust proxy', ...)`.
    const identifier = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `ratelimit:${keyPrefix}:${identifier}`;

    try {
      const count = await redis.eval(incrementScript, 1, key, windowSeconds);

      if (count > limit) {
        const ttl = await redis.ttl(key);
        res.set('Retry-After', String(Math.max(ttl, 1)));
        return res.status(429).json({
          success: false,
          message: 'Too many requests. Please try again later.',
        });
      }

      return next();
    } catch (error) {
      console.error(`Rate limit error [${keyPrefix}]:`, error.message);
      if (failClosed) {
        return res.status(503).json({
          success: false,
          message: 'This action is temporarily unavailable. Please try again later.',
        });
      }
      return next();
    }
  };
}

export const loginRateLimiter = rateLimit({
  keyPrefix: 'login',
  limit: 5,
  windowSeconds: 60,
});

function opaqueAccountId(email) {
  const secret = process.env.RATE_LIMIT_HMAC_SECRET;
  if (!secret || !/^[0-9a-fA-F]{64}$/.test(secret)) {
    throw new Error('RATE_LIMIT_HMAC_SECRET is missing or invalid');
  }

  const normalized = email.trim().toLowerCase();
  return crypto.createHmac('sha256', secret).update(normalized).digest('hex');
}

export function accountRateLimit({ keyPrefix, limit, windowSeconds }) {
  return async function accountRateLimitMiddleware(req, res, next) {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }

    const email = req.body?.email;
    if (typeof email !== 'string' || email.trim() === '') {
      return next();
    }


    try {
          const key = `ratelimit:${keyPrefix}:account:${opaqueAccountId(email)}`;

      const count = await redis.eval(incrementScript, 1, key, windowSeconds);
      if (count > limit) {
        const ttl = await redis.ttl(key);
        res.set('Retry-After', String(Math.max(ttl, 1)));
        return res.status(429).json({
          success: false,
          message: 'Too many requests. Please try again later.',
        });
      }
      return next();
    } catch (error) {
      console.error(`Account rate limit error [${keyPrefix}]:`, error.message);
      return res.status(503).json({
        success: false,
        message: 'This action is temporarily unavailable. Please try again later.',
      });
    }
  };
}