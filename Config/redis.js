import Redis from 'ioredis';
const isTest = process.env.NODE_ENV === 'test';
const redis = new Redis(
    process.env.REDIS_URL || 'redis://redis:6379', {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: isTest,
     lazyConnect: isTest, // in tests: don't open a socket just by importing the app
  retryStrategy(times) {
    if (isTest) return null; // in tests: stop retrying after one failure
    return Math.min(times * 200, 2000);
  },
}
);

redis.on('connect', () => {
  if (!isTest) {
    console.log('Redis connected');
  }
});
redis.on('ready', async () => {
  if(isTest) return;
  try {
    const pong = await redis.ping();
    console.log(`Redis PING: ${pong}`);
  } catch (error) {
    console.error('Redis PING failed:', error.message);
  }
});
redis.on('error', (error) => {
  console.error('Redis error:', error.message);
});

export default redis;