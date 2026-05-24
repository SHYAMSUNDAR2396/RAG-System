'use client';

import Link from 'next/link';
import { useSession, signOut } from 'next-auth/react';
import { Sparkles, LayoutGrid, LogOut } from 'lucide-react';

/** Legacy sidebar — redirects users to notebooks dashboard. */
export function Sidebar({ className }: { className?: string }) {
  const { data: session } = useSession();

  return (
    <div className={className}>
      <div className="p-4 flex flex-col gap-4 bg-surface border-r border-outline-variant h-full">
        <Link href="/notebooks" className="flex items-center gap-2 text-on-surface">
          <Sparkles className="w-5 h-5 text-primary" />
          <span className="font-semibold">Research Studio</span>
        </Link>
        <Link
          href="/notebooks"
          className="flex items-center gap-2 text-sm text-on-surface-variant hover:text-primary"
        >
          <LayoutGrid className="w-4 h-4" />
          My notebooks
        </Link>
        {session?.user?.email && (
          <button
            onClick={() => signOut({ callbackUrl: '/auth/signin' })}
            className="mt-auto flex items-center gap-2 text-sm text-on-surface-variant hover:text-error"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}
