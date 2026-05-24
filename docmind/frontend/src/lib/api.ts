import {
  Document,
  Notebook,
  Note,
  RetrievalMode,
  Settings,
  HealthResponse,
  Message,
} from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export class ApiError extends Error {
  constructor(public detail: string) {
    super(detail);
    this.name = 'ApiError';
  }
}

function authHeaders(token: string, extra?: HeadersInit): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = 'An unknown error occurred';
    try {
      const data = await res.json();
      detail = data.detail || data.error || detail;
    } catch {
      // Ignored
    }
    throw new ApiError(detail);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  // ─── Notebooks ────────────────────────────────────────────────────

  async createNotebook(token: string, title = 'Untitled Research'): Promise<Notebook> {
    const res = await fetch(`${API_URL}/api/notebooks`, {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title }),
    });
    return handleResponse<Notebook>(res);
  },

  async listNotebooks(token: string): Promise<Notebook[]> {
    const res = await fetch(`${API_URL}/api/notebooks`, {
      headers: authHeaders(token),
    });
    const data = await handleResponse<{ notebooks: Notebook[] }>(res);
    return data.notebooks;
  },

  async getNotebook(token: string, notebookId: string): Promise<Notebook> {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}`, {
      headers: authHeaders(token),
    });
    return handleResponse<Notebook>(res);
  },

  async updateNotebook(
    token: string,
    notebookId: string,
    title: string
  ): Promise<Notebook> {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}`, {
      method: 'PATCH',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title }),
    });
    return handleResponse<Notebook>(res);
  },

  async deleteNotebook(token: string, notebookId: string): Promise<void> {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await handleResponse(res);
  },

  // ─── Documents (notebook-scoped) ──────────────────────────────────

  async getDocuments(token: string, notebookId: string): Promise<Document[]> {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}/documents`, {
      headers: authHeaders(token),
    });
    const data = await handleResponse<{ documents: Document[] }>(res);
    return data.documents;
  },

  async uploadDocument(
    token: string,
    notebookId: string,
    file: File
  ): Promise<Document> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(
      `${API_URL}/api/notebooks/${notebookId}/documents/upload`,
      {
        method: 'POST',
        headers: authHeaders(token),
        body: formData,
      }
    );
    return handleResponse<Document>(res);
  },

  async ingestText(
    token: string,
    notebookId: string,
    title: string,
    content: string
  ): Promise<Document> {
    const res = await fetch(
      `${API_URL}/api/notebooks/${notebookId}/documents/text`,
      {
        method: 'POST',
        headers: authHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ title, content }),
      }
    );
    return handleResponse<Document>(res);
  },

  async ingestUrl(
    token: string,
    notebookId: string,
    url: string,
    title?: string
  ): Promise<Document> {
    const res = await fetch(
      `${API_URL}/api/notebooks/${notebookId}/documents/url`,
      {
        method: 'POST',
        headers: authHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ url, title }),
      }
    );
    return handleResponse<Document>(res);
  },

  async deleteDocument(
    token: string,
    notebookId: string,
    docId: string
  ): Promise<void> {
    const res = await fetch(
      `${API_URL}/api/notebooks/${notebookId}/documents/${docId}`,
      {
        method: 'DELETE',
        headers: authHeaders(token),
      }
    );
    await handleResponse(res);
  },

  // ─── Chat (notebook-scoped) ───────────────────────────────────────

  async getHistory(
    token: string,
    notebookId: string
  ): Promise<{ role: string; content: string }[]> {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}/history`, {
      headers: authHeaders(token),
    });
    const data = await handleResponse<{ messages: { role: string; content: string }[] }>(
      res
    );
    return data.messages;
  },

  async clearHistory(token: string, notebookId: string): Promise<void> {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}/history`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await handleResponse(res);
  },

  async *streamChat(
    token: string,
    notebookId: string,
    question: string,
    retrievalMode: RetrievalMode,
    selectedDocIds?: string[]
  ) {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}/chat`, {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        notebook_id: notebookId,
        question,
        retrieval_mode: retrievalMode,
        selected_doc_ids: selectedDocIds ?? [],
      }),
    });

    if (!res.ok) {
      await handleResponse(res);
      return;
    }

    if (!res.body) {
      throw new Error('Response body is null');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const dataStr = line.slice(6);
          if (dataStr.trim()) {
            try {
              yield JSON.parse(dataStr);
            } catch (err) {
              console.error('Failed to parse SSE data:', dataStr, err);
            }
          }
        }
      }
    }
  },

  // ─── Notes ────────────────────────────────────────────────────────

  async getNotes(token: string, notebookId: string): Promise<Note[]> {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}/notes`, {
      headers: authHeaders(token),
    });
    const data = await handleResponse<{
      notes: {
        note_id: string;
        title: string;
        content: string;
        created_at: string;
        ai_generated?: boolean;
      }[];
    }>(res);
    return data.notes.map((n) => ({
      id: n.note_id,
      title: n.title,
      content: n.content,
      createdAt: n.created_at,
      aiGenerated: n.ai_generated,
    }));
  },

  async createNote(
    token: string,
    notebookId: string,
    note: { title: string; content: string; aiGenerated?: boolean }
  ): Promise<Note> {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}/notes`, {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        title: note.title,
        content: note.content,
        ai_generated: note.aiGenerated ?? false,
      }),
    });
    const n = await handleResponse<{
      note_id: string;
      title: string;
      content: string;
      created_at: string;
      ai_generated?: boolean;
    }>(res);
    return {
      id: n.note_id,
      title: n.title,
      content: n.content,
      createdAt: n.created_at,
      aiGenerated: n.ai_generated,
    };
  },

  async synthesize(
    token: string,
    notebookId: string,
    synthesisType: 'study_guide' | 'briefing' | 'faq' | 'timeline',
    retrievalMode: RetrievalMode = 'hybrid_rerank'
  ): Promise<Note> {
    const res = await fetch(`${API_URL}/api/notebooks/${notebookId}/synthesize`, {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        synthesis_type: synthesisType,
        retrieval_mode: retrievalMode,
      }),
    });
    const n = await handleResponse<{
      note_id: string;
      title: string;
      content: string;
      created_at: string;
      ai_generated?: boolean;
    }>(res);
    return {
      id: n.note_id,
      title: n.title,
      content: n.content,
      createdAt: n.created_at,
      aiGenerated: true,
    };
  },

  // ─── Settings / Health ────────────────────────────────────────────

  async getSettings(token: string): Promise<Settings> {
    const res = await fetch(`${API_URL}/api/settings`, {
      headers: authHeaders(token),
    });
    return handleResponse<Settings>(res);
  },

  async updateSettings(token: string, updates: Partial<Settings>): Promise<Settings> {
    const res = await fetch(`${API_URL}/api/settings`, {
      method: 'PUT',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    return handleResponse<Settings>(res);
  },

  async getHealth(): Promise<HealthResponse> {
    const res = await fetch(`${API_URL}/api/health`);
    return handleResponse<HealthResponse>(res);
  },
};

export function historyToMessages(
  history: { role: string; content: string }[]
): Omit<Message, 'id'>[] {
  return history.map((m) => ({
    role: m.role as 'user' | 'assistant',
    content: m.content,
  }));
}
