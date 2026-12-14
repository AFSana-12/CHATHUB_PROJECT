import { socketAuthMiddleware } from './socketAuth.js';
import { registerChatHandlers } from './chatHandaler.js';
import {
  refreshPresence,
  removePresence,
  PRESENCE_HEARTBEAT_MS,
} from '../Sockets/presence.services.js';

const isTest = process.env.NODE_ENV === 'test';

export const initializeSocket = (io) => {
  io.use(socketAuthMiddleware);

  io.on('connection', (socket) => {
    const userId = String(socket.user._id);
    console.log(`${socket.user.userName} connected via socket`);

    let heartbeat = null;

    const startHeartbeat = () => {
      heartbeat = setInterval(() => {
        refreshPresence(userId, socket.id).catch((error) => {
          if (!isTest) console.error('Presence refresh failed:', error.message);
        });
      }, PRESENCE_HEARTBEAT_MS);
      heartbeat.unref?.();
    };

    socket.on('disconnect', () => {
      if (heartbeat) clearInterval(heartbeat);
      removePresence(userId, socket.id).catch((error) => {
        if (!isTest) console.error('Presence remove failed:', error.message);
      });
    });

    // Initial add. Even if Redis is down right now, the heartbeat
    // keeps retrying and will succeed once Redis returns.
    refreshPresence(userId, socket.id).catch((error) => {
      if (!isTest) console.error('Presence add failed:', error.message);
    });
    startHeartbeat();

    registerChatHandlers(io, socket);
  });
};