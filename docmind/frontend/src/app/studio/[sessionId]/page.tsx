'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ResearchStudio } from '@/components/studio/ResearchStudio';
import { useNotebookData } from '@/hooks/useNotebookData';
import { Loader2 } from 'lucide-react';

export default function StudioPage({ params }: { params: { sessionId: string } }) {
  const router = useRouter();
  const notebookId = params.sessionId;
  const { status } = useNotebookData(notebookId);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/auth/signin');
    }
  }, [status, router]);

  if (status === 'loading' || status === 'unauthenticated') {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  return <ResearchStudio notebookId={notebookId} />;
}
