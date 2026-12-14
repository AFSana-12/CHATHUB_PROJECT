import crypto from 'crypto';
import redis from '../../Config/redis.js';

const OTP_TTL_SECONDS = 5 * 60; // 5 minutes
const MAX_ATTEMPTS = 3;

const otpKey = (email) => `otp:reset:${email.toLowerCase()}`;
const attemptsKey = (email) => `otp:attempts:${email.toLowerCase()}`;

// Helper to hash the OTP
const hashOTP = (otp) => {
  return crypto.createHash('sha256').update(otp).digest('hex');
};

// Generate a 6-digit OTP and save its hash to Redis
export async function generateAndSaveOTP(email) {
  // 100000 to 999999 (6 digits)
  const otp = crypto.randomInt(100000, 1000000).toString();
  const hashedOTP = hashOTP(otp);

  // Save the hash with a 5-minute TTL
  await redis.set(otpKey(email), hashedOTP, 'EX', OTP_TTL_SECONDS);
  
  // Reset the failed attempts counter
  await redis.del(attemptsKey(email));

  // Return the RAW OTP so the controller can email it to the user
  return otp;
}

// Verify the OTP
export async function verifyOTP(email, inputOTP) {
  const key = otpKey(email);
  const attKey = attemptsKey(email);

  const storedHash = await redis.get(key);
  
  // 1. Is there an OTP? (It might have expired)
  if (!storedHash) {
    return { valid: false, reason: 'expired' };
  }

  // 2. Check failed attempts (prevent brute-force)
  const attempts = Number(await redis.get(attKey) || 0);
  if (attempts >= MAX_ATTEMPTS) {
    await redis.del(key); // Destroy OTP so they must request a new one
    return { valid: false, reason: 'too_many_attempts' };
  }

  // 3. Compare the hash of the input with the stored hash
  const inputHash = hashOTP(inputOTP);
  
  if (inputHash !== storedHash) {
    // Wrong OTP: increment attempts and set/refresh TTL
    const newAttempts = await redis.incr(attKey);
    if (newAttempts === 1) {
      await redis.expire(attKey, OTP_TTL_SECONDS);
    }
    return { valid: false, reason: 'invalid' };
  }

  // 4. Success! Delete OTP and attempts (Single use)
  await redis.del(key);
  await redis.del(attKey);
  
  return { valid: true };
}