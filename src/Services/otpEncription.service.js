import 'dotenv/config';
import crypto from 'crypto';

const keyHex = process.env.OTP_ENCRYPTION_KEY;

if (!keyHex || !/^[0-9a-fA-F]{64}$/.test(keyHex)) {
  throw new Error('OTP_ENCRYPTION_KEY must be 64 hexadecimal characters');
}

const key = Buffer.from(keyHex, 'hex');

export function encryptOTP(otp) {
  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
    throw new Error('OTP must be a six-digit string');
  }

  // A fresh random 12-byte nonce for each encryption.
  const nonce = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);

  const ciphertext = Buffer.concat([
    cipher.update(otp, 'utf8'),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return {
    ciphertext: ciphertext.toString('hex'),
    nonce: nonce.toString('hex'),
    tag: tag.toString('hex'),
  };
}

export function decryptOTP(payload) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.ciphertext !== 'string' ||
    !/^[0-9a-fA-F]{12}$/.test(payload.ciphertext) ||
    typeof payload.nonce !== 'string' ||
    !/^[0-9a-fA-F]{24}$/.test(payload.nonce) ||
    typeof payload.tag !== 'string' ||
    !/^[0-9a-fA-F]{32}$/.test(payload.tag)
  ) {
    throw new Error('Invalid encrypted OTP payload');
  }

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(payload.nonce, 'hex')
  );

  decipher.setAuthTag(Buffer.from(payload.tag, 'hex'));

  // final() throws if authentication fails, such as when data was changed.
  const otp = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'hex')),
    decipher.final(),
  ]).toString('utf8');

  if (!/^\d{6}$/.test(otp)) {
    throw new Error('Decrypted OTP has an invalid format');
  }

  return otp;
}