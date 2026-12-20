import 'dotenv/config';
import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/User.model.js';
import Message from "../src/models/message.model.js";
import Workspace from "../src/models/workspace.model.js";

jest.setTimeout(30000);
const clearDB = async () => {
  for (const name in mongoose.connection.collections) {
    await mongoose.connection.collections[name].deleteMany({});
  }
};

// register a user and return an agent that keeps the cookie
const makeAgent = async (userName, email) => {
  const agent = request.agent(app);
  await agent.post('/api/v1/auth/register').send({ userName, email, password: '123456' });
  const dbUser = await User.findOne({ email });
  return { agent, id: dbUser._id.toString() };
};


let owner, admin, member, outsider, workspaceId, channelId;

beforeAll(async () => {
  if (process.env.MONGO_TEST_URI === process.env.MONGO_URI) {
    throw new Error('MONGO_TEST_URI must be different from MONGO_URI');
  }
  await mongoose.connect(process.env.MONGO_TEST_URI);
  await clearDB();

  owner = await makeAgent('Owner', 'owner@test.com');
  admin = await makeAgent('Admin', 'admin@test.com');
  member = await makeAgent('Member', 'member@test.com');
  outsider = await makeAgent('Outsider', 'outsider@test.com'); // not part of the workspace

  // owner creates the workspace
  const ws = await owner.agent.post('/api/v1/workspaces').send({ name: 'Test Team' });
  console.log('create workspace:', ws.statusCode);
  expect(ws.statusCode).toBe(201);
  workspaceId = ws.body.workspace._id;

  // owner adds admin and member (responses are checked, so setup cannot fail silently)
  const addAdmin = await owner.agent
    .post(`/api/v1/workspaces/${workspaceId}/members`)
    .send({ userId: admin.id, role: 'admin' });
  console.log('add admin:', addAdmin.statusCode, addAdmin.body);
  expect(addAdmin.statusCode).toBe(200);

  const addMember = await owner.agent
    .post(`/api/v1/workspaces/${workspaceId}/members`)
    .send({ userId: member.id, role: 'member' });
  console.log('add member:', addMember.statusCode, addMember.body);
  expect(addMember.statusCode).toBe(200);

  // owner creates a channel (this block was commented out before)
  const ch = await owner.agent
    .post(`/api/v1/workspaces/${workspaceId}/channels`)
    .send({ name: 'general' });
  console.log('create channel:', ch.statusCode);
  expect(ch.statusCode).toBe(201);
  channelId = ch.body.channel._id;
});

afterAll(async () => {
  await clearDB();
  await mongoose.connection.close();
});

describe('RBAC: add member', () => {
  it('member gets 403', async () => {
    const res = await member.agent
      .post(`/api/v1/workspaces/${workspaceId}/members`)
      .send({ userId: outsider.id, role: 'member' });
    expect(res.statusCode).toBe(403);
  });

  it('non-member of workspace gets 403', async () => {
    const res = await outsider.agent
      .post(`/api/v1/workspaces/${workspaceId}/members`)
      .send({ userId: outsider.id, role: 'member' });
    expect(res.statusCode).toBe(403);
  });

  it('admin can add a member (200)', async () => {
    const res = await admin.agent
      .post(`/api/v1/workspaces/${workspaceId}/members`)
      .send({ userId: outsider.id, role: 'member' });
    expect(res.statusCode).toBe(200);
  });
});
describe('RBAC: admin role restriction', () => {
  it('only owner can assign admin role', async () => {
    const res = await admin.agent // admin yahan try kar raha hai
      .post(`/api/v1/workspaces/${workspaceId}/members`)
      .send({ userId: member.id, role: 'admin' });
    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('Only the owner'); // ya jo bhi message ho
  });

  it('member gets 403 for any add', async () => {
    const res = await member.agent
      .post(`/api/v1/workspaces/${workspaceId}/members`)
      .send({ userId: outsider.id, role: 'member' });
    expect(res.statusCode).toBe(403);
  });
});
describe('RBAC: create channel', () => {
  it('member gets 403', async () => {
    const res = await member.agent
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .send({ name: 'random' });
    expect(res.statusCode).toBe(403);
  });

  it('admin can create a channel (201)', async () => {
    const res = await admin.agent
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .send({ name: 'dev' });
    expect(res.statusCode).toBe(201);
  });
});

describe('Message pagination', () => {
  beforeAll(async () => {
    // insert 25 messages in one query (fast), each with a different timestamp
    const docs = [];
    for (let i = 1; i <= 25; i++) {
      docs.push({
        channel: channelId,
        sender: owner.id,
        content: `message ${i}`,
        createdAt: new Date(Date.now() + i * 1000),
      });
    }
    await Message.insertMany(docs);
  });

  it('returns first page of 10 with a cursor', async () => {
    const res = await owner.agent.get(`/api/v1/channels/${channelId}/messages?limit=10`);
    expect(res.statusCode).toBe(200);
    expect(res.body.messages).toHaveLength(10);
    expect(res.body.hasMore).toBe(true);
    expect(res.body.nextCursor).toBeDefined();
  });

  it('pages have no duplicate messages and cover all 25', async () => {
    const seen = new Set();
    let cursor = null;
    let pages = 0;

    do {
      const url =
        `/api/v1/channels/${channelId}/messages?limit=10` +
        (cursor ? `&cursor=${cursor}` : '');
      const res = await owner.agent.get(url);
      for (const m of res.body.messages) {
        expect(seen.has(m._id)).toBe(false); // no duplicates
        seen.add(m._id);
      }
      cursor = res.body.hasMore ? res.body.nextCursor : null;
      pages++;
    } while (cursor && pages < 10); // safety against an infinite loop

    expect(seen.size).toBe(25);
  });
});
describe('Message pagination edge cases', () => {
  it('invalid cursor returns 400', async () => {
    const res = await owner.agent
      .get(`/api/v1/channels/${channelId}/messages?cursor=invalidid`);
    expect(res.statusCode).toBe(400); // Tum controller mein null check lagao
  });

  it('last page has hasMore false', async () => {
    // 25 messages, limit 20 → page 3 mein 5 messages, hasMore false
    let cursor = null;
    let pages = 0;
     let lastRes;
    do {
      const url = `/api/v1/channels/${channelId}/messages?limit=20` +
        (cursor ? `&cursor=${cursor}` : '');
      const res = await owner.agent.get(url);
       lastRes = res; 
      cursor = res.body.hasMore ? res.body.nextCursor : null;
      pages++;
    } while (cursor && pages < 5);
    // Last response should have hasMore false (verify manually if needed)
    expect(lastRes.body.hasMore).toBe(false);
  });
});

describe('Message access control', () => {
  let stranger;

  beforeAll(async () => {
    stranger = await makeAgent('Stranger', 'stranger@test.com');
  });

  it('non-member cannot read messages (403)', async () => {
    const res = await stranger.agent.get(`/api/v1/channels/${channelId}/messages`);
    expect(res.statusCode).toBe(403);
  });

  it('non-member cannot send messages (403)', async () => {
    const res = await stranger.agent
      .post(`/api/v1/channels/${channelId}/messages`)
      .send({ content: 'I should not be here' });
    expect(res.statusCode).toBe(403);
  });

  it('member can still read messages (200)', async () => {
    const res = await member.agent.get(`/api/v1/channels/${channelId}/messages`);
    expect(res.statusCode).toBe(200);
  });
});
