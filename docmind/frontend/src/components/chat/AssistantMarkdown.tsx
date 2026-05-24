'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

export function AssistantMarkdown({
  content,
  isStreaming,
  className,
}: {
  content: string;
  isStreaming?: boolean;
  className?: string;
}) {
  if (!content && !isStreaming) {
    return (
      <p className="text-sm text-on-surface-variant italic">No response generated.</p>
    );
  }

  return (
    <div
      className={cn(
        'prose prose-sm max-w-none',
        'prose-invert prose-p:text-on-surface prose-p:leading-relaxed prose-p:my-2',
        'prose-headings:text-on-surface prose-headings:font-semibold prose-headings:mt-4 prose-headings:mb-2',
        'prose-strong:text-on-surface prose-strong:font-semibold',
        'prose-ul:my-2 prose-ol:my-2 prose-li:text-on-surface prose-li:my-0.5',
        'prose-a:text-primary prose-a:no-underline hover:prose-a:underline',
        'prose-code:text-primary prose-code:bg-surface-container prose-code:px-1 prose-code:py-0.5 prose-code:rounded',
        'prose-pre:bg-surface-container prose-pre:border prose-pre:border-outline-variant/40',
        'prose-blockquote:border-primary/40 prose-blockquote:text-on-surface-variant',
        className
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
      {isStreaming && (
        <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-0.5 align-middle rounded-sm" />
      )}
    </div>
  );
}
