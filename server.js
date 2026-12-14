
import './Config/redis.js';
import 'dotenv/config';
import { createServer } from 'http';
import { Server } from 'socket.io';

import connectDB from './Config/db.js';
import app from './app.js';
import { initializeSocket } from './src/Sockets/socketManager.js';

const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL,
    credentials: true
  }
});

initializeSocket(io);

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    // Wait until the database connection succeeds
    await connectDB();

    httpServer.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exitCode = 1;
  }
}

startServer();

export { io };