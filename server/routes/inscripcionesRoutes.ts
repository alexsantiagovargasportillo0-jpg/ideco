import { Router, type Request, type Response } from 'express';
import {
  createSolicitudInscripcion,
  deleteSolicitudByIdForUser,
  getSolicitudesByUser,
} from '../db/inscripcionesRepository.ts';
import { findUserById, type PublicUser } from '../db/usersRepository.ts';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../services/authService.ts';
import { validateInscripcionInput } from '../services/inscripcionService.ts';

async function resolveOptionalUser(req: Request): Promise<PublicUser | null> {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : undefined;

  const payload = verifySessionToken(cookieToken || bearerToken);
  if (!payload) return null;

  try {
    return await findUserById(payload.sub);
  } catch {
    return null;
  }
}

function handleError(res: Response, err: unknown, fallback: string): void {
  if (err instanceof Error && err.message === 'DATABASE_URL_NOT_CONFIGURED') {
    res.status(503).json({
      error:
        'La base de datos no está configurada. Define DATABASE_URL en las variables de entorno del servidor.',
    });
    return;
  }
  console.error('[Mi Portal Inscripciones Error]:', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({ error: fallback });
}

export function createInscripcionesRouter(): Router {
  const router = Router();

  router.get('/inscripciones', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }

    try {
      const solicitudes = await getSolicitudesByUser(req.authUser.id, req.authUser.correo, 50);
      res.status(200).json({ solicitudes });
    } catch (err) {
      handleError(res, err, 'No se pudieron cargar tus solicitudes de inscripción.');
    }
  });

  router.post('/inscripciones', async (req: Request, res: Response) => {
    try {
      const optionalUser = await resolveOptionalUser(req);
      const validation = validateInscripcionInput(
        req.body,
        optionalUser ? { nombre: optionalUser.nombre, correo: optionalUser.correo } : undefined
      );

      if (!validation.ok || !validation.data) {
        res.status(400).json({
          error: validation.message ?? 'Datos de solicitud inválidos.',
          errors: validation.errors ?? {},
        });
        return;
      }

      const solicitud = await createSolicitudInscripcion({
        usuarioId: optionalUser ? optionalUser.id : null,
        nombreCompleto: validation.data.nombreCompleto,
        correo: validation.data.correo,
        programa: validation.data.programa,
        telefono: validation.data.telefono,
        comentarios: validation.data.comentarios,
      });

      res.status(201).json({
        message: 'Tu solicitud de inscripción se guardó correctamente.',
        solicitud,
      });
    } catch (err) {
      handleError(res, err, 'No se pudo guardar la solicitud de inscripción.');
    }
  });

  router.delete(
    '/inscripciones/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!req.authUser) {
        res.status(401).json({ error: 'Sesión requerida.' });
        return;
      }

      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identificador de solicitud inválido.' });
        return;
      }

      try {
        const deleted = await deleteSolicitudByIdForUser({
          id,
          usuarioId: req.authUser.id,
          correo: req.authUser.correo,
        });
        if (!deleted) {
          res.status(404).json({ error: 'No se encontró la solicitud o no tienes permisos para cancelarla.' });
          return;
        }
        res.status(200).json({ message: 'Solicitud cancelada correctamente.' });
      } catch (err) {
        handleError(res, err, 'No se pudo cancelar la solicitud.');
      }
    }
  );

  return router;
}
