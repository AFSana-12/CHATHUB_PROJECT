import 'dotenv/config';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/User.model.js';

const user = { userName: 'Test User', email: 'test@example.com', password: '123456' };
const clearDB = async () => {
  const collections = mongoose.connection.collections;
  for (const name in collections) {
    await collections[name].deleteMany({});
  }
};
beforeAll(async () => {
  if (process.env.MONGO_TEST_URI === process.env.MONGO_URI) {
    throw new Error('MONGO_TEST_URI must be different from MONGO_URI');
  }
  await mongoose.connect(process.env.MONGO_TEST_URI);
  await clearDB();
});

afterAll(async () => {
  await clearDB();
  await mongoose.connection.close();
});

describe('POST /register', () => {
  it('registers a user, sets cookie, hides password', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(user);

    expect(res.statusCode).toBe(201);
    expect(res.body.user.email).toBe(user.email);
    expect(res.body.user.password).toBeUndefined();
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
  });
  it('keeps the password valid after a profile update', async () => {
    const uniqueId = new mongoose.Types.ObjectId();

  const user = await User.create({
    userName: 'Test User',
    email: `update-${uniqueId}@example.com`,
    password: '123456'
  });


  user.avatar = 'https://example.com/avatar.png';
  await user.save();

  const saved = await User.findById(user._id);

  expect(await saved.comparePassword('123456')).toBe(true);
});

  it('stores the password hashed, not plain', async () => {
    const saved = await User.findOne({ email: user.email }).select('+password');
    expect(saved.password).not.toBe(user.password);
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'a@b.com' });
    expect(res.statusCode).toBe(400);
  });

  it('returns 400 for duplicate email', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(user);
    expect(res.statusCode).toBe(400);
  });
});

describe('POST /login', () => {
  it('logs in with correct credentials', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });

    expect(res.statusCode).toBe(200);
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: user.email });
    expect(res.statusCode).toBe(400);
  });

  it('returns 401 for wrong password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'wrongpass' });
    expect(res.statusCode).toBe(401);
  });

  it('gives the same message for unknown email and wrong password', async () => {
    const wrongPass = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'wrongpass' });
    const noUser = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: '123456' });

    expect(noUser.statusCode).toBe(401);
    expect(noUser.body.message).toBe(wrongPass.body.message);
  });
});

describe('GET /logout and protected route', () => {
  it('clears the cookie on logout', async () => {
    const res = await request(app).get('/api/v1/auth/logout');
    expect(res.statusCode).toBe(200);
    expect(res.headers['set-cookie'][0]).toContain('token=none');
  });

  it('blocks /profile without cookie', async () => {
    const res = await request(app).get('/api/v1/auth/profile');
    expect(res.statusCode).toBe(401);
  });
  it('keeps the password valid after a profile update', async () => {
  const user = await User.create({
    userName: 'Test User',
    email: 'update1@example.com',
    password: '123456'
  });

  user.avatar = 'https://example.com/avatar.png';
  await user.save();

  const saved = await User.findById(user._id);

  expect(await saved.comparePassword('123456')).toBe(true);
});

  it('allows /profile after login', async () => {
    const agent = request.agent(app);
    
    // 1. Save the result of the login request
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: user.email,
      password: user.password,
    });

    console.log('=== DEBUG LOGIN ===');
    console.log('Status:', loginRes.statusCode);
    console.log('Body:', loginRes.body);

    // 2. Now test the profile
    const res = await agent.get('/api/v1/auth/profile');
    expect(res.statusCode).toBe(200);
    expect(res.body.user.email).toBe(user.email);
  });
});