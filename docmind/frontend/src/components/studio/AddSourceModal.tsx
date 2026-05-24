'use client';

import { useState } from 'react';
import { useAppStore } from '@/lib/store';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  X, Upload, Link2, FileText, Loader2, CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';

type Tab = 'file' | 'url' | 'text';

export function AddSourceModal({
  notebookId,
  token,
}: {
  notebookId: string;
  token?: string;
}) {
  const { addSourceOpen, setAddSourceOpen, addDocument } = useAppStore();
  const [tab, setTab] = useState<Tab>('file');
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [urlTitle, setUrlTitle] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');

  if (!addSourceOpen) return null;

  const close = () => {
    setAddSourceOpen(false);
    setFile(null);
    setUrl('');
    setUrlTitle('');
    setTextTitle('');
    setTextContent('');
    setTab('file');
  };

  const handleFileUpload = async () => {
    if (!file || !token) return;
    const tempId = `pending-${Date.now()}`;
    addDocument({
      doc_id: tempId,
      filename: file.name,
      chunk_count: 0,
      uploaded_at: new Date().toISOString(),
      source_type: 'file',
      status: 'processing',
    });
    setLoading(true);
    const id = toast.loading('Processing source…');
    try {
      const doc = await api.uploadDocument(token, notebookId, file);
      useAppStore.getState().removeDocument(tempId);
      addDocument(doc);
      toast.success(`${doc.chunk_count} chunks indexed`, { id });
      close();
    } catch (e: unknown) {
      useAppStore.getState().removeDocument(tempId);
      toast.error(e instanceof Error ? e.message : 'Upload failed', { id });
    } finally {
      setLoading(false);
    }
  };

  const handleUrl = async () => {
    if (!url.trim() || !token) return;
    setLoading(true);
    const id = toast.loading('Scraping URL…');
    try {
      const doc = await api.ingestUrl(
        token,
        notebookId,
        url.trim(),
        urlTitle.trim() || undefined
      );
      addDocument(doc);
      toast.success('URL ingested', { id });
      close();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'URL ingest failed', { id });
    } finally {
      setLoading(false);
    }
  };

  const handleText = async () => {
    if (!textTitle.trim() || textContent.length < 10 || !token) return;
    setLoading(true);
    const id = toast.loading('Indexing text…');
    try {
      const doc = await api.ingestText(
        token,
        notebookId,
        textTitle.trim(),
        textContent
      );
      addDocument(doc);
      toast.success('Text source added', { id });
      close();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Text ingest failed', { id });
    } finally {
      setLoading(false);
    }
  };

  const tabs: { id: Tab; label: string; icon: typeof Upload }[] = [
    { id: 'file', label: 'Upload', icon: Upload },
    { id: 'url', label: 'Link', icon: Link2 },
    { id: 'text', label: 'Text', icon: FileText },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="glass w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/40">
          <h2 className="text-lg font-semibold text-on-surface">Add Source</h2>
          <button onClick={close} className="p-1 text-on-surface-variant hover:text-on-surface">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-outline-variant/30 px-4">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={cn(
                'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors',
                tab === id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              )}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {tab === 'file' && (
            <div className="space-y-4">
              {!file ? (
                <label className="flex flex-col items-center gap-3 p-8 border-2 border-dashed border-outline-variant rounded-xl cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all">
                  <Upload className="w-8 h-8 text-primary" />
                  <span className="text-sm text-on-surface-variant">PDF, DOCX, PPTX, HTML, MD, TXT</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.docx,.pptx,.html,.md,.txt"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              ) : (
                <div className="flex items-center gap-3 p-4 bg-surface-container rounded-xl">
                  <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
                  <span className="text-sm truncate flex-1">{file.name}</span>
                  <button onClick={() => setFile(null)} className="text-on-surface-variant hover:text-error">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              <p className="text-xs text-on-surface-variant">
                Docling pipeline: chunk → embed → ChromaDB
              </p>
            </div>
          )}

          {tab === 'url' && (
            <div className="space-y-3">
              <input
                type="url"
                placeholder="https://example.com/article"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="w-full bg-surface-container-high border border-outline-variant/50 rounded-lg px-4 py-3 text-sm text-on-surface placeholder:text-outline focus:border-primary"
              />
              <input
                type="text"
                placeholder="Display title (optional)"
                value={urlTitle}
                onChange={(e) => setUrlTitle(e.target.value)}
                className="w-full bg-surface-container-high border border-outline-variant/50 rounded-lg px-4 py-3 text-sm text-on-surface placeholder:text-outline focus:border-primary"
              />
            </div>
          )}

          {tab === 'text' && (
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Source title"
                value={textTitle}
                onChange={(e) => setTextTitle(e.target.value)}
                className="w-full bg-surface-container-high border border-outline-variant/50 rounded-lg px-4 py-3 text-sm text-on-surface placeholder:text-outline focus:border-primary"
              />
              <textarea
                placeholder="Paste research notes or excerpts…"
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                rows={6}
                className="w-full bg-surface-container-high border border-outline-variant/50 rounded-lg px-4 py-3 text-sm text-on-surface placeholder:text-outline focus:border-primary resize-none"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-outline-variant/30 bg-surface-container/50">
          <button
            onClick={close}
            disabled={loading}
            className="px-4 py-2 text-sm text-on-surface-variant hover:text-on-surface rounded-lg"
          >
            Cancel
          </button>
          <button
            disabled={loading}
            onClick={() => {
              if (tab === 'file') handleFileUpload();
              else if (tab === 'url') handleUrl();
              else handleText();
            }}
            className="flex items-center gap-2 px-5 py-2 text-sm font-medium bg-primary-container text-on-primary rounded-lg hover:opacity-90 disabled:opacity-50 active:scale-95 transition-all"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Add Source
          </button>
        </div>
      </div>
    </div>
  );
}
