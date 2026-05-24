'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { api, historyToMessages } from '@/lib/api';
import { useAppStore } from '@/lib/store';
import { generateId } from '@/lib/utils';
import { toast } from 'sonner';

export function useNotebookData(notebookId: string) {
  const { data: session, status } = useSession();
  const token = session?.accessToken as string | undefined;
  const loadedRef = useRef<string | null>(null);

  const {
    documents,
    setNotebookId,
    resetNotebookState,
    setNotebookTitle,
    setDocuments,
    setMessages,
    setNotes,
  } = useAppStore();

  useEffect(() => {
    loadedRef.current = null;
  }, [notebookId]);

  useEffect(() => {
    if (!notebookId || status !== 'authenticated' || !token) return;
    if (loadedRef.current === notebookId) return;

    loadedRef.current = notebookId;
    resetNotebookState();
    setNotebookId(notebookId);

    (async () => {
      try {
        const [nb, docs, history, notes] = await Promise.all([
          api.getNotebook(token, notebookId),
          api.getDocuments(token, notebookId),
          api.getHistory(token, notebookId),
          api.getNotes(token, notebookId),
        ]);
        setNotebookTitle(nb.title);
        setDocuments(docs);
        setMessages(
          historyToMessages(history).map((m) => ({ ...m, id: generateId() }))
        );
        setNotes(notes);
      } catch {
        toast.error('Failed to load notebook');
      }
    })();
  }, [
    notebookId,
    token,
    status,
    setNotebookId,
    resetNotebookState,
    setNotebookTitle,
    setDocuments,
    setMessages,
    setNotes,
  ]);

  useEffect(() => {
    if (!token || !notebookId) return;
    const hasProcessing = documents.some((d) => d.status === 'processing');
    if (!hasProcessing) return;

    const interval = setInterval(() => {
      api
        .getDocuments(token, notebookId)
        .then(setDocuments)
        .catch(() => {});
    }, 3000);
    return () => clearInterval(interval);
  }, [documents, token, notebookId, setDocuments]);

  return { token, status, session };
}
