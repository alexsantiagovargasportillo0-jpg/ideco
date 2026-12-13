import type { NextFunction, Request, Response } from 'express';
import { findUserById, type PublicUser } from '../db/usersRepository.ts';
import {
  getSessionTtlSeconds,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from '../services/authService.ts';

export interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
}

function getAppUrlHost(): string | null {
  const appUrl = process.env.APP_URL?.trim();
  if (!appUrl) return null;
  try {
    return new URL(appUrl).host.toLowerCase();
  } catch {
    return null;
  }
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  if (req.secure || process.env.NODE_ENV === 'production') {
    return true;
  }
  if (typeof req.headers.origin === 'string' && req.headers.origin.startsWith('https://')) {
    return true;
  }
  if (typeof req.headers.referer === 'string' && req.headers.referer.startsWith('https://')) {
    return true;
  }
  return false;
}

function buildSessionCookieHeader(req: Request, value: string, maxAgeSeconds: number): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];

  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  return parts.join('; ');
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, getSessionTtlSeconds()));
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', 0));
}

export function verifyCsrfOrigin(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const expectedHost = (
    (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0].trim() ||
    req.headers.host ||
    ''
  ).toLowerCase();
  const appUrlHost = getAppUrlHost();

  const origin = req.headers.origin;
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (
        (expectedHost && originHost === expectedHost) ||
        (appUrlHost && originHost === appUrlHost)
      ) {
        next();
        return;
      }
    } catch {
      res.status(403).json({
        error: 'Encabezado de origen inválido.',
      });
      return;
    }
  }

  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'MiPortal' || requestedWith === 'XMLHttpRequest') {
    next();
    return;
  }

  const referer = req.headers.referer;
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      if (
        (expectedHost && refererHost === expectedHost) ||
        (appUrlHost && refererHost === appUrlHost)
      ) {
        next();
        return;
      }
    } catch {
      // fall through to 403
    }
  }

  res.status(403).json({
    error: 'No se pudo verificar el origen de la solicitud.',
  });
}

function extractSessionToken(req: Request): string | undefined {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (cookieToken) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer.length > 0) {
      return bearer;
    }
  }
  return undefined;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const rawToken = extractSessionToken(req);
  const payload = verifySessionToken(rawToken);
  if (!payload) {
    res.status(401).json({
      error: 'Tu sesión no es válida o ha expirado. Inicia sesión nuevamente.',
    });
    return;
  }

  try {
    const user = await findUserById(payload.sub);
    if (!user) {
      clearSessionCookie(req, res);
      res.status(401).json({
        error: 'La cuenta asociada a esta sesión ya no existe.',
      });
      return;
    }

    req.authUser = user;
    next();
  } catch (err) {
    if (err instanceof Error && err.message === 'DATABASE_URL_NOT_CONFIGURED') {
      res.status(503).json({
        error: 'La base de datos no está configurada en el servidor.',
      });
      return;
    }
    res.status(500).json({
      error: 'No se pudo verificar tu sesión en este momento.',
    });
  }
}
