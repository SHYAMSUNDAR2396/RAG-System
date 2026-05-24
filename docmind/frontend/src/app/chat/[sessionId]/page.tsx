import { redirect } from 'next/navigation';

export default function ChatPage({
  params,
}: {
  params: { sessionId: string };
}) {
  redirect(`/studio/${params.sessionId}`);
}
