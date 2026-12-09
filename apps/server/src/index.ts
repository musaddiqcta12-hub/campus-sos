import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { env } from './env';
import { prisma } from './db';
import { api } from './routes';
import { initSockets } from './sockets';
import { startEscalationSweeper } from './lib/escalation';
import { ApiError, notFound } from './lib/http';
import { optionalAuth } from './lib/auth';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: env.nodeEnv === 'production' ? env.webOrigin : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '256kb' }));

app.use('/api', optionalAuth, api);
app.use('/api', notFound);

if (env.serveWeb && fs.existsSync(env.webDist)) {
  app.use(express.static(env.webDist));
  app.get('*', (_req, res) => res.sendFile(path.join(env.webDist, 'index.html')));
}

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request.',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
  }

  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  const anyErr = err as any;
  if (anyErr?.code === 'P2025') {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Record not found.' } });
  }
  if (anyErr?.code === 'P2002') {
    return res.status(409).json({ error: { code: 'CONFLICT', message: 'Already exists.' } });
  }

  console.error('[api] unhandled error', err);
  res.status(500).json({
    error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' },
  });
});

const server = http.createServer(app);
initSockets(server);
const stopSweeper = startEscalationSweeper();

server.listen(env.port, '0.0.0.0', () => {
  console.log(`\n🚑 CampusSOS API on http://localhost:${env.port}`);
  console.log(`   Web origin: ${env.webOrigin}`);
  console.log(`   Demo mode: ${env.demoMode ? 'ON' : 'off'}`);
  console.log(`   Escalation: ${env.maxWaves} waves × ${env.waveTimeoutMs / 1000}s\n`);
});

async function shutdown(signal: string) {
  console.log(`\n[shutdown] ${signal}`);
  stopSweeper();
  server.close(() => {
    prisma.$disconnect().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 4000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

export { app, server };
