'use client';

import { useEffect, useState } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { Notebook } from '@/types';
import {
  Sparkles,
  Plus,
  LogOut,
  BookOpen,
  Loader2,
  Trash2,
  Pencil,
} from 'lucide-react';
import { toast } from 'sonner';

export default function NotebooksPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const token = session?.accessToken as string | undefined;

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/auth/signin');
      return;
    }
    if (status !== 'authenticated' || !token) return;

    setLoading(true);
    api
      .listNotebooks(token)
      .then(setNotebooks)
      .catch((e) => toast.error(e instanceof ApiError ? e.detail : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [status, token, router]);

  const handleCreate = async () => {
    if (!token) return;
    setCreating(true);
    try {
      const nb = await api.createNotebook(token);
      router.push(`/studio/${nb.notebook_id}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.detail : 'Could not create notebook');
      setCreating(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, notebookId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!token || !confirm('Delete this notebook and all its sources?')) return;
    try {
      await api.deleteNotebook(token, notebookId);
      setNotebooks((prev) => prev.filter((n) => n.notebook_id !== notebookId));
      toast.success('Notebook deleted');
    } catch {
      toast.error('Failed to delete');
    }
  };

  const startRename = (e: React.MouseEvent, nb: Notebook) => {
    e.preventDefault();
    e.stopPropagation();
    setEditingId(nb.notebook_id);
    setEditTitle(nb.title);
  };

  const saveRename = async (notebookId: string) => {
    if (!token || !editTitle.trim()) return;
    try {
      const updated = await api.updateNotebook(token, notebookId, editTitle.trim());
      setNotebooks((prev) =>
        prev.map((n) => (n.notebook_id === notebookId ? updated : n))
      );
      setEditingId(null);
      toast.success('Renamed');
    } catch {
      toast.error('Failed to rename');
    }
  };

  if (status === 'loading' || !token) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-surface overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-secondary-container/20 via-transparent to-primary/5" />

      <header className="relative z-10 flex items-center justify-between px-8 py-6 border-b border-outline-variant">
        <Link href="/notebooks" className="flex items-center gap-2 text-on-surface">
          <Sparkles className="w-5 h-5 text-primary" />
          <span className="text-lg font-bold">Research Studio</span>
        </Link>
        <div className="flex items-center gap-4">
          <span className="text-sm text-on-surface-variant hidden sm:inline">
            {session?.user?.email}
          </span>
          <button
            onClick={() => signOut({ callbackUrl: '/auth/signin' })}
            className="flex items-center gap-2 text-sm text-on-surface-variant hover:text-on-surface px-3 py-2 rounded-lg hover:bg-surface-container-high transition-all"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-8 py-12">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-semibold text-on-surface mb-1">Your notebooks</h1>
            <p className="text-sm text-on-surface-variant">
              Each notebook has its own sources and AI chat — fully isolated.
            </p>
          </div>
          <button
            onClick={handleCreate}
            disabled={creating}
            className="flex items-center gap-2 bg-primary text-on-primary font-semibold text-sm px-5 py-2.5 rounded-lg hover:bg-primary-fixed-dim transition-all active:scale-95 disabled:opacity-50 shadow-lg shadow-primary/20"
          >
            {creating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            New research
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
          </div>
        ) : notebooks.length === 0 ? (
          <div className="glass rounded-2xl p-16 text-center">
            <BookOpen className="w-12 h-12 text-primary mx-auto mb-4 opacity-60" />
            <h2 className="text-lg font-semibold text-on-surface mb-2">
              Start your first research
            </h2>
            <p className="text-sm text-on-surface-variant mb-6 max-w-md mx-auto">
              Create a notebook, add PDFs or links, and chat with an assistant that only
              sees your sources.
            </p>
            <button
              onClick={handleCreate}
              disabled={creating}
              className="inline-flex items-center gap-2 bg-primary text-on-primary font-semibold text-sm px-6 py-3 rounded-lg hover:bg-primary-fixed-dim transition-all"
            >
              <Plus className="w-4 h-4" />
              Create notebook
            </button>
          </div>
        ) : (
          <ul className="grid gap-3">
            {notebooks.map((nb) => (
              <li key={nb.notebook_id} className="relative group">
                {editingId === nb.notebook_id ? (
                  <div className="glass rounded-xl px-6 py-4 flex gap-2 border border-primary/40">
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="flex-1 bg-surface-container-high border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveRename(nb.notebook_id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                    />
                    <button
                      onClick={() => saveRename(nb.notebook_id)}
                      className="text-sm text-primary font-semibold px-3"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <Link
                    href={`/studio/${nb.notebook_id}`}
                    className="flex items-center justify-between glass rounded-xl px-6 py-4 hover:bg-white/5 border border-outline-variant/30 transition-all"
                  >
                    <div className="min-w-0 flex-1 pr-4">
                      <p className="font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                        {nb.title}
                      </p>
                      <p className="text-xs text-on-surface-variant mt-1">
                        Updated {new Date(nb.updated_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => startRename(e, nb)}
                        className="p-2 text-on-surface-variant hover:text-primary rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Rename"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, nb.notebook_id)}
                        className="p-2 text-on-surface-variant hover:text-error rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <BookOpen className="w-5 h-5 text-on-surface-variant ml-1" />
                    </div>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
