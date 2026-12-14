import redis from '../../Config/redis.js';

// Atomic: increment once, set expiry only on the first request of the window.
const incrementScript = `
  local current = redis.call('INCR', KEYS[1])
  if current == 1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
  end
  return current
`;

export function rateLimit({ keyPrefix, limit, windowSeconds }) {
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
      // FAIL-OPEN: a Redis problem must not lock users out of ChatHub.
      console.error(`Rate limit error [${keyPrefix}]:`, error.message);
      return next();
    }
  };
}

export const loginRateLimiter = rateLimit({
  keyPrefix: 'login',
  limit: 5,
  windowSeconds: 60,
});