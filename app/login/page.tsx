import { AuthShell } from '@/components/auth-shell';
import { safeNext } from '@/lib/safe-next';
import { googleConfigured } from '@/lib/google/oauth';
import { LoginForm } from './login-form';

export const metadata = { title: 'Sign in · Archy Studio' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <AuthShell>
      <LoginForm next={safeNext(next)} google={googleConfigured()} googleError={error?.slice(0, 200) ?? ''} />
    </AuthShell>
  );
}
