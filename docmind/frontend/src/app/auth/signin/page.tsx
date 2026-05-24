'use client';

import { signIn } from 'next-auth/react';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AuthLayout,
  AuthField,
  AuthSubmitButton,
  AuthLink,
} from '@/components/auth/AuthLayout';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const res = await signIn('credentials', {
      redirect: false,
      email,
      password,
    });

    setLoading(false);

    if (res?.error) {
      setError('Invalid email or password');
    } else {
      router.push('/notebooks');
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back — continue your research"
      error={error}
      footer={
        <>
          Don&apos;t have an account?{' '}
          <AuthLink href="/auth/register">Create one</AuthLink>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <AuthSubmitButton label="Sign in" loading={loading} />
      </form>
    </AuthLayout>
  );
}
