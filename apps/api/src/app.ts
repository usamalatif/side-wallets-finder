import express, { type RequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { errorHandler } from './middleware/errorHandler.js';
import { routes } from './routes/index.js';
import { setSocketIO } from './services/socketEmitter.js';
import { logger } from './lib/logger.js';

export function createApp() {
  const app = express();
  const httpServer = createServer(app);

  // Socket.io
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: process.env.APP_URL || 'http://localhost:3000',
      methods: ['GET', 'POST'],
    },
  });

  setSocketIO(io);

  io.on('connection', (socket) => {
    logger.debug({ socketId: socket.id }, 'Client connected');
    socket.on('disconnect', () => {
      logger.debug({ socketId: socket.id }, 'Client disconnected');
    });
  });

  // Middleware
  app.use(helmet());
  app.use(cors());
  app.use(compression() as unknown as RequestHandler);

  // Raw body for webhook signature verification (must be before json parser)
  app.use('/api/webhooks', express.raw({ type: 'application/json' }));

  // JSON parser for everything else
  app.use(express.json());
  app.use(morgan('combined'));

  // Routes
  app.use('/api', routes);

  // Health check
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Global error handler (must be last)
  app.use(errorHandler);

  return { app, httpServer, io };
}
