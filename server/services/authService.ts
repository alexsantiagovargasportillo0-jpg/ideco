import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'mi_portal_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 días

const globalForSecret = globalThis as unknown as {
  __miPortalSessionSecret?: string;
};

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (!globalForSecret.__miPortalSessionSecret) {
    globalForSecret.__miPortalSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForSecret.__miPortalSessionSecret;
}

export interface SessionPayload {
  sub: number;
  iat: number;
  exp: number;
}

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  errors?: Record<string, string>;
  message?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateRegisterInput(body: unknown): ValidationResult<{
  nombre: string;
  correo: string;
  password: string;
}> {
  if (!body || typeof body !== 'object') {
    return { ok: false, message: 'Solicitud inválida. Envía los datos en formato JSON.' };
  }

  const raw = body as Record<string, unknown>;
  const nombre = typeof raw.nombre === 'string' ? raw.nombre.trim() : '';
  const correo = typeof raw.correo === 'string' ? raw.correo.trim().toLowerCase() : '';
  const password = typeof raw.password === 'string' ? raw.password : '';

  const errors: Record<string, string> = {};

  if (!nombre) {
    errors.nombre = 'El nombre es obligatorio.';
  } else if (nombre.length < 2) {
    errors.nombre = 'El nombre debe tener al menos 2 caracteres.';
  } else if (nombre.length > 120) {
    errors.nombre = 'El nombre no puede superar los 120 caracteres.';
  }

  if (!correo) {
    errors.correo = 'El correo electrónico es obligatorio.';
  } else if (!EMAIL_REGEX.test(correo) || correo.length > 255) {
    errors.correo = 'Ingresa un correo electrónico válido.';
  }

  if (!password) {
    errors.password = 'La contraseña es obligatoria.';
  } else if (password.length < 8) {
    errors.password = 'La contraseña debe tener al menos 8 caracteres.';
  } else if (password.length > 128) {
    errors.password = 'La contraseña no puede superar los 128 caracteres.';
  } else if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(password) || !/\d/.test(password)) {
    errors.password = 'La contraseña debe incluir al menos una letra y un número.';
  }

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      errors,
      message: Object.values(errors)[0],
    };
  }

  return { ok: true, data: { nombre, correo, password } };
}

export function validateLoginInput(body: unknown): ValidationResult<{
  correo: string;
  password: string;
}> {
  if (!body || typeof body !== 'object') {
    return { ok: false, message: 'Solicitud inválida. Envía los datos en formato JSON.' };
  }

  const raw = body as Record<string, unknown>;
  const correo = typeof raw.correo === 'string' ? raw.correo.trim().toLowerCase() : '';
  const password = typeof raw.password === 'string' ? raw.password : '';

  const errors: Record<string, string> = {};

  if (!correo) {
    errors.correo = 'Ingresa tu correo electrónico.';
  } else if (!EMAIL_REGEX.test(correo)) {
    errors.correo = 'El formato del correo electrónico no es válido.';
  }

  if (!password) {
    errors.password = 'Ingresa tu contraseña.';
  }

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      errors,
      message: Object.values(errors)[0],
    };
  }

  return { ok: true, data: { correo, password } };
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, 12);
}

export async function verifyPassword(plainPassword: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

export function signSessionToken(userId: number): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: userId,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) {
    return null;
  }

  const expectedSignature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof parsed.sub !== 'number' ||
      !Number.isInteger(parsed.sub) ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= now
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionTtlSeconds(): number {
  return SESSION_TTL_SECONDS;
}

export function generateResetCode(): string {
  return crypto.randomInt(100_000, 1_000_000).toString();
}

export function hashResetCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function validateStrongPassword(password: string): string | null {
  if (!password) {
    return 'La nueva contraseña es obligatoria.';
  }
  if (password.length < 8) {
    return 'La contraseña debe tener al menos 8 caracteres.';
  }
  if (password.length > 128) {
    return 'La contraseña no puede superar los 128 caracteres.';
  }
  if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(password) || !/\d/.test(password)) {
    return 'La contraseña debe incluir al menos una letra y un número.';
  }
  return null;
}

export function validateForgotPasswordInput(body: unknown): ValidationResult<{ correo: string }> {
  if (!body || typeof body !== 'object') {
    return { ok: false, message: 'Solicitud inválida.' };
  }
  const raw = body as Record<string, unknown>;
  const correo = typeof raw.correo === 'string' ? raw.correo.trim().toLowerCase() : '';
  if (!correo || !EMAIL_REGEX.test(correo) || correo.length > 255) {
    return {
      ok: false,
      errors: { correo: 'Ingresa un correo electrónico válido.' },
      message: 'Ingresa un correo electrónico válido.',
    };
  }
  return { ok: true, data: { correo } };
}

export function validateResetPasswordInput(body: unknown): ValidationResult<{
  correo: string;
  codigo: string;
  nuevaPassword: string;
}> {
  if (!body || typeof body !== 'object') {
    return { ok: false, message: 'Solicitud inválida.' };
  }
  const raw = body as Record<string, unknown>;
  const correo = typeof raw.correo === 'string' ? raw.correo.trim().toLowerCase() : '';
  const codigo = typeof raw.codigo === 'string' ? raw.codigo.trim() : '';
  const nuevaPassword = typeof raw.nuevaPassword === 'string' ? raw.nuevaPassword : '';

  const errors: Record<string, string> = {};

  if (!correo || !EMAIL_REGEX.test(correo) || correo.length > 255) {
    errors.correo = 'Ingresa un correo electrónico válido.';
  }

  if (!/^\d{6}$/.test(codigo)) {
    errors.codigo = 'Ingresa el código numérico de 6 dígitos.';
  }

  const passwordError = validateStrongPassword(nuevaPassword);
  if (passwordError) {
    errors.nuevaPassword = passwordError;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, message: Object.values(errors)[0] };
  }

  return { ok: true, data: { correo, codigo, nuevaPassword } };
}

export function validateChangePasswordInput(body: unknown): ValidationResult<{
  currentPassword: string;
  newPassword: string;
}> {
  if (!body || typeof body !== 'object') {
    return { ok: false, message: 'Solicitud inválida.' };
  }
  const raw = body as Record<string, unknown>;
  const currentPassword = typeof raw.currentPassword === 'string' ? raw.currentPassword : '';
  const newPassword = typeof raw.newPassword === 'string' ? raw.newPassword : '';

  const errors: Record<string, string> = {};
  if (!currentPassword) {
    errors.currentPassword = 'Ingresa tu contraseña actual.';
  }
  const passwordError = validateStrongPassword(newPassword);
  if (passwordError) {
    errors.newPassword = passwordError;
  } else if (currentPassword && currentPassword === newPassword) {
    errors.newPassword = 'La nueva contraseña debe ser distinta a la actual.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, message: Object.values(errors)[0] };
  }
  return { ok: true, data: { currentPassword, newPassword } };
}
