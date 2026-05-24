'use client';

import { useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Plus, FileText, Link2, AlignLeft, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { SourceType } from '@/types';

const typeIcon: Record<SourceType, typeof FileText> = {
  file: FileText,
  url: Link2,
  text: AlignLeft,
};

export function SourcesSidebar({
  notebookId,
  token,
  className,
}: {
  notebookId: string;
  token?: string;
  className?: string;
}) {
  const {
    documents,
    setDocuments,
    removeDocument,
    selectedSourceIds,
    toggleSourceSelection,
    setAddSourceOpen,
  } = useAppStore();

  useEffect(() => {
    if (!token) return;
    api.getDocuments(token, notebookId).then(setDocuments).catch(() => {});
  }, [token, notebookId, setDocuments]);

  const handleDelete = async (docId: string) => {
    if (!token) return;
    try {
      await api.deleteDocument(token, notebookId, docId);
      removeDocument(docId);
      toast.success('Source removed');
    } catch {
      toast.error('Failed to remove source');
    }
  };

  return (
    <aside
      className={cn(
        'h-full flex flex-col px-3 pb-4 border-r border-outline-variant bg-surface min-w-0',
        className
      )}
    >
      <div className="flex items-center justify-between mb-4 px-2 pt-4">
        <h2 className="text-sm font-bold text-primary uppercase tracking-wider">Sources</h2>
        <button
          onClick={() => setAddSourceOpen(true)}
          disabled={!token}
          className="flex items-center gap-1 text-primary hover:bg-primary/10 px-2 py-1 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all active:scale-95 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2">
        {documents.length === 0 ? (
          <p className="text-sm text-on-surface-variant px-2 py-8 text-center">
            Add PDFs, URLs, or text — stored only in this notebook.
          </p>
        ) : (
          documents.map((doc) => {
            const selected = selectedSourceIds.has(doc.doc_id);
            const Icon = typeIcon[doc.source_type ?? 'file'];
            return (
              <div
                key={doc.doc_id}
                className={cn(
                  'group flex items-center gap-3 p-3 rounded-xl transition-all cursor-pointer border',
                  selected
                    ? 'bg-secondary-container border-l-4 border-l-primary border-outline-variant/20 shadow-lg'
                    : 'bg-surface-container hover:bg-surface-container-high border-transparent hover:border-primary/30'
                )}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggleSourceSelection(doc.doc_id)}
                  className="w-4 h-4 rounded border-outline-variant bg-transparent text-primary focus:ring-primary accent-primary"
                />
                <Icon className="w-4 h-4 shrink-0 text-on-surface-variant" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{doc.filename}</p>
                  <p className="text-[10px] text-on-surface-variant capitalize">
                    {doc.status === 'processing'
                      ? 'Processing…'
                      : doc.status === 'failed'
                        ? 'Failed'
                        : `${doc.chunk_count} chunks`}
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(doc.doc_id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-error transition-opacity"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-outline-variant px-2">
        <span className="text-xs text-on-surface-variant font-medium">
          {documents.length} {documents.length === 1 ? 'Source' : 'Sources'}
        </span>
      </div>
    </aside>
  );
}
