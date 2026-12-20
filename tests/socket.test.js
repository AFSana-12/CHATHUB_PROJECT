import 'dotenv/config';
import { jest } from '@jest/globals';

import mongoose from 'mongoose';
import request from 'supertest';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { io as createClient } from 'socket.io-client';
import app from "../app.js";
import User from '../src/models/User.model.js';
import Message from "../src/models/message.model.js";
import {initializeSocket} from "../src/Sockets/socketManager.js"
jest.setTimeout(30000);

let httpServer;
let io;
let serverUrl;

let ownerCookie;
let outsiderCookie;
let channelId;
let clients = [];
function waitForEvent(socket, eventName, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, onEvent);
      reject(new Error(`Timed out waiting for "${eventName}"`));
    }, timeoutMs);

    function onEvent(data) {
      clearTimeout(timer);
      resolve(data);
    }

    socket.once(eventName, onEvent);
  });
}
function createTestClient(cookie) {
  const options = {
    autoConnect: false,
    reconnection: false,
    transports: ['websocket']
  };

  // In this Node.js test client, extraHeaders sends the cookie header.
  if (cookie) {
    options.extraHeaders = { Cookie: cookie };
  }

  const client = createClient(serverUrl, options);
  clients.push(client);

  return client;
}

async function connectClient(cookie) {
  const client = createTestClient(cookie);

  const connected = waitForEvent(client, 'connect');
  client.connect();

  await connected;
  return client;
}

async function registerUser(userName, email) {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({
      userName,
      email,
      password: '123456'
    });

  expect(res.statusCode).toBe(201);

  // The cookie name should match your auth controller: "token".
  const tokenCookie = res.headers['set-cookie']?.find(
    (cookie) => cookie.startsWith('token=')
  );

  expect(tokenCookie).toBeDefined();

  // The Cookie request header needs "token=value",
  // not the Set-Cookie attributes like HttpOnly and Path.
  return tokenCookie.split(';')[0];
}

beforeAll(async () => {
  const testUri = process.env.MONGO_TEST_URI;
  const appUri = process.env.MONGO_URI;

  if (!testUri) {
    throw new Error('MONGO_TEST_URI is required');
  }

  if (testUri === appUri) {
    throw new Error('MONGO_TEST_URI must be different from MONGO_URI');
  }

  await mongoose.connect(testUri);

  // WARNING: this deletes documents from every collection in the test DB.
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }

  // Create authenticated users through your actual API.
  ownerCookie = await registerUser('Socket Owner', 'socket-owner@test.com');
  outsiderCookie = await registerUser('Socket Outsider', 'socket-outsider@test.com');

  // Owner creates a workspace.
  const workspaceRes = await request(app)
    .post('/api/v1/workspaces')
    .set('Cookie', ownerCookie)
    .send({ name: 'Socket Test Workspace' });

  expect(workspaceRes.statusCode).toBe(201);

  const workspaceId = workspaceRes.body.workspace._id;

  // Owner creates a channel inside that workspace.
  const channelRes = await request(app)
    .post(`/api/v1/workspaces/${workspaceId}/channels`)
    .set('Cookie', ownerCookie)
    .send({ name: 'general' });

  expect(channelRes.statusCode).toBe(201);
  channelId = channelRes.body.channel._id;

  // Start a temporary server. Port 0 asks the OS for a free port.
  httpServer = createServer(app);
  io = new Server(httpServer);

  initializeSocket(io);

  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', resolve);
  });

  serverUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

afterEach(() => {
  for (const client of clients) {
    client.disconnect();
  }

  clients = [];
});

afterAll(async () => {
  // io.close() closes Socket.io and its attached HTTP server.
  if (io) {
    await new Promise((resolve) => io.close(resolve));
  } else if (httpServer?.listening) {
    await new Promise((resolve) => httpServer.close(resolve));
  }

  if (mongoose.connection.readyState === 1) {
    for (const collection of Object.values(mongoose.connection.collections)) {
      await collection.deleteMany({});
    }
    await mongoose.connection.close();
  }
});

describe('Socket.io authentication', () => {
  it('rejects a connection without a cookie', async () => {
    const client = createTestClient();

    const errorPromise = waitForEvent(client, 'connect_error');
    client.connect();

    const error = await errorPromise;

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('Authentication error');
  });

  it('accepts a connection with a valid cookie', async () => {
    const client = await connectClient(ownerCookie);

    expect(client.connected).toBe(true);
  });
});

describe('Channel socket events', () => {
  it('allows a workspace member to join a channel', async () => {
    const client = await connectClient(ownerCookie);

    // Start listening BEFORE emitting, so we don't miss the response.
    const joinedPromise = waitForEvent(client, 'joinedChannel');
    client.emit('joinChannel', channelId);

    const response = await joinedPromise;

    expect(response.channelId).toBe(channelId);
  });

  it('does not allow an outsider to join a channel', async () => {
    const client = await connectClient(outsiderCookie);

    const errorPromise = waitForEvent(client, 'errorMessage');
    client.emit('joinChannel', channelId);

    const response = await errorPromise;

    expect(response.message).toBe('Not allowed to join this channel');
  });

  it('saves a message and broadcasts it to the channel room', async () => {
    const client = await connectClient(ownerCookie);

    // The sender must join the room to receive io.to(room).emit(...).
    const joinedPromise = waitForEvent(client, 'joinedChannel');
    client.emit('joinChannel', channelId);
    await joinedPromise;

    const messagePromise = waitForEvent(client, 'newMessage');
    client.emit('sendMessage', {
      channelId,
      content: 'Hello from socket test'
    });

    const received = await messagePromise;

    expect(received.content).toBe('Hello from socket test');
    expect(received.channel.toString()).toBe(channelId);

    // Confirm it was actually stored in MongoDB.
    const saved = await Message.findById(received._id);

    expect(saved).not.toBeNull();
    expect(saved.content).toBe('Hello from socket test');
    expect(saved.channel.toString()).toBe(channelId);
  });
});
