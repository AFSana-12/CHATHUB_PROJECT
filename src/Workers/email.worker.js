import 'dotenv/config';

import { Worker } from 'bullmq';
import {decryptOTP} from '../Services/otpEncription.service.js';
import Redis from 'ioredis';
import {createEmailProcessor} from '../Workers/email.processor.js'
import { sendWelcomeEmail,sendOtpEmail } from '../Services/mail.service.js';

const redisUrl = process.env.REDIS_URL || 'redis://redis:6379';

// BullMQ WORKERS require maxRetriesPerRequest: null because they use
// blocking commands that intentionally wait for new jobs.
const connection = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
});

const processor = createEmailProcessor({ sendWelcomeEmail, sendOtpEmail });

export const emailWorker = new Worker('email', processor, { connection });

emailWorker.on('completed', (job) => {
  console.log(`Job ${job.id} completed successfully.`);
});

emailWorker.on('failed', (job, error) => {
  console.error(`Job ${job.id} failed:`, error.message);
});

console.log('Email worker is listening for jobs...');