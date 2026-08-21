'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/primitives';
import { Avatar } from '@/components/ui/badges';
import { useCurrentAnalyst } from '@/components/providers';
import { addCommentAction } from '@/lib/actions/views';
import { formatDateTime } from '@/lib/utils';

/** Deliberately minimal — notes against a discussion or a view, not a chat app. */
export function CommentThread({
  comments,
  discussionId,
  viewId,
}: {
  comments: Array<{ id: string; text: string; createdAt: Date; user: { id: string; name: string; avatarColor: string | null } }>;
  discussionId?: string;
  viewId?: string;
}) {
  const router = useRouter();
  const { current } = useCurrentAnalyst();
  const [text, setText] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (!current) {
      setError('Select a current analyst first');
      return;
    }
    setSaving(true);
    setError(null);
    const fd = new FormData();
    fd.set('text', text);
    fd.set('userId', current.id);
    if (discussionId) fd.set('discussionId', discussionId);
    if (viewId) fd.set('viewId', viewId);
    const res = await addCommentAction(fd);
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not post the comment');
      return;
    }
    setText('');
    router.refresh();
  };

  return (
    <div>
      {comments.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-muted-foreground">No comments yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-2.5 px-4 py-3">
              <Avatar name={c.user.name} color={c.user.avatarColor} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-medium">{c.user.name}</span>
                  <time className="text-2xs text-muted-foreground">{formatDateTime(c.createdAt)}</time>
                </div>
                <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed">{c.text}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submit} className="flex items-start gap-2 border-t border-border p-3">
        {current ? <Avatar name={current.name} color={current.avatarColor} size="md" /> : null}
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder={current ? `Add a note as ${current.name}…` : 'Select a current analyst to comment'}
          className="min-h-[38px] flex-1"
        />
        <Button type="submit" size="sm" disabled={saving || !text.trim()}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
        </Button>
      </form>
      {error ? <p className="px-4 pb-2 text-2xs text-destructive">{error}</p> : null}
    </div>
  );
}
