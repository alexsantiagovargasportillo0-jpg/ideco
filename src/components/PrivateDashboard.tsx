import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  LayoutDashboard,
  Lock,
  LogOut,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiRequestError,
  changePassword,
  createInscripcion,
  deleteInscripcion,
  fetchInscripciones,
  fetchPortalActivity,
  logoutUser,
} from '../api/authClient';
import type { LoginEvent, PublicUser, SolicitudInscripcion } from '../types/auth';

type DashboardSection = 'overview' | 'enrollments' | 'history' | 'account';

interface PrivateDashboardProps {
  user: PublicUser;
  onLoggedOut: () => void;
}

const PROGRAMAS_DISPONIBLES = [
  'Desarrollo Web Full-Stack',
  'Ingeniería de Datos y PostgreSQL',
  'Arquitectura Cloud y Seguridad',
  'Diseño de Interfaces Modernas',
];

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Sin registros';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

function formatDateOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'long',
  }).format(date);
}

function summarizeUserAgent(ua: string | null): string {
  if (!ua) return 'Cliente web';
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
      ? 'Chrome'
      : ua.includes('Firefox/')
        ? 'Firefox'
        : ua.includes('Safari/')
          ? 'Safari'
          : 'Navegador';
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac OS') || ua.includes('Macintosh')
      ? 'macOS'
      : ua.includes('Android')
        ? 'Android'
        : ua.includes('iPhone') || ua.includes('iPad')
          ? 'iOS'
          : ua.includes('Linux')
            ? 'Linux'
            : 'Sistema';
  return `${browser} · ${os}`;
}

export function PrivateDashboard({ user, onLoggedOut }: PrivateDashboardProps) {
  const [section, setSection] = useState<DashboardSection>('overview');
  const [history, setHistory] = useState<LoginEvent[]>([]);
  const [solicitudes, setSolicitudes] = useState<SolicitudInscripcion[]>([]);
  const [totalLogins, setTotalLogins] = useState<number>(0);
  const [lastLoginAt, setLastLoginAt] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [programa, setPrograma] = useState<string>(PROGRAMAS_DISPONIBLES[0]);
  const [telefono, setTelefono] = useState<string>('');
  const [comentarios, setComentarios] = useState<string>('');
  const [submittingEnroll, setSubmittingEnroll] = useState<boolean>(false);
  const [enrollSuccess, setEnrollSuccess] = useState<string | null>(null);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passFieldErrors, setPassFieldErrors] = useState<Record<string, string>>({});
  const [passSuccess, setPassSuccess] = useState<string | null>(null);

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [activityData, enrollmentsData] = await Promise.all([
        fetchPortalActivity(),
        fetchInscripciones(),
      ]);
      setHistory(activityData.history);
      setTotalLogins(activityData.stats.totalLogins);
      setLastLoginAt(activityData.stats.lastLoginAt);
      setSolicitudes(enrollmentsData.solicitudes);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.status === 401) {
          onLoggedOut();
          return;
        }
        setError(err.message);
      } else {
        setError('No se pudo cargar tu actividad reciente.');
      }
    } finally {
      setLoading(false);
    }
  }, [onLoggedOut]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logoutUser();
    } catch {
      // Clear local session state even if network hiccups
    } finally {
      setLoggingOut(false);
      onLoggedOut();
    }
  }

  async function handleEnrollSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEnrollError(null);
    setEnrollSuccess(null);

    if (!programa.trim()) {
      setEnrollError('Selecciona un programa para enviar tu solicitud.');
      return;
    }

    setSubmittingEnroll(true);
    try {
      const res = await createInscripcion({
        nombreCompleto: user.nombre,
        correo: user.correo,
        programa: programa.trim(),
        telefono: telefono.trim() || undefined,
        comentarios: comentarios.trim() || undefined,
      });
      setSolicitudes((prev) => [res.solicitud, ...prev]);
      setTelefono('');
      setComentarios('');
      setEnrollSuccess(`Solicitud #${res.solicitud.id} guardada para ${res.solicitud.programa}.`);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.status === 401) {
          onLoggedOut();
          return;
        }
        setEnrollError(err.message);
      } else {
        setEnrollError('No se pudo guardar la solicitud de inscripción.');
      }
    } finally {
      setSubmittingEnroll(false);
    }
  }

  async function handleDeleteSolicitud(id: number) {
    setDeletingId(id);
    setEnrollError(null);
    try {
      await deleteInscripcion(id);
      setSolicitudes((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setEnrollError(err.message);
      } else {
        setEnrollError('No se pudo cancelar la solicitud.');
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function handleChangePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPassError(null);
    setPassSuccess(null);

    const errors: Record<string, string> = {};
    if (!currentPassword) {
      errors.currentPassword = 'Ingresa tu contraseña actual.';
    }
    if (!newPassword) {
      errors.newPassword = 'Ingresa tu nueva contraseña.';
    } else if (newPassword.length < 8) {
      errors.newPassword = 'Debe tener al menos 8 caracteres.';
    } else if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(newPassword) || !/\d/.test(newPassword)) {
      errors.newPassword = 'Incluye al menos una letra y un número.';
    }
    if (newPassword && confirmNewPassword !== newPassword) {
      errors.confirmNewPassword = 'Las contraseñas no coinciden.';
    }

    setPassFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setPassError(Object.values(errors)[0]);
      return;
    }

    setChangingPass(true);
    try {
      const res = await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPassFieldErrors({});
      setPassSuccess(res.message);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.status === 401 && !err.fieldErrors.currentPassword) {
          onLoggedOut();
          return;
        }
        setPassError(err.message);
        setPassFieldErrors(err.fieldErrors);
      } else {
        setPassError('No se pudo actualizar tu contraseña.');
      }
    } finally {
      setChangingPass(false);
    }
  }

  const filteredHistory = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return history;
    return history.filter((item) => {
      const formattedDate = formatDateTime(item.fecha_hora).toLowerCase();
      const device = summarizeUserAgent(item.user_agent).toLowerCase();
      const ip = (item.ip_address ?? '').toLowerCase();
      const idStr = String(item.id);
      return (
        formattedDate.includes(query) ||
        device.includes(query) ||
        ip.includes(query) ||
        idStr.includes(query)
      );
    });
  }, [history, searchTerm]);

  const sectionLabel =
    section === 'overview'
      ? 'Resumen'
      : section === 'enrollments'
        ? 'Solicitudes de inscripción'
        : section === 'history'
          ? 'Historial de accesos'
          : 'Mi cuenta';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      <aside className="w-full lg:w-64 lg:shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              Mi Portal
            </span>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="lg:hidden inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{loggingOut ? 'Saliendo...' : 'Cerrar sesión'}</span>
            </button>
          </div>

          <nav
            aria-label="Secciones del panel privado"
            className="flex lg:flex-col gap-1 overflow-x-auto px-3 py-3"
          >
            <button
              type="button"
              onClick={() => setSection('overview')}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'overview'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              <span>Resumen</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('enrollments')}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'enrollments'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span>Inscripciones</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('history')}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'history'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span>Historial de accesos</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('account')}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'account'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span>Mi cuenta</span>
            </button>
          </nav>
        </div>

        <div className="hidden lg:block border-t border-slate-200 p-4">
          <div className="mb-3">
            <p className="truncate text-sm font-semibold text-slate-900">{user.nombre}</p>
            <p className="truncate text-xs text-slate-500">{user.correo}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4" />
            <span>{loggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="hidden lg:flex items-center justify-between gap-8 border-b border-slate-200 bg-white px-8 py-4">
          <div className="flex items-center gap-2 text-sm text-slate-500 whitespace-nowrap">
            <span>Mi Portal</span>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-slate-900">{sectionLabel}</span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="text-sm text-slate-700 truncate max-w-[240px]">
              Sesión activa: <strong className="font-semibold text-slate-900">{user.nombre}</strong>
            </span>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{loggingOut ? 'Cerrando...' : 'Cerrar sesión'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-5xl px-6 py-8 space-y-8">
          <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium text-blue-700">Panel privado autenticado</p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Bienvenido, {user.nombre}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <span>{user.correo}</span>
                <span aria-hidden="true">·</span>
                <span>Cuenta creada el {formatDateOnly(user.creado_en)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void loadActivity()}
              disabled={loading}
              className="inline-flex items-center gap-2 self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar registros</span>
            </button>
          </section>

          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadActivity()}
                className="font-medium text-red-800 underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                Reintentar
              </button>
            </div>
          )}

          {section !== 'account' && (
            <section
              aria-label="Resumen de actividad"
              className="rounded-xl border border-slate-200 bg-white"
            >
              <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 lg:grid-cols-4 sm:divide-y-0 sm:divide-x">
                <div className="p-6">
                  <p className="text-xs font-medium text-slate-500">Inicios de sesión</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                    {loading ? '—' : totalLogins}
                  </p>
                </div>

                <div className="p-6">
                  <p className="text-xs font-medium text-slate-500">Solicitudes de inscripción</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                    {loading ? '—' : solicitudes.length}
                  </p>
                </div>

                <div className="p-6">
                  <p className="text-xs font-medium text-slate-500">Último acceso guardado</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900 font-mono tabular-nums">
                    {loading ? 'Cargando...' : formatDateTime(lastLoginAt)}
                  </p>
                </div>

                <div className="p-6">
                  <p className="text-xs font-medium text-slate-500">Protección de sesión</p>
                  <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-emerald-700">
                    <UserCheck className="h-4 w-4 shrink-0" />
                    <span>Verificada · HttpOnly</span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {(section === 'overview' || section === 'enrollments') && (
            <section
              aria-labelledby="enrollments-heading"
              className="rounded-xl border border-slate-200 bg-white overflow-hidden"
            >
              <div className="border-b border-slate-200 px-6 py-4">
                <h2 id="enrollments-heading" className="text-base font-semibold text-slate-900">
                  Solicitudes de inscripción
                </h2>
                <p className="text-xs text-slate-500">
                  Registra nuevas inscripciones vinculadas a tu cuenta y consúltalas en la tabla{' '}
                  <code className="font-mono">solicitudes_inscripcion</code>.
                </p>
              </div>

              <div className="p-6 border-b border-slate-200 bg-slate-50/50">
                {enrollSuccess && (
                  <div
                    role="status"
                    className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{enrollSuccess}</span>
                  </div>
                )}

                {enrollError && (
                  <div
                    role="alert"
                    className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
                    <span>{enrollError}</span>
                  </div>
                )}

                <form onSubmit={handleEnrollSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="dash-programa"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Programa
                    </label>
                    <div className="relative mt-1">
                      <BookOpen className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <select
                        id="dash-programa"
                        value={programa}
                        onChange={(e) => setPrograma(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      >
                        {PROGRAMAS_DISPONIBLES.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="dash-telefono"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Teléfono (opcional)
                    </label>
                    <div className="relative mt-1">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="dash-telefono"
                        type="tel"
                        value={telefono}
                        onChange={(e) => setTelefono(e.target.value)}
                        placeholder="+52 55 1234 5678"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="dash-comentarios"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Comentarios (opcional)
                    </label>
                    <input
                      id="dash-comentarios"
                      type="text"
                      value={comentarios}
                      onChange={(e) => setComentarios(e.target.value)}
                      placeholder="Horario o notas de inscripción"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div className="sm:col-span-12 flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingEnroll}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        {submittingEnroll ? 'Guardando solicitud...' : 'Registrar solicitud'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>

              {loading ? (
                <div className="divide-y divide-slate-100 px-6 py-2">
                  {[1, 2].map((row) => (
                    <div key={row} className="flex items-center justify-between py-3.5">
                      <div className="h-4 w-40 rounded bg-slate-100" />
                      <div className="h-4 w-28 rounded bg-slate-100" />
                      <div className="h-4 w-24 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : solicitudes.length === 0 ? (
                <div className="px-6 py-8 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    Aún no tienes solicitudes de inscripción registradas.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Usa el formulario superior para registrar tu primera solicitud en Neon.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                        <th scope="col" className="px-6 py-3">
                          Folio
                        </th>
                        <th scope="col" className="px-6 py-3">
                          Programa
                        </th>
                        <th scope="col" className="px-6 py-3">
                          Estado
                        </th>
                        <th scope="col" className="px-6 py-3">
                          Fecha de solicitud
                        </th>
                        <th scope="col" className="px-6 py-3 text-right">
                          Acción
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(section === 'overview' ? solicitudes.slice(0, 5) : solicitudes).map(
                        (item) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-6 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              #{item.id}
                            </td>
                            <td className="px-6 py-3">
                              <p className="font-medium text-slate-900">{item.programa}</p>
                              {(item.telefono || item.comentarios) && (
                                <p className="text-xs text-slate-500">
                                  {[item.telefono, item.comentarios].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </td>
                            <td className="px-6 py-3 text-xs font-medium text-amber-700 capitalize whitespace-nowrap">
                              {item.estado}
                            </td>
                            <td className="px-6 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                              {formatDateTime(item.fecha_solicitud)}
                            </td>
                            <td className="px-6 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => void handleDeleteSolicitud(item.id)}
                                disabled={deletingId === item.id}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{deletingId === item.id ? 'Eliminando...' : 'Cancelar'}</span>
                              </button>
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {(section === 'overview' || section === 'history') && (
            <section
              aria-labelledby="login-history-heading"
              className="rounded-xl border border-slate-200 bg-white overflow-hidden"
            >
              <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 id="login-history-heading" className="text-base font-semibold text-slate-900">
                    Historial en tabla inicios_sesion
                  </h2>
                  <p className="text-xs text-slate-500">
                    Cada inicio de sesión exitoso registra tu usuario y la marca de tiempo exacta.
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filtrar por fecha, navegador o IP"
                    aria-label="Filtrar historial de accesos"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              {loading ? (
                <div className="divide-y divide-slate-100 px-6 py-2">
                  {[1, 2, 3].map((row) => (
                    <div key={row} className="flex items-center justify-between py-3.5">
                      <div className="h-4 w-32 rounded bg-slate-100" />
                      <div className="h-4 w-44 rounded bg-slate-100" />
                      <div className="h-4 w-24 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : filteredHistory.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    {searchTerm
                      ? 'No hay accesos que coincidan con tu búsqueda.'
                      : 'Aún no hay inicios de sesión registrados.'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {searchTerm
                      ? 'Prueba limpiando el filtro para ver todos tus eventos.'
                      : 'Al iniciar sesión nuevamente aparecerá una fila aquí.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                        <th scope="col" className="px-6 py-3">
                          Registro
                        </th>
                        <th scope="col" className="px-6 py-3">
                          Fecha y hora
                        </th>
                        <th scope="col" className="px-6 py-3">
                          Dispositivo
                        </th>
                        <th scope="col" className="px-6 py-3 text-right">
                          Dirección IP
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(section === 'overview' ? filteredHistory.slice(0, 8) : filteredHistory).map(
                        (item) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-6 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              #{item.id}
                            </td>
                            <td className="px-6 py-3 font-mono text-xs text-slate-900 tabular-nums whitespace-nowrap">
                              {formatDateTime(item.fecha_hora)}
                            </td>
                            <td className="px-6 py-3 text-slate-700 whitespace-nowrap">
                              {summarizeUserAgent(item.user_agent)}
                            </td>
                            <td className="px-6 py-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              {item.ip_address ?? 'No registrada'}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {section === 'account' && (
            <div className="space-y-6">
              <section
                aria-labelledby="account-details-heading"
                className="rounded-xl border border-slate-200 bg-white overflow-hidden"
              >
                <div className="border-b border-slate-200 px-6 py-4">
                  <h2 id="account-details-heading" className="text-base font-semibold text-slate-900">
                    Información de la cuenta
                  </h2>
                  <p className="text-xs text-slate-500">
                    Datos almacenados en la tabla <code className="font-mono">usuarios</code> de Neon
                    PostgreSQL.
                  </p>
                </div>

                <dl className="divide-y divide-slate-100 text-sm">
                  <div className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-3">
                    <dt className="font-medium text-slate-500">Identificador de usuario</dt>
                    <dd className="sm:col-span-2 font-mono text-slate-900 tabular-nums">#{user.id}</dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-3">
                    <dt className="font-medium text-slate-500">Nombre autenticado</dt>
                    <dd className="sm:col-span-2 font-semibold text-slate-900">{user.nombre}</dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-3">
                    <dt className="font-medium text-slate-500">Correo electrónico</dt>
                    <dd className="sm:col-span-2 text-slate-900">{user.correo}</dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-3">
                    <dt className="font-medium text-slate-500">Fecha de registro</dt>
                    <dd className="sm:col-span-2 font-mono text-xs text-slate-700 tabular-nums">
                      {formatDateTime(user.creado_en)}
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-3">
                    <dt className="font-medium text-slate-500">Seguridad de credenciales</dt>
                    <dd className="sm:col-span-2 flex items-center gap-2 text-emerald-700">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Contraseña cifrada con bcrypt y sesión protegida en cookie HttpOnly</span>
                    </dd>
                  </div>
                </dl>
              </section>

              <section
                aria-labelledby="change-password-heading"
                className="rounded-xl border border-slate-200 bg-white overflow-hidden"
              >
                <div className="border-b border-slate-200 px-6 py-4">
                  <h2 id="change-password-heading" className="text-base font-semibold text-slate-900">
                    Cambiar contraseña
                  </h2>
                  <p className="text-xs text-slate-500">
                    Actualiza tu contraseña actual directamente en PostgreSQL.
                  </p>
                </div>

                <form onSubmit={handleChangePasswordSubmit} noValidate className="p-6 space-y-4">
                  {passSuccess && (
                    <div
                      role="status"
                      className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{passSuccess}</span>
                    </div>
                  )}

                  {passError && (
                    <div
                      role="alert"
                      className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
                      <span>{passError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="dash-current-pass"
                        className={`block text-xs font-medium ${
                          passFieldErrors.currentPassword ? 'text-red-700' : 'text-slate-700'
                        }`}
                      >
                        Contraseña actual
                      </label>
                      <div className="relative mt-1">
                        <Lock
                          className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                            passFieldErrors.currentPassword ? 'text-red-500' : 'text-slate-400'
                          }`}
                        />
                        <input
                          id="dash-current-pass"
                          type="password"
                          value={currentPassword}
                          onChange={(e) => {
                            setCurrentPassword(e.target.value);
                            if (passFieldErrors.currentPassword) {
                              setPassFieldErrors((prev) => ({ ...prev, currentPassword: '' }));
                            }
                          }}
                          className={`w-full rounded-lg border py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 ${
                            passFieldErrors.currentPassword
                              ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                              : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                          }`}
                        />
                      </div>
                      {passFieldErrors.currentPassword && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          {passFieldErrors.currentPassword}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="dash-new-pass"
                        className={`block text-xs font-medium ${
                          passFieldErrors.newPassword ? 'text-red-700' : 'text-slate-700'
                        }`}
                      >
                        Nueva contraseña
                      </label>
                      <div className="relative mt-1">
                        <Lock
                          className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                            passFieldErrors.newPassword ? 'text-red-500' : 'text-slate-400'
                          }`}
                        />
                        <input
                          id="dash-new-pass"
                          type="password"
                          value={newPassword}
                          onChange={(e) => {
                            setNewPassword(e.target.value);
                            if (passFieldErrors.newPassword) {
                              setPassFieldErrors((prev) => ({ ...prev, newPassword: '' }));
                            }
                          }}
                          placeholder="Mínimo 8 caracteres"
                          className={`w-full rounded-lg border py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 ${
                            passFieldErrors.newPassword
                              ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                              : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                          }`}
                        />
                      </div>
                      {passFieldErrors.newPassword && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          {passFieldErrors.newPassword}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="dash-confirm-pass"
                        className={`block text-xs font-medium ${
                          passFieldErrors.confirmNewPassword ? 'text-red-700' : 'text-slate-700'
                        }`}
                      >
                        Confirmar contraseña
                      </label>
                      <div className="relative mt-1">
                        <Lock
                          className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                            passFieldErrors.confirmNewPassword ? 'text-red-500' : 'text-slate-400'
                          }`}
                        />
                        <input
                          id="dash-confirm-pass"
                          type="password"
                          value={confirmNewPassword}
                          onChange={(e) => {
                            setConfirmNewPassword(e.target.value);
                            if (passFieldErrors.confirmNewPassword) {
                              setPassFieldErrors((prev) => ({ ...prev, confirmNewPassword: '' }));
                            }
                          }}
                          className={`w-full rounded-lg border py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 ${
                            passFieldErrors.confirmNewPassword
                              ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                              : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                          }`}
                        />
                      </div>
                      {passFieldErrors.confirmNewPassword && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          {passFieldErrors.confirmNewPassword}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={changingPass}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                    >
                      {changingPass ? 'Actualizando...' : 'Actualizar contraseña'}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
