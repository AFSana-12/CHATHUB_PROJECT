import {encryptOTP} from '../Services/otpEncription.service.js';
import { Queue } from "bullmq";
import Redis from 'ioredis';
let emailQueue;
export function getEmailQueue() {
    if (!emailQueue) {
        const redisUrl = process.env.REDIS_URL || 'redis://redis:6379';
        const connection = new Redis(redisUrl, {


            // Producer should fail in a reasonable time if Redis is down.
            maxRetriesPerRequest: 1,
            enableOfflineQueue: false,

        });

        connection.on('error', (error) => {
            console.error('Email queue error:', error.message);
        });
        emailQueue = new Queue('email', { connection });
    }
    return emailQueue;
}

export async function queueWelcomeEmail({ userId, email, userName }) {
  // Skip queue entirely during Jest tests
  if (process.env.NODE_ENV === 'test') return false;

  try {
    return await getEmailQueue().add(
      'welcome-email',
      { userId, email, userName },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 500 },
      }
    );
  } catch (error) {
    // FAIL-OPEN: If Redis is down, the user should still register!
    console.error('Failed to queue welcome email:', error.message);
    return false;
  }
}

export async function queuePasswordResetEmail({
  userId,
  email,
  userName,
  otp,
}) {
  if (process.env.NODE_ENV === 'test') return false;

  try {
    const encryptedOtp = encryptOTP(otp);

    return await getEmailQueue().add(
      'otp-email',
      { userId, email, userName, encryptedOtp },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 500 },
      }
    );
  } catch (error) {
    console.error('Failed to queue OTP email:', error.message);
    return false;
  }
}
