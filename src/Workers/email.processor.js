import { decryptOTP } from '../Services/otpEncription.service.js';

// The email-sending functions are passed in, so tests can use fake ones.
export function createEmailProcessor({ sendWelcomeEmail, sendOtpEmail }) {
  return async function processEmailJob(job) {
    if (job.name === 'welcome-email') {
      const { email, userName } = job.data;
      await sendWelcomeEmail({ email, userName });
      return { sent: true };
    }

    if (job.name === 'otp-email') {
      const { email, userName, encryptedOtp } = job.data;

      // Throws if the payload is missing, altered, or uses a different key.
      // In that case the line below never runs, so no email is sent.
      const otp = decryptOTP(encryptedOtp);

      await sendOtpEmail({ email, userName, otp });
      return { sent: true };
    }

    throw new Error(`Unknown job type: ${job.name}`);
  };
}