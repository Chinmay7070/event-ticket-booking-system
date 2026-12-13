import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { TextField } from '../../components/TextField';
import { showServerError } from '../../lib/server-errors';
import { useAuth } from './auth-context';
import type { Registration } from './auth-context';
import { AuthLayout } from './AuthLayout';
import { registerSchema } from './schemas';

export function RegisterPage() {
  const { register: createAccount } = useAuth();
  const { state } = useLocation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Registration>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const submit = handleSubmit((values) =>
    createAccount(values).catch((error: unknown) =>
      showServerError(error, ['name', 'email', 'password'], setError, {
        codes: { EMAIL_TAKEN: 'email' },
      }),
    ),
  );

  return (
    <AuthLayout
      title="Create your account"
      intro="Book concerts, matches, talks and plays."
      formError={errors.root?.message}
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={state} className="text-coral font-bold underline">
            Log in
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="mt-6 space-y-4">
        <TextField
          label="Name"
          autoComplete="name"
          error={errors.name?.message}
          {...register('name')}
        />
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
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <button type="submit" className="btn-primary w-full" disabled={isSubmitting}>
          Create account
        </button>
      </form>
    </AuthLayout>
  );
}
