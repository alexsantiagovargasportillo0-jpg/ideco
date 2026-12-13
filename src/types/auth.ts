export interface PublicUser {
  id: number;
  nombre: string;
  correo: string;
  creado_en: string;
}

export interface LoginEvent {
  id: number;
  usuario_id: number;
  fecha_hora: string;
  user_agent: string | null;
  ip_address: string | null;
}

export interface PortalActivityResponse {
  user: PublicUser;
  stats: {
    totalLogins: number;
    lastLoginAt: string | null;
  };
  history: LoginEvent[];
}

export interface SolicitudInscripcion {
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

export interface HealthResponse {
  ok: boolean;
  databaseConfigured: boolean;
  databaseConnected: boolean;
  emailConfigured?: boolean;
  error?: string;
}
