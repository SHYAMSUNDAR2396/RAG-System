'use client';

import { useRouter } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { useAppStore } from '@/lib/store';
import { useNotebookData } from '@/hooks/useNotebookData';
import { api } from '@/lib/api';
import { SourcesSidebar } from './SourcesSidebar';
import { StudioCanvas } from './StudioCanvas';
import { ChatSidebar } from './ChatSidebar';
import { AddSourceModal } from './AddSourceModal';
import { Share2, Settings, Pencil, LogOut, LayoutGrid, Plus } from 'lucide-react';
import { toast } from 'sonner';
import Link from 'next/link';

export function ResearchStudio({ notebookId }: { notebookId: string }) {
  const router = useRouter();
  const { data: session } = useSession();
  const { token } = useNotebookData(notebookId);
  const { notebookTitle, setNotebookTitle } = useAppStore();

  const handleTitleBlur = async () => {
    if (!token) return;
    try {
      await api.updateNotebook(token, notebookId, notebookTitle);
    } catch {
      toast.error('Failed to save title');
    }
  };

  const handleNewNotebook = async () => {
    if (!token) return;
    try {
      const nb = await api.createNotebook(token);
      router.push(`/studio/${nb.notebook_id}`);
    } catch {
      toast.error('Could not create notebook');
    }
  };

  return (
    <div className="h-screen flex flex-col bg-surface overflow-hidden">
      <header className="flex justify-between items-center w-full px-canvas-margin h-16 border-b border-outline-variant z-50 shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <Link
            href="/notebooks"
            className="text-sm font-semibold text-primary hover:text-primary-fixed-dim shrink-0"
          >
            Research Studio
          </Link>
          <div className="h-6 w-px bg-outline-variant hidden sm:block" />
          <div className="flex items-center gap-2 min-w-0 group">
            <input
              type="text"
              value={notebookTitle}
              onChange={(e) => setNotebookTitle(e.target.value)}
              onBlur={handleTitleBlur}
              className="bg-transparent border-none text-on-surface font-medium text-base truncate focus:outline-none focus:ring-0 max-w-[280px] sm:max-w-md"
            />
            <Pencil className="w-4 h-4 text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </div>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            onClick={handleNewNotebook}
            className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high text-sm transition-all active:scale-95"
          >
            <Plus className="w-4 h-4" />
            New
          </button>
          <Link
            href="/notebooks"
            className="p-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-all"
            title="All notebooks"
          >
            <LayoutGrid className="w-5 h-5" />
          </Link>
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              toast.success('Link copied');
            }}
            className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-all active:scale-95"
          >
            <Share2 className="w-4 h-4" />
            <span className="text-sm font-medium">Share</span>
          </button>
          <button
            className="p-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-all active:scale-95"
            title="Settings"
          >
            <Settings className="w-5 h-5" />
          </button>
          <button
            onClick={() => signOut({ callbackUrl: '/auth/signin' })}
            className="p-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-all"
            title={session?.user?.email || 'Sign out'}
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        <SourcesSidebar notebookId={notebookId} token={token} className="w-[15%] shrink-0" />
        <ChatSidebar notebookId={notebookId} token={token} className="w-[70%] shrink-0" />
        <StudioCanvas notebookId={notebookId} token={token} className="w-[15%] shrink-0" />
      </div>

      <AddSourceModal notebookId={notebookId} token={token} />
    </div>
  );
}
