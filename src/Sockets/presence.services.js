import redis from '../../Config/redis.js';

export const PRESENCE_TTL_SECONDS = 60;
export const PRESENCE_HEARTBEAT_MS = 20_000;

const presenceKey = (userId) => `presence:user:${userId}`;

// Add or refresh one socket with its own expiry time.
const refreshScript = `
  local now = tonumber(redis.call('TIME')[1])
  local expiresAt = now + tonumber(ARGV[2])

  redis.call('ZADD', KEYS[1], expiresAt, ARGV[1])
  redis.call('EXPIRE', KEYS[1], ARGV[2])

  return expiresAt
`;

// Remove expired sockets and return the number still active.
const countScript = `
  local now = tonumber(redis.call('TIME')[1])

  redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)
  return redis.call('ZCARD', KEYS[1])
`;

export async function refreshPresence(userId, socketId) {
  return redis.eval(
    refreshScript,
    1,
    presenceKey(userId),
    socketId,
    PRESENCE_TTL_SECONDS
  );
}

export async function removePresence(userId, socketId) {
  return redis.zrem(presenceKey(userId), socketId);
}

export async function isUserOnline(userId) {
  const activeSockets = await redis.eval(countScript, 1, presenceKey(userId));
  return activeSockets > 0;
}

export async function filterOnlineUsers(userIds) {
  const results = await Promise.all(userIds.map((id) => isUserOnline(id)));
  return userIds.filter((_, index) => results[index]);
}