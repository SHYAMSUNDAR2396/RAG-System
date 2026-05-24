'use client';

import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '@/lib/store';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Send, Mic, Copy, ThumbsUp, Loader2 } from 'lucide-react';
import { AssistantMarkdown } from '../chat/AssistantMarkdown';

const SUGGESTIONS = ['Summarize sources', 'Key takeaways', 'Explain main themes'];

export function ChatSidebar({
  notebookId,
  token,
  className,
}: {
  notebookId: string;
  token?: string;
  className?: string;
}) {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const {
    messages,
    isStreaming,
    retrievalMode,
    addMessage,
    appendToMessage,
    updateMessage,
    setIsStreaming,
    setCurrentSources,
    highlightedSourceIndex,
    setHighlightedSourceIndex,
    selectedSourceIds,
  } = useAppStore();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const sendMessage = async (text: string) => {
    if (!text.trim() || isStreaming || !token) return;
    setInput('');

    addMessage({ role: 'user', content: text });
    const assistantId = addMessage({ role: 'assistant', content: '', isStreaming: true });
    setIsStreaming(true);

    const selected =
      selectedSourceIds.size > 0
        ? Array.from(selectedSourceIds)
        : undefined;

    try {
      for await (const event of api.streamChat(
        token,
        notebookId,
        text,
        retrievalMode,
        selected
      )) {
        if (event.token) appendToMessage(assistantId, event.token);
        if (event.done) {
          const doneUpdates: Parameters<typeof updateMessage>[1] = {
            isStreaming: false,
            sources: event.sources,
          };
          if (event.error) {
            doneUpdates.content = `**Error:** ${event.error}`;
          }
          updateMessage(assistantId, doneUpdates);
          if (event.sources) setCurrentSources(event.sources);
        }
      }
    } catch (e: unknown) {
      updateMessage(assistantId, {
        content: `**Error:** ${e instanceof Error ? e.message : 'Connection failed'}`,
        isStreaming: false,
      });
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <main
      className={cn(
        'h-full flex flex-col bg-surface-container-low border-x border-outline-variant min-w-0',
        className
      )}
    >
      <div className="shrink-0 px-6 py-4 border-b border-outline-variant/30">
        <h2 className="text-lg font-semibold text-on-surface">Research Assistant</h2>
        <p className="text-sm text-on-surface-variant">
          {selectedSourceIds.size > 0
            ? `Searching ${selectedSourceIds.size} selected source(s)`
            : 'Answers use all sources in this notebook'}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4 custom-scrollbar">
        <div className="max-w-4xl mx-auto space-y-6">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-16 px-4">
              <p className="text-on-surface-variant text-base mb-6">
                Add sources, then ask questions. Citations link to your uploads.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => sendMessage(s)}
                    disabled={isStreaming || !token}
                    className="text-sm font-semibold text-primary bg-primary/5 hover:bg-primary/10 px-4 py-2 rounded-full border border-primary/20 transition-all disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  'flex',
                  msg.role === 'user' ? 'justify-end' : 'flex-col gap-2'
                )}
              >
                {msg.role === 'user' ? (
                  <div className="bg-secondary-container text-on-secondary-container px-5 py-3 rounded-2xl rounded-tr-none max-w-[80%] text-base shadow-sm">
                    {msg.content}
                  </div>
                ) : (
                  <>
                    <div className="bg-surface-container-highest text-on-surface px-5 py-4 rounded-2xl rounded-tl-none w-full max-w-[90%] shadow-md border border-outline-variant/20">
                      <AssistantMarkdown
                        content={msg.content}
                        isStreaming={msg.isStreaming}
                      />
                      {msg.sources && msg.sources.length > 0 && !msg.isStreaming && (
                        <div className="mt-4 pt-3 border-t border-outline-variant/30 flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider">
                            Sources
                          </span>
                          {msg.sources.map((src, idx) => (
                            <button
                              key={idx}
                              title={src.filename}
                              onMouseEnter={() => setHighlightedSourceIndex(idx)}
                              onMouseLeave={() => setHighlightedSourceIndex(null)}
                              className={cn(
                                'text-[10px] font-bold px-2 py-1 rounded border transition-all',
                                highlightedSourceIndex === idx
                                  ? 'bg-primary/30 border-primary text-primary'
                                  : 'bg-primary/10 text-primary border-primary/20 hover:bg-primary/20'
                              )}
                            >
                              [{idx + 1}] {src.filename}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {!msg.isStreaming && msg.content && (
                      <div className="flex gap-2 px-1">
                        <button
                          type="button"
                          onClick={() => navigator.clipboard.writeText(msg.content)}
                          className="p-1 hover:bg-white/5 rounded text-on-surface-variant"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          className="p-1 hover:bg-white/5 rounded text-on-surface-variant"
                        >
                          <ThumbsUp className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className="shrink-0 px-6 py-4 border-t border-outline-variant/30">
        <div className="max-w-4xl mx-auto">
          {messages.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  disabled={isStreaming || !token}
                  className="text-[11px] font-semibold text-primary bg-primary/5 hover:bg-primary/10 px-3 py-1.5 rounded-full border border-primary/20 transition-all disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          <div className="bg-surface-container-high rounded-2xl p-1.5 pl-5 flex items-center border border-outline-variant/30 focus-within:border-primary focus-within:shadow-[0_0_15px_rgba(74,144,226,0.2)] transition-all">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage(input)}
              placeholder="Ask about your sources…"
              disabled={isStreaming || !token}
              className="flex-1 bg-transparent border-none text-base text-on-surface py-3.5 focus:outline-none focus:ring-0 placeholder:text-outline"
            />
            <div className="flex items-center gap-1 pr-1">
              <button type="button" className="p-2 text-on-surface-variant hover:text-primary">
                <Mic className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || isStreaming || !token}
                className="bg-primary text-on-primary p-2 rounded-xl hover:bg-primary-fixed-dim transition-all active:scale-90 disabled:opacity-50"
              >
                {isStreaming ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
