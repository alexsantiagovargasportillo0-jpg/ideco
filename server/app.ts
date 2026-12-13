import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { verifyCsrfOrigin } from './middleware/authMiddleware.ts';
import { createAuthRouter } from './routes/authRoutes.ts';
import { createInscripcionesRouter } from './routes/inscripcionesRoutes.ts';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', verifyCsrfOrigin, createAuthRouter());
  app.use('/api', verifyCsrfOrigin, createInscripcionesRouter());

  return app;
}
