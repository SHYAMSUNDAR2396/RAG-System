'use client';

import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { ReactNode } from 'react';

const inputClass =
  'w-full bg-surface-container-high border border-outline-variant/50 rounded-lg px-4 py-3 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all';

export function AuthField({
  id,
  label,
  type,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wider mb-2">
        {label}
      </label>
      <input
        id={id}
        type={type}
        required
        autoComplete={autoComplete}
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export { inputClass };

export function AuthLayout({
  title,
  subtitle,
  error,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  error?: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-surface overflow-hidden px-4">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-secondary-container/20 via-transparent to-primary/5" />
      <div className="pointer-events-none absolute top-1/4 left-1/4 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute bottom-1/4 right-1/4 h-48 w-48 rounded-full bg-tertiary/10 blur-3xl" />

      <div className="relative z-10 w-full max-w-md">
        <Link
          href="/"
          className="mb-8 flex items-center justify-center gap-2 text-on-surface hover:text-primary transition-colors"
        >
          <Sparkles className="h-5 w-5 text-primary" />
          <span className="text-lg font-bold tracking-tight">Research Studio</span>
        </Link>

        <div className="glass rounded-2xl p-8 shadow-2xl border border-outline-variant/30">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-semibold text-on-surface mb-2">{title}</h1>
            <p className="text-sm text-on-surface-variant">{subtitle}</p>
          </div>

          {error && (
            <div className="mb-6 rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-sm text-error text-center">
              {error}
            </div>
          )}

          {children}

          <div className="mt-6 text-center text-sm text-on-surface-variant">{footer}</div>
        </div>

        <p className="mt-6 text-center text-xs text-outline">
          DocMind · AI-native research environment
        </p>
      </div>
    </div>
  );
}

export function AuthSubmitButton({
  label,
  loading,
}: {
  label: string;
  loading?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full mt-2 flex items-center justify-center gap-2 rounded-lg bg-primary text-on-primary font-semibold text-sm py-3 hover:bg-primary-fixed-dim transition-all active:scale-[0.98] disabled:opacity-50 shadow-lg shadow-primary/20"
    >
      {loading ? (
        <span className="h-4 w-4 rounded-full border-2 border-on-primary/30 border-t-on-primary animate-spin" />
      ) : (
        label
      )}
    </button>
  );
}

export function AuthLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-primary font-semibold hover:text-primary-fixed-dim transition-colors">
      {children}
    </Link>
  );
}
