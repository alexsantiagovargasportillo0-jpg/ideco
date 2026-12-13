import { getPool } from './client.ts';
import { ensureSchema } from './schema.ts';

export interface SolicitudInscripcionRow {
  id: number;
  usuario_id: number | null;
  nombre_completo: string;
  correo: string;
  programa: string;
  telefono: string | null;
  comentarios: string | null;
  estado: string;
  fecha_solicitud: string;
}

export async function createSolicitudInscripcion(params: {
  usuarioId: number | null;
  nombreCompleto: string;
  correo: string;
  programa: string;
  telefono: string | null;
  comentarios: string | null;
}): Promise<SolicitudInscripcionRow> {
  await ensureSchema();
  const pool = getPool();
  const result = await pool.query<SolicitudInscripcionRow>(
    `INSERT INTO solicitudes_inscripcion (
       usuario_id,
       nombre_completo,
       correo,
       programa,
       telefono,
       comentarios,
       estado,
       fecha_solicitud
     )
     VALUES ($1, $2, $3, $4, $5, $6, 'pendiente', NOW())
     RETURNING id, usuario_id, nombre_completo, correo, programa, telefono, comentarios, estado, fecha_solicitud`,
    [
      params.usuarioId,
      params.nombreCompleto,
      params.correo,
      params.programa,
      params.telefono,
      params.comentarios,
    ]
  );
  return result.rows[0];
}

export async function getSolicitudesByUser(
  usuarioId: number,
  correo: string,
  limit = 50
): Promise<SolicitudInscripcionRow[]> {
  await ensureSchema();
  const pool = getPool();
  const result = await pool.query<SolicitudInscripcionRow>(
    `SELECT id, usuario_id, nombre_completo, correo, programa, telefono, comentarios, estado, fecha_solicitud
     FROM solicitudes_inscripcion
     WHERE usuario_id = $1 OR LOWER(correo) = LOWER($2)
     ORDER BY fecha_solicitud DESC
     LIMIT $3`,
    [usuarioId, correo, limit]
  );
  return result.rows;
}

export async function deleteSolicitudByIdForUser(params: {
  id: number;
  usuarioId: number;
  correo: string;
}): Promise<boolean> {
  await ensureSchema();
  const pool = getPool();
  const result = await pool.query<{ id: number }>(
    `DELETE FROM solicitudes_inscripcion
     WHERE id = $1 AND (usuario_id = $2 OR LOWER(correo) = LOWER($3))
     RETURNING id`,
    [params.id, params.usuarioId, params.correo]
  );
  return result.rows.length > 0;
}
