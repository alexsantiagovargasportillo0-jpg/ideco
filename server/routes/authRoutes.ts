import { Router, type Request, type Response } from 'express';
import { getPool, isDatabaseConfigured } from '../db/client.ts';
import { ensureSchema } from '../db/schema.ts';
import {
  consumePasswordResetToken,
  createPasswordResetToken,
  createUser,
  findUserByEmail,
  getLoginHistoryByUserId,
  recordLoginEvent,
  updateUserPassword,
} from '../db/usersRepository.ts';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  type AuthenticatedRequest,
} from '../middleware/authMiddleware.ts';
import {
  generateResetCode,
  hashPassword,
  hashResetCode,
  signSessionToken,
  validateChangePasswordInput,
  validateForgotPasswordInput,
  validateLoginInput,
  validateRegisterInput,
  validateResetPasswordInput,
  verifyPassword,
} from '../services/authService.ts';
import { isEmailConfigured, sendPasswordResetEmail } from '../services/emailService.ts';

function extractClientIp(req: Request): string | null {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  if (typeof req.ip === 'string' && req.ip.trim().length > 0) {
    return req.ip.slice(0, 64);
  }
  return null;
}

function handleServerError(res: Response, err: unknown, fallbackMessage: string): void {
  if (err instanceof Error && err.message === 'DATABASE_URL_NOT_CONFIGURED') {
    res.status(503).json({
      error:
        'La base de datos no está configurada. Define DATABASE_URL en las variables de entorno del servidor.',
    });
    return;
  }

  const pgCode = (err as { code?: string } | null)?.code;
  if (pgCode === '23505') {
    res.status(409).json({
      error: 'Ya existe una cuenta registrada con este correo electrónico.',
      errors: { correo: 'Este correo ya está en uso.' },
    });
    return;
  }

  if (pgCode === '28P01' || pgCode === 'ENOTFOUND' || pgCode === 'ECONNREFUSED') {
    res.status(503).json({
      error:
        'No se pudo autenticar o conectar con PostgreSQL. Actualiza DATABASE_URL en Settings → Secrets con tu cadena vigente de Neon.',
    });
    return;
  }

  console.error('[Mi Portal API Error]:', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({ error: fallbackMessage });
}

export function createAuthRouter(): Router {
  const router = Router();

  router.get('/health', async (_req: Request, res: Response) => {
    const emailConfigured = isEmailConfigured();
    if (!isDatabaseConfigured()) {
      res.status(200).json({
        ok: true,
        databaseConfigured: false,
        databaseConnected: false,
        emailConfigured,
      });
      return;
    }

    try {
      await ensureSchema();
      const pool = getPool();
      await pool.query('SELECT 1');
      res.status(200).json({
        ok: true,
        databaseConfigured: true,
        databaseConnected: true,
        emailConfigured,
      });
    } catch (err) {
      const pgCode = (err as { code?: string } | null)?.code;
      const errorMessage =
        pgCode === '28P01'
          ? 'La contraseña o credenciales de DATABASE_URL en Settings → Secrets fueron rechazadas por Neon. Actualízala con tu nueva cadena de conexión.'
          : 'No se pudo establecer conexión con PostgreSQL. Verifica DATABASE_URL en Settings → Secrets.';
      res.status(200).json({
        ok: false,
        databaseConfigured: true,
        databaseConnected: false,
        emailConfigured,
        error: errorMessage,
      });
    }
  });

  router.post('/auth/register', async (req: Request, res: Response) => {
    const validation = validateRegisterInput(req.body);
    if (!validation.ok || !validation.data) {
      res.status(400).json({
        error: validation.message ?? 'Datos de registro inválidos.',
        errors: validation.errors ?? {},
      });
      return;
    }

    try {
      const existing = await findUserByEmail(validation.data.correo);
      if (existing) {
        res.status(409).json({
          error: 'Ya existe una cuenta registrada con este correo electrónico.',
          errors: { correo: 'Este correo electrónico ya está registrado.' },
        });
        return;
      }

      const passwordHash = await hashPassword(validation.data.password);
      const user = await createUser({
        nombre: validation.data.nombre,
        correo: validation.data.correo,
        passwordHash,
      });

      res.status(201).json({
        message: 'Cuenta creada correctamente. Ya puedes iniciar sesión.',
        user,
      });
    } catch (err) {
      handleServerError(res, err, 'No se pudo completar el registro. Inténtalo de nuevo.');
    }
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    const validation = validateLoginInput(req.body);
    if (!validation.ok || !validation.data) {
      res.status(400).json({
        error: validation.message ?? 'Credenciales inválidas.',
        errors: validation.errors ?? {},
      });
      return;
    }

    try {
      const userWithPass = await findUserByEmail(validation.data.correo);
      if (!userWithPass) {
        res.status(401).json({
          error: 'Correo electrónico o contraseña incorrectos.',
        });
        return;
      }

      const passwordMatches = await verifyPassword(
        validation.data.password,
        userWithPass.password_hash
      );
      if (!passwordMatches) {
        res.status(401).json({
          error: 'Contraseña incorrecta. Verifica tu contraseña e inténtalo de nuevo.',
          errors: { password: 'Contraseña incorrecta.' },
        });
        return;
      }

      const userAgentHeader = req.headers['user-agent'];
      const userAgent =
        typeof userAgentHeader === 'string' && userAgentHeader.trim().length > 0
          ? userAgentHeader.slice(0, 300)
          : null;

      const loginEvent = await recordLoginEvent({
        usuarioId: userWithPass.id,
        userAgent,
        ipAddress: extractClientIp(req),
      });

      const token = signSessionToken(userWithPass.id);
      setSessionCookie(req, res, token);

      res.status(200).json({
        message: 'Inicio de sesión exitoso.',
        user: {
          id: userWithPass.id,
          nombre: userWithPass.nombre,
          correo: userWithPass.correo,
          creado_en: userWithPass.creado_en,
        },
        loginEvent,
        sessionToken: token,
      });
    } catch (err) {
      handleServerError(res, err, 'No se pudo iniciar sesión. Inténtalo de nuevo.');
    }
  });

  router.post('/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.status(200).json({
      message: 'Sesión cerrada correctamente.',
    });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.status(200).json({
      user: req.authUser,
    });
  });

  router.get('/portal/activity', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }

    try {
      const { events, total } = await getLoginHistoryByUserId(req.authUser.id, 30);
      res.status(200).json({
        user: req.authUser,
        stats: {
          totalLogins: total,
          lastLoginAt: events[0]?.fecha_hora ?? null,
        },
        history: events,
      });
    } catch (err) {
      handleServerError(res, err, 'No se pudo cargar tu historial de accesos.');
    }
  });

  router.post('/auth/forgot-password', async (req: Request, res: Response) => {
    const validation = validateForgotPasswordInput(req.body);
    if (!validation.ok || !validation.data) {
      res.status(400).json({
        error: validation.message ?? 'Correo electrónico inválido.',
        errors: validation.errors ?? {},
      });
      return;
    }

    if (!isEmailConfigured()) {
      res.status(503).json({
        error:
          'El envío de correos de recuperación no está configurado. Agrega RESEND_API_KEY en Settings → Secrets (o en Vercel) para recibir códigos por correo.',
      });
      return;
    }

    try {
      const user = await findUserByEmail(validation.data.correo);
      if (user) {
        const code = generateResetCode();
        const tokenHash = hashResetCode(code);
        await createPasswordResetToken(user.id, tokenHash, 15);
        await sendPasswordResetEmail({
          to: user.correo,
          nombre: user.nombre,
          code,
        });
      }

      res.status(200).json({
        message:
          'Si el correo electrónico está registrado, enviamos un código de 6 dígitos válido durante 15 minutos.',
      });
    } catch (err) {
      handleServerError(res, err, 'No se pudo procesar la recuperación de contraseña.');
    }
  });

  router.post('/auth/reset-password', async (req: Request, res: Response) => {
    const validation = validateResetPasswordInput(req.body);
    if (!validation.ok || !validation.data) {
      res.status(400).json({
        error: validation.message ?? 'Datos inválidos para restablecer la contraseña.',
        errors: validation.errors ?? {},
      });
      return;
    }

    try {
      const user = await findUserByEmail(validation.data.correo);
      if (!user) {
        res.status(400).json({
          error: 'El código de recuperación es incorrecto o ha expirado.',
          errors: { codigo: 'Código incorrecto o expirado.' },
        });
        return;
      }

      const tokenHash = hashResetCode(validation.data.codigo);
      const consumed = await consumePasswordResetToken(user.id, tokenHash);
      if (!consumed) {
        res.status(400).json({
          error: 'El código de recuperación es incorrecto o ha expirado.',
          errors: { codigo: 'Código incorrecto o expirado.' },
        });
        return;
      }

      const newHash = await hashPassword(validation.data.nuevaPassword);
      await updateUserPassword(user.id, newHash);

      res.status(200).json({
        message: 'Tu contraseña se restableció correctamente. Ya puedes iniciar sesión.',
      });
    } catch (err) {
      handleServerError(res, err, 'No se pudo restablecer la contraseña.');
    }
  });

  router.post('/auth/change-password', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }

    const validation = validateChangePasswordInput(req.body);
    if (!validation.ok || !validation.data) {
      res.status(400).json({
        error: validation.message ?? 'Datos inválidos.',
        errors: validation.errors ?? {},
      });
      return;
    }

    try {
      const userWithPass = await findUserByEmail(req.authUser.correo);
      if (!userWithPass) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }

      const matches = await verifyPassword(
        validation.data.currentPassword,
        userWithPass.password_hash
      );
      if (!matches) {
        res.status(401).json({
          error: 'Tu contraseña actual es incorrecta.',
          errors: { currentPassword: 'Contraseña actual incorrecta.' },
        });
        return;
      }

      const newHash = await hashPassword(validation.data.newPassword);
      await updateUserPassword(userWithPass.id, newHash);

      res.status(200).json({
        message: 'Contraseña actualizada correctamente.',
      });
    } catch (err) {
      handleServerError(res, err, 'No se pudo actualizar tu contraseña.');
    }
  });

  return router;
}
