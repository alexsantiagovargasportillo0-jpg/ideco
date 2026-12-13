import { useEffect, useState } from 'react';
import { ApiRequestError, checkHealth, fetchCurrentUser } from './api/authClient';
import { AuthView } from './components/AuthView';
import { PrivateDashboard } from './components/PrivateDashboard';
import type { PublicUser } from './types/auth';

export default function App() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [databaseError, setDatabaseError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      try {
        const [healthResult, sessionResult] = await Promise.allSettled([
          checkHealth(),
          fetchCurrentUser(),
        ]);

        if (!active) return;

        if (healthResult.status === 'fulfilled') {
          const h = healthResult.value;
          if (!h.databaseConfigured) {
            setDatabaseError(
              'Falta agregar el secreto DATABASE_URL en Settings → Secrets (o en las variables de entorno de Vercel) con tu cadena de Neon PostgreSQL.'
            );
          } else if (!h.databaseConnected) {
            setDatabaseError(
              h.error ||
                'No se pudo conectar con PostgreSQL. Actualiza DATABASE_URL en Settings → Secrets.'
            );
          } else {
            setDatabaseError(null);
          }
        }

        if (sessionResult.status === 'fulfilled') {
          setUser(sessionResult.value.user);
        } else if (
          sessionResult.reason instanceof ApiRequestError &&
          sessionResult.reason.status === 503
        ) {
          setDatabaseError(sessionResult.reason.message);
        }
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    }

    void bootstrapSession();

    return () => {
      active = false;
    };
  }, []);

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-6">
        <div className="text-center space-y-2">
          <p className="text-lg font-bold tracking-tight text-slate-900">Mi Portal</p>
          <p className="text-sm text-slate-500">Verificando sesión...</p>
        </div>
      </div>
    );
  }

  if (user) {
    return <PrivateDashboard user={user} onLoggedOut={() => setUser(null)} />;
  }

  async function retryHealth() {
    try {
      const h = await checkHealth();
      if (!h.databaseConfigured) {
        setDatabaseError(
          'Falta agregar el secreto DATABASE_URL en Settings → Secrets (o en las variables de entorno de Vercel) con tu cadena de Neon PostgreSQL.'
        );
      } else if (!h.databaseConnected) {
        setDatabaseError(
          h.error ||
            'No se pudo conectar con PostgreSQL. Actualiza DATABASE_URL en Settings → Secrets.'
        );
      } else {
        setDatabaseError(null);
      }
    } catch {
      setDatabaseError('No se pudo verificar el estado de la base de datos.');
    }
  }

  return (
    <AuthView
      onAuthenticated={(authenticatedUser) => setUser(authenticatedUser)}
      databaseError={databaseError}
      onRetryHealth={retryHealth}
    />
  );
}
