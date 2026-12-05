import { socketAuthMiddleware} from './socketAuth.js';
import { registerChatHandlers } from './chatHandaler.js';

export const initializeSocket = (io) => {
  io.use(socketAuthMiddleware); // runs BEFORE every connection, like Express middleware

  io.on('connection', (socket) => {1
    console.log(`${socket.user.userName} connected via socket`);

    registerChatHandlers(io, socket);
  });
};