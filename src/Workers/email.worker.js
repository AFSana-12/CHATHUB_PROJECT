import 'dotenv/config';
import { Worker } from 'bullmq';
import Redis from 'ioredis';
import { sendWelcomeEmail,sendOtpEmail } from '../Services/mail.service.js';

const redisUrl = process.env.REDIS_URL || 'redis://redis:6379';

// BullMQ WORKERS require maxRetriesPerRequest: null because they use
// blocking commands that intentionally wait for new jobs.
const connection = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
});

export const emailWorker = new Worker(
  'email',
  async (job) => {
    if (job.name === 'welcome-email') {
      const { email, userName } = job.data;
      
      await sendWelcomeEmail({ email, userName });
      
      return { sent: true };
    }
      // 3. Handle OTP Email
    if (job.name === 'otp-email') {
      const { email, userName, otp } = job.data;
      await sendOtpEmail({ email, userName, otp });
      return { sent: true };
    }
    
    throw new Error(`Unknown job type: ${job.name}`);
  },
  { connection }
);

emailWorker.on('completed', (job) => {
  console.log(`Job ${job.id} completed successfully.`);
});

emailWorker.on('failed', (job, error) => {
  console.error(`Job ${job.id} failed:`, error.message);
});

console.log('Email worker is listening for jobs...');