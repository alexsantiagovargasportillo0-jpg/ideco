import { getPool } from './client.ts';
import { ensureSchema } from './schema.ts';

export interface PublicUser {
  id: number;
  nombre: string;
  correo: string;
  creado_en: string;
}

export interface UserWithPassword extends PublicUser {
  password_hash: string;
}

export interface LoginEventRow {
  id: number;
  usuario_id: number;
  fecha_hora: string;
  user_agent: string | null;
  ip_address: string | null;
}

export async function findUserByEmail(correo: string): Promise<UserWithPassword | null> {
  await ensureSchema();
  const pool = getPool();
  const result = await pool.query<UserWithPassword>(
    `SELECT id, nombre, correo, password_hash, creado_en
     FROM usuarios
     WHERE LOWER(correo) = LOWER($1)
     LIMIT 1`,
    [correo]
  );
  return result.rows[0] ?? null;
}

export async function findUserById(id: number): Promise<PublicUser | null> {
  await ensureSchema();
  const pool = getPool();
  const result = await pool.query<PublicUser>(
    `SELECT id, nombre, correo, creado_en
     FROM usuarios
     WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return result.rows[0] ?? null;
}

export async function createUser(params: {
  nombre: string;
  correo: string;
  passwordHash: string;
}): Promise<PublicUser> {
  await ensureSchema();
  const pool = getPool();
  const result = await pool.query<PublicUser>(
    `INSERT INTO usuarios (nombre, correo, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, nombre, correo, creado_en`,
    [params.nombre, params.correo, params.passwordHash]
  );
  return result.rows[0];
}

export async function recordLoginEvent(params: {
  usuarioId: number;
  userAgent: string | null;
  ipAddress: string | null;
}): Promise<LoginEventRow> {
  await ensureSchema();
  const pool = getPool();
  const result = await pool.query<LoginEventRow>(
    `INSERT INTO inicios_sesion (usuario_id, fecha_hora, user_agent, ip_address)
     VALUES ($1, NOW(), $2, $3)
     RETURNING id, usuario_id, fecha_hora, user_agent, ip_address`,
    [params.usuarioId, params.userAgent, params.ipAddress]
  );
  return result.rows[0];
}

export async function getLoginHistoryByUserId(
  usuarioId: number,
  limit = 25
): Promise<{ events: LoginEventRow[]; total: number }> {
  await ensureSchema();
  const pool = getPool();
  const [historyResult, countResult] = await Promise.all([
    pool.query<LoginEventRow>(
      `SELECT id, usuario_id, fecha_hora, user_agent, ip_address
       FROM inicios_sesion
       WHERE usuario_id = $1
       ORDER BY fecha_hora DESC
       LIMIT $2`,
      [usuarioId, limit]
    ),
    pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM inicios_sesion
       WHERE usuario_id = $1`,
      [usuarioId]
    ),
  ]);

  return {
    events: historyResult.rows,
    total: Number.parseInt(countResult.rows[0]?.total ?? '0', 10) || 0,
  };
}

export async function updateUserPassword(userId: number, newPasswordHash: string): Promise<void> {
  await ensureSchema();
  const pool = getPool();
  await pool.query(
    `UPDATE usuarios
     SET password_hash = $1
     WHERE id = $2`,
    [newPasswordHash, userId]
  );
}

export async function createPasswordResetToken(
  usuarioId: number,
  tokenHash: string,
  ttlMinutes = 15
): Promise<void> {
  await ensureSchema();
  const pool = getPool();
  await pool.query(
    `UPDATE recuperaciones_contrasena
     SET usado_en = NOW()
     WHERE usuario_id = $1 AND usado_en IS NULL`,
    [usuarioId]
  );
  await pool.query(
    `INSERT INTO recuperaciones_contrasena (usuario_id, token_hash, expira_en)
     VALUES ($1, $2, NOW() + make_interval(mins => $3))`,
    [usuarioId, tokenHash, ttlMinutes]
  );
}

export async function consumePasswordResetToken(
  usuarioId: number,
  tokenHash: string
): Promise<boolean> {
  await ensureSchema();
  const pool = getPool();
  const result = await pool.query<{ id: number }>(
    `UPDATE recuperaciones_contrasena
     SET usado_en = NOW()
     WHERE id = (
       SELECT id
       FROM recuperaciones_contrasena
       WHERE usuario_id = $1
         AND token_hash = $2
         AND usado_en IS NULL
         AND expira_en > NOW()
       ORDER BY creado_en DESC
       LIMIT 1
     )
     RETURNING id`,
    [usuarioId, tokenHash]
  );
  return result.rows.length > 0;
}
