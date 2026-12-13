import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from './auth-context';

interface AuthLayoutProps {
  title: string;
  intro: string;
  /** The error that belongs to no single field. */
  formError?: string | undefined;
  children: ReactNode;
  footer: ReactNode;
}

/** The frame of the login and register pages. Signed-in users are sent on. */
export function AuthLayout({ title, intro, formError, children, footer }: AuthLayoutProps) {
  const { session } = useAuth();
  const from = (useLocation().state as { from?: string } | null)?.from;

  // This is also how both forms return to where the user came from.
  if (session.status === 'authenticated') {
    return <Navigate to={from ?? '/'} replace />;
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <p className="font-display text-coral text-center text-4xl font-extrabold">Marquee</p>
      <div className="border-line mt-6 rounded-3xl border bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-extrabold">{title}</h1>
        <p className="text-muted mt-1">{intro}</p>
        {formError && (
          <p role="alert" className="bg-coral/10 text-coral-dark mt-4 rounded-xl p-3 font-medium">
            {formError}
          </p>
        )}
        {children}
      </div>
      <p className="mt-4 text-center">{footer}</p>
    </main>
  );
}
