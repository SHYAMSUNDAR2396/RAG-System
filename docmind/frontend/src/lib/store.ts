import { create } from 'zustand';
import { generateId } from '@/lib/utils';
import { Document, Message, Note, RetrievalMode, SourceChunk } from '@/types';

interface AppState {
  notebookId: string;
  setNotebookId: (id: string) => void;
  resetNotebookState: () => void;

  messages: Message[];
  setMessages: (msgs: Message[]) => void;
  isStreaming: boolean;

  documents: Document[];
  setDocuments: (docs: Document[]) => void;
  addDocument: (doc: Document) => void;
  removeDocument: (docId: string) => void;
  selectedSourceIds: Set<string>;
  toggleSourceSelection: (docId: string) => void;

  notes: Note[];
  setNotes: (notes: Note[]) => void;
  addNote: (note: Note) => void;
  noteSearch: string;
  setNoteSearch: (q: string) => void;

  notebookTitle: string;
  setNotebookTitle: (t: string) => void;
  addSourceOpen: boolean;
  setAddSourceOpen: (open: boolean) => void;

  retrievalMode: RetrievalMode;
  setRetrievalMode: (m: RetrievalMode) => void;

  currentSources: SourceChunk[];
  setCurrentSources: (sources: SourceChunk[]) => void;
  highlightedSourceIndex: number | null;
  setHighlightedSourceIndex: (idx: number | null) => void;

  addMessage: (msg: Omit<Message, 'id'>) => string;
  appendToMessage: (id: string, token: string) => void;
  updateMessage: (id: string, updates: Partial<Message>) => void;
  setIsStreaming: (is: boolean) => void;
  clearChat: () => void;

  /** @deprecated use notebookId */
  sessionId: string;
  setSessionId: (id: string) => void;
}

const emptyNotebookState = {
  messages: [] as Message[],
  documents: [] as Document[],
  notes: [] as Note[],
  selectedSourceIds: new Set<string>(),
  currentSources: [] as SourceChunk[],
  highlightedSourceIndex: null as number | null,
  notebookTitle: 'Untitled Research',
  noteSearch: '',
};

export const useAppStore = create<AppState>((set) => ({
  notebookId: '',
  setNotebookId: (id) => set({ notebookId: id, sessionId: id }),
  sessionId: '',
  setSessionId: (id) => set({ notebookId: id, sessionId: id }),
  resetNotebookState: () =>
    set({
      ...emptyNotebookState,
      selectedSourceIds: new Set(),
    }),

  ...emptyNotebookState,
  isStreaming: false,

  setMessages: (msgs) =>
    set({
      messages: msgs.map((m) => ({ ...m, id: m.id || generateId() })),
    }),

  setDocuments: (docs) => set({ documents: docs }),
  addDocument: (doc) =>
    set((state) => ({ documents: [...state.documents, doc] })),
  removeDocument: (docId) =>
    set((state) => {
      const next = new Set(state.selectedSourceIds);
      next.delete(docId);
      return {
        documents: state.documents.filter((d) => d.doc_id !== docId),
        selectedSourceIds: next,
      };
    }),
  toggleSourceSelection: (docId) =>
    set((state) => {
      const next = new Set(state.selectedSourceIds);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return { selectedSourceIds: next };
    }),

  setNotes: (notes) => set({ notes }),
  addNote: (note) => set((state) => ({ notes: [note, ...state.notes] })),
  setNoteSearch: (q) => set({ noteSearch: q }),

  setNotebookTitle: (t) => set({ notebookTitle: t }),
  addSourceOpen: false,
  setAddSourceOpen: (open) => set({ addSourceOpen: open }),

  retrievalMode: 'hybrid_rerank',
  setRetrievalMode: (m) => set({ retrievalMode: m }),

  setCurrentSources: (sources) => set({ currentSources: sources }),
  setHighlightedSourceIndex: (idx) => set({ highlightedSourceIndex: idx }),

  addMessage: (msg) => {
    const id = generateId();
    set((state) => ({
      messages: [...state.messages, { ...msg, id }],
    }));
    return id;
  },
  appendToMessage: (id, token) =>
    set((state) => ({
      messages: state.messages.map((msg) =>
        msg.id === id ? { ...msg, content: msg.content + token } : msg
      ),
    })),
  updateMessage: (id, updates) =>
    set((state) => {
      const clean = Object.fromEntries(
        Object.entries(updates).filter(([, v]) => v !== undefined)
      ) as Partial<Message>;
      return {
        messages: state.messages.map((msg) =>
          msg.id === id ? { ...msg, ...clean } : msg
        ),
      };
    }),
  setIsStreaming: (is) => set({ isStreaming: is }),
  clearChat: () => set({ messages: [], currentSources: [] }),
}));

// Legacy alias for old chat route
export const useAppStoreLegacy = useAppStore;
