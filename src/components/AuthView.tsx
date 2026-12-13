import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  ApiRequestError,
  confirmPasswordReset,
  createInscripcion,
  loginUser,
  registerUser,
  requestPasswordReset,
} from '../api/authClient';
import type { PublicUser } from '../types/auth';

type AuthMode = 'login' | 'register' | 'enroll' | 'recover';
type RecoverStep = 'request' | 'confirm';

interface AuthViewProps {
  onAuthenticated: (user: PublicUser) => void;
  databaseError: string | null;
  onRetryHealth: () => Promise<void>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const PROGRAMAS_DISPONIBLES = [
  'Desarrollo Web Full-Stack',
  'Ingeniería de Datos y PostgreSQL',
  'Arquitectura Cloud y Seguridad',
  'Diseño de Interfaces Modernas',
];

export function AuthView({ onAuthenticated, databaseError, onRetryHealth }: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [recoverStep, setRecoverStep] = useState<RecoverStep>('request');

  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [codigo, setCodigo] = useState('');
  const [nuevaPassword, setNuevaPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [programa, setPrograma] = useState(PROGRAMAS_DISPONIBLES[0]);
  const [telefono, setTelefono] = useState('');
  const [comentarios, setComentarios] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setFormError(null);
    setFieldErrors({});
    if (nextMode !== 'login') {
      setSuccessMessage(null);
    }
    if (nextMode === 'recover') {
      setRecoverStep('request');
      setCodigo('');
      setNuevaPassword('');
      setConfirmarPassword('');
    }
    setPassword('');
  }

  function validateClient(): boolean {
    const errors: Record<string, string> = {};
    const cleanEmail = correo.trim().toLowerCase();

    if (!cleanEmail) {
      errors.correo = 'El correo electrónico es obligatorio.';
    } else if (!EMAIL_PATTERN.test(cleanEmail)) {
      errors.correo = 'Ingresa un correo electrónico válido.';
    }

    if (mode === 'register') {
      const cleanName = nombre.trim();
      if (!cleanName) {
        errors.nombre = 'El nombre es obligatorio.';
      } else if (cleanName.length < 2) {
        errors.nombre = 'El nombre debe tener al menos 2 caracteres.';
      }
    }

    if (mode === 'enroll') {
      const cleanName = nombre.trim();
      if (!cleanName) {
        errors.nombreCompleto = 'El nombre completo es obligatorio.';
      } else if (cleanName.length < 2) {
        errors.nombreCompleto = 'El nombre debe tener al menos 2 caracteres.';
      }
      if (!programa.trim()) {
        errors.programa = 'Selecciona un programa para la inscripción.';
      }
    }

    if (mode === 'login' || mode === 'register') {
      if (!password) {
        errors.password = 'La contraseña es obligatoria.';
      } else if (mode === 'register') {
        if (password.length < 8) {
          errors.password = 'La contraseña debe tener al menos 8 caracteres.';
        } else if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(password) || !/\d/.test(password)) {
          errors.password = 'Incluye al menos una letra y un número.';
        }
      }
    }

    if (mode === 'recover' && recoverStep === 'confirm') {
      if (!/^\d{6}$/.test(codigo.trim())) {
        errors.codigo = 'Ingresa el código numérico de 6 dígitos.';
      }
      if (!nuevaPassword) {
        errors.nuevaPassword = 'Ingresa tu nueva contraseña.';
      } else if (nuevaPassword.length < 8) {
        errors.nuevaPassword = 'La contraseña debe tener al menos 8 caracteres.';
      } else if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(nuevaPassword) || !/\d/.test(nuevaPassword)) {
        errors.nuevaPassword = 'Incluye al menos una letra y un número.';
      }
      if (nuevaPassword && confirmarPassword !== nuevaPassword) {
        errors.confirmarPassword = 'Las contraseñas no coinciden.';
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError('Revisa los campos marcados antes de continuar.');
      return false;
    }
    return true;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    if (!validateClient()) {
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await registerUser({
          nombre: nombre.trim(),
          correo: correo.trim().toLowerCase(),
          password,
        });
        setMode('login');
        setNombre('');
        setPassword('');
        setFieldErrors({});
        setSuccessMessage(res.message);
      } else if (mode === 'enroll') {
        const res = await createInscripcion({
          nombreCompleto: nombre.trim(),
          correo: correo.trim().toLowerCase(),
          programa: programa.trim(),
          telefono: telefono.trim() || undefined,
          comentarios: comentarios.trim() || undefined,
        });
        setTelefono('');
        setComentarios('');
        setFieldErrors({});
        setSuccessMessage(
          `${res.message} Folio #${res.solicitud.id} registrado para ${res.solicitud.programa}.`
        );
      } else if (mode === 'recover') {
        if (recoverStep === 'request') {
          const res = await requestPasswordReset(correo.trim().toLowerCase());
          setRecoverStep('confirm');
          setFieldErrors({});
          setSuccessMessage(res.message);
        } else {
          const res = await confirmPasswordReset({
            correo: correo.trim().toLowerCase(),
            codigo: codigo.trim(),
            nuevaPassword,
          });
          setMode('login');
          setRecoverStep('request');
          setCodigo('');
          setNuevaPassword('');
          setConfirmarPassword('');
          setPassword('');
          setFieldErrors({});
          setSuccessMessage(res.message);
        }
      } else {
        const res = await loginUser({
          correo: correo.trim().toLowerCase(),
          password,
        });
        onAuthenticated(res.user);
      }
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setFormError('Ocurrió un error inesperado. Inténtalo de nuevo.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#inicio"
            onClick={(e) => {
              e.preventDefault();
              switchMode('login');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Mi Portal
          </a>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#arquitectura"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Seguridad
            </a>
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                mode === 'login' ? 'text-slate-900 underline underline-offset-4' : ''
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                mode === 'register' ? 'text-slate-900 underline underline-offset-4' : ''
              }`}
            >
              Registro
            </button>
            <button
              type="button"
              onClick={() => switchMode('enroll')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                mode === 'enroll' ? 'text-slate-900 underline underline-offset-4' : ''
              }`}
            >
              Inscripciones
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors whitespace-nowrap shrink-0"
            >
              {mode === 'login' ? 'Crear cuenta' : 'Iniciar sesión'}
            </button>
          </div>
        </div>
      </header>

      <main id="inicio" className="flex-1 flex items-center">
        <div className="mx-auto w-full max-w-6xl px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            <section aria-labelledby="portal-hero-title" className="lg:col-span-6 space-y-8">
              <div className="space-y-4">
                <p className="text-sm font-medium text-blue-700">Acceso privado · PostgreSQL</p>
                <h1
                  id="portal-hero-title"
                  className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-tight"
                >
                  Tu espacio privado para gestionar accesos y solicitudes de inscripción.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Crea tu cuenta personal, inicia sesión para abrir tu panel privado o envía una
                  solicitud de inscripción respaldada directamente en la base de datos.
                </p>
              </div>

              <div id="arquitectura" className="divide-y divide-slate-200 border-t border-b border-slate-200">
                <div className="py-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    01. Credenciales protegidas en el servidor
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Las contraseñas se cifran con bcrypt antes de guardarse en la tabla de usuarios y
                    cuentan con recuperación segura mediante códigos de un solo uso.
                  </p>
                </div>
                <div className="py-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    02. Bitácora automática de inicios de sesión
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Cada ingreso válido registra la fecha, hora y dispositivo asociado a tu usuario
                    para tu auditoría personal.
                  </p>
                </div>
                <div className="py-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    03. Solicitudes de inscripción centralizadas
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Registra y consulta tus solicitudes de inscripción con seguimiento de estado y
                    folio único en PostgreSQL.
                  </p>
                </div>
              </div>
            </section>

            <section className="lg:col-span-6 lg:pl-6">
              <div className="mx-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
                {mode !== 'recover' ? (
                  <div
                    role="tablist"
                    aria-label="Modo del portal"
                    className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'login'}
                      onClick={() => switchMode('login')}
                      className={`rounded-md px-2.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                        mode === 'login'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Iniciar sesión
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'register'}
                      onClick={() => switchMode('register')}
                      className={`rounded-md px-2.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                        mode === 'register'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Crear cuenta
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'enroll'}
                      onClick={() => switchMode('enroll')}
                      className={`rounded-md px-2.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                        mode === 'enroll'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Inscripción
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Volver a iniciar sesión</span>
                  </button>
                )}

                <div className="mt-6">
                  <h2 className="text-xl font-semibold text-slate-900">
                    {mode === 'login'
                      ? 'Accede a Mi Portal'
                      : mode === 'register'
                        ? 'Registra tu cuenta'
                        : mode === 'enroll'
                          ? 'Solicitar inscripción'
                          : recoverStep === 'request'
                            ? 'Recuperar contraseña'
                            : 'Establecer nueva contraseña'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {mode === 'login'
                      ? 'Ingresa tu correo y contraseña para abrir tu panel privado.'
                      : mode === 'register'
                        ? 'Completa tus datos para crear un nuevo usuario en el portal.'
                        : mode === 'enroll'
                          ? 'Envía tu solicitud para quedar registrado en la base de datos.'
                          : recoverStep === 'request'
                            ? 'Ingresa tu correo para enviarte un código de verificación de 6 dígitos.'
                            : 'Ingresa el código recibido en tu correo y tu nueva contraseña.'}
                  </p>
                </div>

                {databaseError && (
                  <div
                    role="alert"
                    className="mt-5 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>{databaseError}</span>
                    </div>
                    <div className="pl-6">
                      <button
                        type="button"
                        onClick={() => void onRetryHealth()}
                        className="text-xs font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700"
                      >
                        Verificar conexión
                      </button>
                    </div>
                  </div>
                )}

                {successMessage && (
                  <div
                    role="status"
                    className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{successMessage}</span>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                    <span>{formError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
                  {(mode === 'register' || mode === 'enroll') && (
                    <div>
                      <label
                        htmlFor="nombre"
                        className={`block text-sm font-medium ${
                          fieldErrors.nombre || fieldErrors.nombreCompleto
                            ? 'text-red-700'
                            : 'text-slate-800'
                        }`}
                      >
                        Nombre completo
                      </label>
                      <div className="relative mt-1.5">
                        <User
                          className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                            fieldErrors.nombre || fieldErrors.nombreCompleto
                              ? 'text-red-500'
                              : 'text-slate-400'
                          }`}
                        />
                        <input
                          id="nombre"
                          name="nombre"
                          type="text"
                          autoComplete="name"
                          required
                          value={nombre}
                          onChange={(e) => {
                            setNombre(e.target.value);
                            if (fieldErrors.nombre || fieldErrors.nombreCompleto) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                nombre: '',
                                nombreCompleto: '',
                              }));
                            }
                          }}
                          placeholder="Ej. Ana García"
                          aria-invalid={Boolean(fieldErrors.nombre || fieldErrors.nombreCompleto)}
                          className={`w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                            fieldErrors.nombre || fieldErrors.nombreCompleto
                              ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                              : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                          }`}
                        />
                      </div>
                      {(fieldErrors.nombre || fieldErrors.nombreCompleto) && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          {fieldErrors.nombre || fieldErrors.nombreCompleto}
                        </p>
                      )}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="correo"
                      className={`block text-sm font-medium ${
                        fieldErrors.correo ? 'text-red-700' : 'text-slate-800'
                      }`}
                    >
                      Correo electrónico
                    </label>
                    <div className="relative mt-1.5">
                      <Mail
                        className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                          fieldErrors.correo ? 'text-red-500' : 'text-slate-400'
                        }`}
                      />
                      <input
                        id="correo"
                        name="correo"
                        type="email"
                        autoComplete="email"
                        required
                        value={correo}
                        onChange={(e) => {
                          setCorreo(e.target.value);
                          if (fieldErrors.correo) {
                            setFieldErrors((prev) => ({ ...prev, correo: '' }));
                          }
                        }}
                        placeholder="nombre@ejemplo.com"
                        aria-invalid={Boolean(fieldErrors.correo)}
                        className={`w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                          fieldErrors.correo
                            ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                            : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                        }`}
                      />
                    </div>
                    {fieldErrors.correo && (
                      <p className="mt-1 text-xs font-medium text-red-700">{fieldErrors.correo}</p>
                    )}
                  </div>

                  {mode === 'enroll' && (
                    <>
                      <div>
                        <label
                          htmlFor="programa"
                          className={`block text-sm font-medium ${
                            fieldErrors.programa ? 'text-red-700' : 'text-slate-800'
                          }`}
                        >
                          Programa de interés
                        </label>
                        <div className="relative mt-1.5">
                          <BookOpen className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <select
                            id="programa"
                            name="programa"
                            value={programa}
                            onChange={(e) => {
                              setPrograma(e.target.value);
                              if (fieldErrors.programa) {
                                setFieldErrors((prev) => ({ ...prev, programa: '' }));
                              }
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          >
                            {PROGRAMAS_DISPONIBLES.map((item) => (
                              <option key={item} value={item}>
                                {item}
                              </option>
                            ))}
                          </select>
                        </div>
                        {fieldErrors.programa && (
                          <p className="mt-1 text-xs font-medium text-red-700">
                            {fieldErrors.programa}
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="telefono" className="block text-sm font-medium text-slate-800">
                          Teléfono de contacto (opcional)
                        </label>
                        <div className="relative mt-1.5">
                          <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            id="telefono"
                            name="telefono"
                            type="tel"
                            autoComplete="tel"
                            value={telefono}
                            onChange={(e) => {
                              setTelefono(e.target.value);
                              if (fieldErrors.telefono) {
                                setFieldErrors((prev) => ({ ...prev, telefono: '' }));
                              }
                            }}
                            placeholder="Ej. +52 55 1234 5678"
                            aria-invalid={Boolean(fieldErrors.telefono)}
                            className={`w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                              fieldErrors.telefono
                                ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                                : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                            }`}
                          />
                        </div>
                        {fieldErrors.telefono && (
                          <p className="mt-1 text-xs font-medium text-red-700">
                            {fieldErrors.telefono}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="comentarios"
                          className="block text-sm font-medium text-slate-800"
                        >
                          Comentarios adicionales (opcional)
                        </label>
                        <textarea
                          id="comentarios"
                          name="comentarios"
                          rows={2}
                          value={comentarios}
                          onChange={(e) => setComentarios(e.target.value)}
                          placeholder="Horario preferido o dudas sobre la inscripción"
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      </div>
                    </>
                  )}

                  {(mode === 'login' || mode === 'register') && (
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="password"
                          className={`block text-sm font-medium ${
                            fieldErrors.password ? 'text-red-700' : 'text-slate-800'
                          }`}
                        >
                          Contraseña
                        </label>
                        {mode === 'login' && (
                          <button
                            type="button"
                            onClick={() => switchMode('recover')}
                            className="text-xs font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2"
                          >
                            ¿Olvidaste tu contraseña?
                          </button>
                        )}
                      </div>
                      <div className="relative mt-1.5">
                        <Lock
                          className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                            fieldErrors.password ? 'text-red-500' : 'text-slate-400'
                          }`}
                        />
                        <input
                          id="password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                          required
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (fieldErrors.password) {
                              setFieldErrors((prev) => ({ ...prev, password: '' }));
                            }
                          }}
                          placeholder={
                            mode === 'register'
                              ? 'Mínimo 8 caracteres, letras y números'
                              : 'Tu contraseña'
                          }
                          aria-invalid={Boolean(fieldErrors.password)}
                          className={`w-full rounded-lg border py-2.5 pl-9 pr-10 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                            fieldErrors.password
                              ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                              : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {fieldErrors.password && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          {fieldErrors.password}
                        </p>
                      )}
                    </div>
                  )}

                  {mode === 'recover' && recoverStep === 'confirm' && (
                    <>
                      <div>
                        <label
                          htmlFor="codigo"
                          className={`block text-sm font-medium ${
                            fieldErrors.codigo ? 'text-red-700' : 'text-slate-800'
                          }`}
                        >
                          Código de verificación (6 dígitos)
                        </label>
                        <div className="relative mt-1.5">
                          <KeyRound
                            className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                              fieldErrors.codigo ? 'text-red-500' : 'text-slate-400'
                            }`}
                          />
                          <input
                            id="codigo"
                            name="codigo"
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            value={codigo}
                            onChange={(e) => {
                              setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6));
                              if (fieldErrors.codigo) {
                                setFieldErrors((prev) => ({ ...prev, codigo: '' }));
                              }
                            }}
                            placeholder="123456"
                            aria-invalid={Boolean(fieldErrors.codigo)}
                            className={`w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm font-mono tracking-widest placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                              fieldErrors.codigo
                                ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                                : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                            }`}
                          />
                        </div>
                        {fieldErrors.codigo && (
                          <p className="mt-1 text-xs font-medium text-red-700">
                            {fieldErrors.codigo}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="nuevaPassword"
                          className={`block text-sm font-medium ${
                            fieldErrors.nuevaPassword ? 'text-red-700' : 'text-slate-800'
                          }`}
                        >
                          Nueva contraseña
                        </label>
                        <div className="relative mt-1.5">
                          <Lock
                            className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                              fieldErrors.nuevaPassword ? 'text-red-500' : 'text-slate-400'
                            }`}
                          />
                          <input
                            id="nuevaPassword"
                            name="nuevaPassword"
                            type={showNewPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            value={nuevaPassword}
                            onChange={(e) => {
                              setNuevaPassword(e.target.value);
                              if (fieldErrors.nuevaPassword) {
                                setFieldErrors((prev) => ({ ...prev, nuevaPassword: '' }));
                              }
                            }}
                            placeholder="Mínimo 8 caracteres, letras y números"
                            aria-invalid={Boolean(fieldErrors.nuevaPassword)}
                            className={`w-full rounded-lg border py-2.5 pl-9 pr-10 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                              fieldErrors.nuevaPassword
                                ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                                : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword((prev) => !prev)}
                            aria-label={showNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-blue-600"
                          >
                            {showNewPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        {fieldErrors.nuevaPassword && (
                          <p className="mt-1 text-xs font-medium text-red-700">
                            {fieldErrors.nuevaPassword}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="confirmarPassword"
                          className={`block text-sm font-medium ${
                            fieldErrors.confirmarPassword ? 'text-red-700' : 'text-slate-800'
                          }`}
                        >
                          Confirmar nueva contraseña
                        </label>
                        <div className="relative mt-1.5">
                          <Lock
                            className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                              fieldErrors.confirmarPassword ? 'text-red-500' : 'text-slate-400'
                            }`}
                          />
                          <input
                            id="confirmarPassword"
                            name="confirmarPassword"
                            type={showNewPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            value={confirmarPassword}
                            onChange={(e) => {
                              setConfirmarPassword(e.target.value);
                              if (fieldErrors.confirmarPassword) {
                                setFieldErrors((prev) => ({ ...prev, confirmarPassword: '' }));
                              }
                            }}
                            placeholder="Repite tu nueva contraseña"
                            aria-invalid={Boolean(fieldErrors.confirmarPassword)}
                            className={`w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                              fieldErrors.confirmarPassword
                                ? 'border-red-500 bg-red-50/50 text-red-950 focus:border-red-600 focus:ring-red-500/25'
                                : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-600/20'
                            }`}
                          />
                        </div>
                        {fieldErrors.confirmarPassword && (
                          <p className="mt-1 text-xs font-medium text-red-700">
                            {fieldErrors.confirmarPassword}
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {submitting
                        ? mode === 'login'
                          ? 'Verificando acceso...'
                          : mode === 'register'
                            ? 'Creando cuenta...'
                            : mode === 'enroll'
                              ? 'Enviando solicitud...'
                              : recoverStep === 'request'
                                ? 'Enviando código...'
                                : 'Actualizando contraseña...'
                        : mode === 'login'
                          ? 'Iniciar sesión'
                          : mode === 'register'
                            ? 'Crear cuenta'
                            : mode === 'enroll'
                              ? 'Enviar solicitud'
                              : recoverStep === 'request'
                                ? 'Enviar código de recuperación'
                                : 'Restablecer contraseña'}
                    </span>
                  </button>
                </form>

                {mode === 'recover' ? (
                  <p className="mt-5 text-center text-xs text-slate-500">
                    {recoverStep === 'request' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRecoverStep('confirm');
                          setFormError(null);
                          setFieldErrors({});
                        }}
                        className="font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2"
                      >
                        Ya tengo un código de 6 dígitos
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRecoverStep('request');
                          setFormError(null);
                          setFieldErrors({});
                        }}
                        className="font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2"
                      >
                        Solicitar un código nuevo
                      </button>
                    )}
                  </p>
                ) : (
                  <p className="mt-5 text-center text-xs text-slate-500">
                    {mode === 'login' ? '¿Aún no tienes cuenta? ' : '¿Ya tienes una cuenta? '}
                    <button
                      type="button"
                      onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                      className="font-medium text-blue-700 hover:text-blue-800 underline underline-offset-2"
                    >
                      {mode === 'login' ? 'Regístrate aquí' : 'Inicia sesión'}
                    </button>
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
