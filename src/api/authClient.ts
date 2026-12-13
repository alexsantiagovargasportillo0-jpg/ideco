import type {
  HealthResponse,
  LoginEvent,
  PortalActivityResponse,
  PublicUser,
  SolicitudInscripcion,
} from '../types/auth';

let inMemorySessionToken: string | null = null;

export class ApiRequestError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'MiPortal');
  if (inMemorySessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiRequestError(
      'No se pudo conectar con el servidor. Verifica tu conexión e inténtalo de nuevo.',
      0
    );
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    if (response.status === 401) {
      inMemorySessionToken = null;
    }
    const message =
      typeof payload.error === 'string' && payload.error.trim().length > 0
        ? payload.error
        : 'Ocurrió un error inesperado al procesar la solicitud.';
    const fieldErrors =
      payload.errors && typeof payload.errors === 'object'
        ? (payload.errors as Record<string, string>)
        : {};
    throw new ApiRequestError(message, response.status, fieldErrors);
  }

  return payload as unknown as T;
}

export function checkHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health');
}

export function registerUser(input: {
  nombre: string;
  correo: string;
  password: string;
}): Promise<{ message: string; user: PublicUser }> {
  return requestJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function loginUser(input: {
  correo: string;
  password: string;
}): Promise<{ message: string; user: PublicUser; loginEvent: LoginEvent }> {
  const result = await requestJson<{
    message: string;
    user: PublicUser;
    loginEvent: LoginEvent;
    sessionToken?: string;
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (result.sessionToken) {
    inMemorySessionToken = result.sessionToken;
  }
  return {
    message: result.message,
    user: result.user,
    loginEvent: result.loginEvent,
  };
}

export async function logoutUser(): Promise<{ message: string }> {
  inMemorySessionToken = null;
  return requestJson('/api/auth/logout', {
    method: 'POST',
  });
}

export function fetchCurrentUser(): Promise<{ user: PublicUser }> {
  return requestJson('/api/auth/me');
}

export function fetchPortalActivity(): Promise<PortalActivityResponse> {
  return requestJson('/api/portal/activity');
}

export function fetchInscripciones(): Promise<{ solicitudes: SolicitudInscripcion[] }> {
  return requestJson('/api/inscripciones');
}

export function createInscripcion(input: {
  nombreCompleto?: string;
  correo?: string;
  programa: string;
  telefono?: string;
  comentarios?: string;
}): Promise<{ message: string; solicitud: SolicitudInscripcion }> {
  return requestJson('/api/inscripciones', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function deleteInscripcion(id: number): Promise<{ message: string }> {
  return requestJson(`/api/inscripciones/${id}`, {
    method: 'DELETE',
  });
}

export function requestPasswordReset(correo: string): Promise<{ message: string }> {
  return requestJson('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ correo }),
  });
}

export function confirmPasswordReset(input: {
  correo: string;
  codigo: string;
  nuevaPassword: string;
}): Promise<{ message: string }> {
  return requestJson('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ message: string }> {
  return requestJson('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
