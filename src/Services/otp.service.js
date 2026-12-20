import 'dotenv/config';
import crypto from 'crypto';
import redis from '../../Config/redis.js';

const OTP_TTL_SECONDS = 5 * 60; // 5 minutes
const MAX_ATTEMPTS = 3;

const otpKey = (email) => `otp:reset:${email.toLowerCase()}`;


// Helper to hash the OTP
const hmacSecret = process.env.OTP_HMAC_SECRET;

// We generated 32 random bytes and saved them as 64 hexadecimal characters.
if (!hmacSecret || !/^[0-9a-fA-F]{64}$/.test(hmacSecret)) {
  throw new Error('OTP_HMAC_SECRET must be 64 hexadecimal characters');
}

const hashOTP = (otp) => {
  return crypto
    .createHmac('sha256', Buffer.from(hmacSecret, 'hex'))
    .update(otp)
    .digest('hex');
};

const generateScript = `
  redis.call('DEL', KEYS[1])
  redis.call('HSET', KEYS[1],
    'verifier', ARGV[1],
    'attempts', '0',
    'requestId', ARGV[3])
  redis.call('EXPIRE', KEYS[1], ARGV[2])
  return 1
`;
const verifyScript = `
  local keyType = redis.call('TYPE', KEYS[1]).ok

  -- Missing record or old string-format record
  if keyType ~= 'hash' then
    return 0
  end

  local storedVerifier = redis.call('HGET', KEYS[1], 'verifier')

  if not storedVerifier then
    return 0
  end

  -- Correct OTP: consume the record
  if storedVerifier == ARGV[1] then
    redis.call('DEL', KEYS[1])
    return 1
  end

  -- Wrong OTP: count the failure
  local attempts = redis.call('HINCRBY', KEYS[1], 'attempts', 1)

  if attempts >= tonumber(ARGV[2]) then
    redis.call('DEL', KEYS[1])
    return -1
  end

  return 0
`;

// Generate a 6-digit OTP and save its verifier to Redis

export async function generateAndSaveOTP(email) {
  const otp = crypto.randomInt(100000, 1000000).toString();
  const verifier = hashOTP(otp);
  const requestId = crypto.randomUUID();

  await redis.eval(
    generateScript,
    1,
    otpKey(email),
    verifier,
    OTP_TTL_SECONDS,
    requestId
  );

  // The controller needs the raw OTP for the email, and the ID for the job.
  return { otp, requestId };
}
// Verify the OTP
export async function verifyOTP(email, inputOTP) {
  const inputVerifier = hashOTP(inputOTP);

  const result = await redis.eval(
    verifyScript,
    1,
    otpKey(email),
    inputVerifier,
    MAX_ATTEMPTS
  );

  if (result === 1) {
    return { valid: true };
  }

  if (result === -1) {
    return { valid: false, reason: 'too_many_attempts' };
  }

  return { valid: false, reason: 'invalid' };
}