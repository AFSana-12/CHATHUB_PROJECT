import { jest } from '@jest/globals';

const findOne = jest.fn();
const generateAndSaveOTP = jest.fn();
const queuePasswordResetEmail = jest.fn();
const verifyOTP = jest.fn();
const create = jest.fn();
jest.unstable_mockModule('../src/models/User.model.js', () => ({
  default: { findOne, create },
}));

jest.unstable_mockModule('../src/Services/otp.service.js', () => ({
  generateAndSaveOTP,
  verifyOTP,
}));

jest.unstable_mockModule('../src/queues/email.queue.js', () => ({
  queuePasswordResetEmail,
  queueWelcomeEmail: jest.fn(),
}));

const { forgotPassword, resetPassword,loginUser,registerUser } = await import('../src/Controller/auth.controller.js');

test('returns a neutral response when queueing is not confirmed', async () => {
  findOne.mockResolvedValue({
    _id: 'test-user-id',
    email: 'test@example.com',
    userName: 'Test User',
  });
  generateAndSaveOTP.mockResolvedValue({
    otp: '123456',
    requestId: 'test-request-id',
  });
  queuePasswordResetEmail.mockResolvedValue(false);

  const req = { body: { email: 'test@example.com' } };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});

  try {
    await forgotPassword(req, res);

    expect(queuePasswordResetEmail).toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      'Password reset email was not confirmed as queued.'
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'If an account exists, reset instructions may be sent.',
    });
  } finally {
    log.mockRestore();
  }
});
test('returns the same response for an unknown email without creating an OTP', async () => {
  findOne.mockReset();
  generateAndSaveOTP.mockReset();
  queuePasswordResetEmail.mockReset();

  findOne.mockResolvedValue(null);

  const req = { body: { email: 'missing@example.com' } };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };

  await forgotPassword(req, res);

  expect(generateAndSaveOTP).not.toHaveBeenCalled();
  expect(queuePasswordResetEmail).not.toHaveBeenCalled();
  expect(res.status).toHaveBeenCalledWith(200);
  expect(res.json).toHaveBeenCalledWith({
    success: true,
    message: 'If an account exists, reset instructions may be sent.',
  });
});
test('normalizes the email before looking up the user', async () => {
  findOne.mockReset();
  findOne.mockResolvedValue(null);

  const req = { body: { email: '  Test@Example.com  ' } };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };

  await forgotPassword(req, res);

  expect(findOne).toHaveBeenCalledWith({ email: 'test@example.com' });
  expect(res.status).toHaveBeenCalledWith(200);
});
test('rejects a non-string email before looking up the user', async () => {
  findOne.mockReset();

  const req = { body: { email: { value: 'test@example.com' } } };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };

  await forgotPassword(req, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(findOne).not.toHaveBeenCalled();
});

test('rejects a non-string password before verifying the OTP', async () => {
  verifyOTP.mockReset();

  const req = {
    body: {
      email: 'test@example.com',
      otp: '123456',
      newPassword: 123456,
    },
  };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };

  await resetPassword(req, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(verifyOTP).not.toHaveBeenCalled();
});
test('normalizes the email before verifying the OTP', async () => {
  verifyOTP.mockReset();
  verifyOTP.mockResolvedValue({ valid: false, reason: 'invalid' });

  const req = {
    body: {
      email: '  Test@Example.com  ',
      otp: '123456',
      newPassword: 'test-password',
    },
  };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };

  await resetPassword(req, res);

  expect(verifyOTP).toHaveBeenCalledWith('test@example.com', '123456');
  expect(res.status).toHaveBeenCalledWith(400);
});

test('rejects login with a non-string password before looking up the user', async () => {
  findOne.mockReset();

  const req = { body: { email: 'test@example.com', password: 123456 } };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };

  await loginUser(req, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(findOne).not.toHaveBeenCalled();
});test('registers with a normalized email and trimmed username', async () => {
  findOne.mockReset();
  create.mockReset();
  findOne.mockResolvedValue(null);
  create.mockResolvedValue({
    _id: 'new-user-id',
    email: 'test@example.com',
    userName: 'Test User',
  });

  const req = {
    body: {
      userName: '  Test User  ',
      email: '  Test@Example.com  ',
      password: 'test-password',
    },
  };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    cookie: jest.fn().mockReturnThis(),
  };

  await registerUser(req, res);

  expect(findOne).toHaveBeenCalledWith({ email: 'test@example.com' });
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({ email: 'test@example.com', userName: 'Test User' })
  );
  expect(res.status).toHaveBeenCalledWith(201);
});
test('returns 409 when a duplicate email race happens during registration', async () => {
  findOne.mockReset();
  create.mockReset();
  findOne.mockResolvedValue(null);
  const duplicateError = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
  create.mockRejectedValue(duplicateError);

  const req = {
    body: {
      userName: 'Test User',
      email: 'test@example.com',
      password: 'test-password',
    },
  };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };

  await registerUser(req, res);

  expect(res.status).toHaveBeenCalledWith(409);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ success: false, message: 'User already exists' })
  );
});