import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: false, // Port 587 usually uses STARTTLS, not immediate TLS
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendWelcomeEmail({ email, userName }) {
  const info = await transporter.sendMail({
    from: process.env.SMTP_USER,
    to: email,
    subject: 'Welcome to ChatHub!',
    text: `Hi ${userName}, welcome to ChatHub!`,
  });

  return info;
}
export async function sendOtpEmail({ email, userName, otp }) {
  const info = await transporter.sendMail({
    from: process.env.SMTP_USER,
    to: email,
    subject: 'ChatHub Password Reset Code',
    text: `Hi ${userName},\n\nYour password reset code is: ${otp}\n\nThis code expires 5 minutes after it was requested. Only the most recent code works.\n\nIf you did not request this, please ignore this email.`,
  });

  return info;
}