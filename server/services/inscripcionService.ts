import type { ValidationResult } from './authService.ts';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[+\d\s()-]{7,25}$/;

export function validateInscripcionInput(
  body: unknown,
  fallbackUser?: { nombre: string; correo: string }
): ValidationResult<{
  nombreCompleto: string;
  correo: string;
  programa: string;
  telefono: string | null;
  comentarios: string | null;
}> {
  if (!body || typeof body !== 'object') {
    return { ok: false, message: 'Solicitud inválida. Envía los datos en formato JSON.' };
  }

  const raw = body as Record<string, unknown>;
  const nombreCompleto =
    typeof raw.nombreCompleto === 'string' && raw.nombreCompleto.trim().length > 0
      ? raw.nombreCompleto.trim()
      : fallbackUser?.nombre.trim() ?? '';

  const correo =
    typeof raw.correo === 'string' && raw.correo.trim().length > 0
      ? raw.correo.trim().toLowerCase()
      : fallbackUser?.correo.trim().toLowerCase() ?? '';

  const programa = typeof raw.programa === 'string' ? raw.programa.trim() : '';
  const telefonoRaw = typeof raw.telefono === 'string' ? raw.telefono.trim() : '';
  const comentariosRaw = typeof raw.comentarios === 'string' ? raw.comentarios.trim() : '';

  const errors: Record<string, string> = {};

  if (!nombreCompleto) {
    errors.nombreCompleto = 'El nombre completo es obligatorio.';
  } else if (nombreCompleto.length < 2 || nombreCompleto.length > 120) {
    errors.nombreCompleto = 'El nombre debe tener entre 2 y 120 caracteres.';
  }

  if (!correo) {
    errors.correo = 'El correo electrónico es obligatorio.';
  } else if (!EMAIL_REGEX.test(correo) || correo.length > 255) {
    errors.correo = 'Ingresa un correo electrónico válido.';
  }

  if (!programa) {
    errors.programa = 'Selecciona o escribe el programa al que deseas inscribirte.';
  } else if (programa.length < 2 || programa.length > 160) {
    errors.programa = 'El nombre del programa debe tener entre 2 y 160 caracteres.';
  }

  if (telefonoRaw && !PHONE_REGEX.test(telefonoRaw)) {
    errors.telefono = 'Ingresa un número de teléfono válido (7 a 25 dígitos).';
  }

  if (comentariosRaw.length > 1000) {
    errors.comentarios = 'Los comentarios no pueden superar los 1000 caracteres.';
  }

  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      errors,
      message: Object.values(errors)[0],
    };
  }

  return {
    ok: true,
    data: {
      nombreCompleto,
      correo,
      programa,
      telefono: telefonoRaw.length > 0 ? telefonoRaw : null,
      comentarios: comentariosRaw.length > 0 ? comentariosRaw : null,
    },
  };
}
