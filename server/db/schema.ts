import { getPool, isDatabaseConfigured } from './client.ts';

let schemaPromise: Promise<void> | null = null;

export async function ensureSchema(): Promise<void> {
  if (!isDatabaseConfigured()) {
    throw new Error('DATABASE_URL_NOT_CONFIGURED');
  }

  if (!schemaPromise) {
    schemaPromise = (async () => {
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS usuarios (
          id SERIAL PRIMARY KEY,
          nombre VARCHAR(120) NOT NULL,
          correo VARCHAR(255) NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS inicios_sesion (
          id SERIAL PRIMARY KEY,
          usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
          fecha_hora TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          user_agent TEXT,
          ip_address VARCHAR(64)
        );
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_inicios_sesion_usuario_fecha
        ON inicios_sesion (usuario_id, fecha_hora DESC);
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS solicitudes_inscripcion (
          id SERIAL PRIMARY KEY,
          usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
          nombre_completo VARCHAR(120) NOT NULL,
          correo VARCHAR(255) NOT NULL,
          programa VARCHAR(160) NOT NULL,
          telefono VARCHAR(40),
          comentarios TEXT,
          estado VARCHAR(32) NOT NULL DEFAULT 'pendiente',
          fecha_solicitud TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_solicitudes_inscripcion_usuario
        ON solicitudes_inscripcion (usuario_id, fecha_solicitud DESC);
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_solicitudes_inscripcion_correo
        ON solicitudes_inscripcion (LOWER(correo), fecha_solicitud DESC);
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS recuperaciones_contrasena (
          id SERIAL PRIMARY KEY,
          usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
          token_hash TEXT NOT NULL,
          expira_en TIMESTAMPTZ NOT NULL,
          usado_en TIMESTAMPTZ,
          creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_recuperaciones_usuario
        ON recuperaciones_contrasena (usuario_id, creado_en DESC);
      `);
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }

  return schemaPromise;
}
