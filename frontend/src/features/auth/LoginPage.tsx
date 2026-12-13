import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { TextField } from '../../components/TextField';
import { showServerError } from '../../lib/server-errors';
import { useAuth } from './auth-context';
import type { Credentials } from './auth-context';
import { AuthLayout } from './AuthLayout';
import { loginSchema } from './schemas';

export function LoginPage() {
  const { login } = useAuth();
  const { state } = useLocation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Credentials>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const submit = handleSubmit((values) =>
    login(values).catch((error: unknown) =>
      showServerError(error, ['email', 'password'], setError),
    ),
  );

  return (
    <AuthLayout
      title="Log in"
      intro="Your next night out is a few clicks away."
      formError={errors.root?.message}
      footer={
        <>
          New here? {/* The state carries the page to return to. */}
          <Link to="/register" state={state} className="text-coral font-bold underline">
            Create an account
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="mt-6 space-y-4">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <button type="submit" className="btn-primary w-full" disabled={isSubmitting}>
          Log in
        </button>
      </form>
    </AuthLayout>
  );
}
