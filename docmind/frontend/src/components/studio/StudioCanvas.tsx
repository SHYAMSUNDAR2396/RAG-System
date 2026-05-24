'use client';

import { useMemo, useState } from 'react';
import { useAppStore } from '@/lib/store';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  GraduationCap,
  FileText,
  HelpCircle,
  Clock,
  Sparkles,
  Plus,
  Search,
  Pin,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';

const GUIDE_ACTIONS = [
  {
    id: 'study_guide' as const,
    label: 'Study Guide',
    icon: GraduationCap,
    color: 'text-primary',
  },
  {
    id: 'briefing' as const,
    label: 'Briefing Doc',
    icon: FileText,
    color: 'text-tertiary',
  },
  { id: 'faq' as const, label: 'FAQ', icon: HelpCircle, color: 'text-secondary' },
  {
    id: 'timeline' as const,
    label: 'Timeline',
    icon: Clock,
    color: 'text-on-primary-container',
  },
];

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).toUpperCase();
}

export function StudioCanvas({
  notebookId,
  token,
  className,
}: {
  notebookId: string;
  token?: string;
  className?: string;
}) {
  const {
    notes,
    noteSearch,
    setNoteSearch,
    addNote,
    retrievalMode,
  } = useAppStore();
  const [synthLoading, setSynthLoading] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    const q = noteSearch.toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  }, [notes, noteSearch]);

  const handleNewNote = async () => {
    if (!token) return;
    try {
      const note = await api.createNote(token, notebookId, {
        title: 'New insight',
        content: 'Capture your research findings here…',
      });
      addNote(note);
    } catch {
      toast.error('Failed to create note');
    }
  };

  const handleGuide = async (type: (typeof GUIDE_ACTIONS)[number]['id']) => {
    if (!token) return;
    setSynthLoading(type);
    const toastId = toast.loading('Generating…');
    try {
      const note = await api.synthesize(token, notebookId, type, retrievalMode);
      addNote(note);
      toast.success(`${note.title} created`, { id: toastId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Synthesis failed', {
        id: toastId,
      });
    } finally {
      setSynthLoading(null);
    }
  };

  return (
    <aside
      className={cn(
        'h-full overflow-y-auto custom-scrollbar bg-surface-container-lowest border-l border-outline-variant min-w-0 p-4',
        className
      )}
    >
      <header className="mb-4">
        <h1 className="text-sm font-semibold text-on-surface mb-1">Notebook Guide</h1>
        <p className="text-xs text-on-surface-variant">Synthesis tools & notes</p>
      </header>

      <section className="mb-4">
        <div className="rounded-2xl bg-gradient-to-br from-secondary-container to-surface-container-highest p-4 shadow-lg border border-outline-variant/20">
          <h3 className="text-xs font-semibold text-on-secondary-container mb-1">
            Audio Overview
          </h3>
          <p className="text-[10px] text-on-secondary-container/70 mb-3">
            Coming soon
          </p>
          <button
            disabled
            className="w-full bg-primary/50 text-on-primary text-[10px] font-semibold px-3 py-2 rounded-full cursor-not-allowed"
          >
            Generate
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-2 mb-4">
        {GUIDE_ACTIONS.map(({ id, label, icon: Icon, color }) => (
          <button
            key={id}
            onClick={() => handleGuide(id)}
            disabled={!token || synthLoading !== null}
            className="flex flex-col items-center gap-1.5 p-3 glass rounded-xl hover:bg-white/5 transition-all group active:scale-95 disabled:opacity-50"
          >
            {synthLoading === id ? (
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
            ) : (
              <Icon
                className={cn(
                  'w-5 h-5 group-hover:scale-110 transition-transform',
                  color
                )}
              />
            )}
            <span className="text-[10px] font-semibold text-on-surface text-center leading-tight">
              {label}
            </span>
          </button>
        ))}
      </section>

      <section>
        <div className="flex flex-col gap-2 mb-3">
          <h2 className="text-sm font-semibold text-on-surface">Notes</h2>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-outline" />
            <input
              type="search"
              placeholder="Search…"
              value={noteSearch}
              onChange={(e) => setNoteSearch(e.target.value)}
              className="w-full pl-7 pr-2 py-1.5 text-xs bg-surface-container border border-outline-variant/50 rounded-lg text-on-surface placeholder:text-outline focus:border-primary"
            />
          </div>
          <button
            onClick={handleNewNote}
            disabled={!token}
            className="flex items-center justify-center gap-1 text-primary text-xs font-semibold border border-primary/30 px-2 py-1.5 rounded-lg hover:bg-primary/5 transition-all active:scale-95 disabled:opacity-50"
          >
            <Plus className="w-3 h-3" />
            New Note
          </button>
        </div>

        {filteredNotes.length === 0 ? (
          <div className="glass rounded-xl p-6 text-center">
            <Sparkles className="w-8 h-8 text-primary mx-auto mb-2 opacity-60" />
            <p className="text-on-surface-variant text-xs">
              Use guide actions or add a note manually.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filteredNotes.map((note) => (
              <div
                key={note.id}
                className="bg-surface-container hover:bg-surface-container-high rounded-xl p-3 border border-outline-variant/30 transition-all shadow-sm group relative"
              >
                <button
                  type="button"
                  className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity text-on-surface-variant"
                >
                  <Pin className="w-3 h-3" />
                </button>
                <h4 className="text-sm font-semibold text-on-surface mb-2 pr-6 line-clamp-1">
                  {note.title}
                </h4>
                <p className="text-xs text-on-surface-variant line-clamp-3 mb-2 whitespace-pre-wrap">
                  {note.content}
                </p>
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-outline font-semibold tracking-wider">
                    {formatDate(note.createdAt)}
                  </span>
                  {note.aiGenerated && (
                    <Sparkles className="w-3 h-3 text-primary" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </aside>
  );
}
