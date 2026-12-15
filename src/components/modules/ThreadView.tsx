"use client";
import { useActionState, useCallback, useEffect, useRef, useState } from 'react';
import { sendMessage, refreshThread } from '@/app/actions/messages';
import type { FormState } from '@/app/actions/public';
import { ago, type MessageView } from '@/lib/messages';
import { inputClass } from '@/components/forms/Field';
import { cn } from '@/lib/utils';

const idle: FormState = { status: 'idle' };

/** Where a new message goes when the conversation does not exist yet. */
export type Target =
  | { kind: 'record'; module: string; recordId: string }
  | { kind: 'dm'; dmWith: string }
  | { kind: 'portal'; partnerId?: string };

export function ThreadView({ threadId, target, initial, empty, compact }: { threadId: string | null; target: Target; initial: MessageView[]; empty: string; compact?: boolean }) {
  const [messages, setMessages] = useState(initial);
  const [state, action, pending] = useActionState(sendMessage, idle);
  // A conversation created by the first message is adopted from the server's answer.
  const id = threadId ?? (state.status === 'success' ? state.message ?? null : null);
  const formRef = useRef<HTMLFormElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback((tid: string) => { refreshThread(tid).then(setMessages).catch(() => { /* keep what is shown */ }); }, []);

  // After a send, adopt the conversation id the server created (if it was new), clear the box, and reload.
  useEffect(() => {
    if (state.status !== 'success' || !state.message) return;
    formRef.current?.reset();
    refresh(state.message);
  }, [state, refresh]);

  // Keep it live while the page is open and visible.
  useEffect(() => {
    if (!id) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') refresh(id); }, 15_000);
    return () => clearInterval(t);
  }, [id, refresh]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }); }, [messages.length]);

  return (
    <div className="space-y-3">
      {messages.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : (
        <ul className={cn('space-y-3 overflow-y-auto pr-1', compact ? 'max-h-80' : 'max-h-[60vh]')} aria-live="polite">
          {messages.map((m) => (
            <li key={m.id} className={cn('flex flex-col', m.mine ? 'items-end' : 'items-start')}>
              <div className={cn('max-w-[85%] whitespace-pre-line break-words rounded-2xl px-4 py-2 text-sm', m.mine ? 'bg-primary-deep text-white' : 'bg-muted')}>{m.body}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {m.mine ? 'You' : m.senderName} · {ago(m.at)}
                {m.mine && m.seenBy.length > 0 && <span className="ml-1 font-medium text-primary">· Seen{m.seenBy.length <= 2 ? ` by ${m.seenBy.join(', ')}` : ` by ${m.seenBy.length} people`}</span>}
              </p>
            </li>
          ))}
          <div ref={endRef} />
        </ul>
      )}
      <form ref={formRef} action={action} className="space-y-2">
        {id ? <input type="hidden" name="thread_id" value={id} /> : null}
        {!id && target.kind === 'record' && <><input type="hidden" name="module" value={target.module} /><input type="hidden" name="record_id" value={target.recordId} /></>}
        {!id && target.kind === 'dm' && <input type="hidden" name="dm_with" value={target.dmWith} />}
        {!id && target.kind === 'portal' && (target.partnerId ? <input type="hidden" name="partner_id" value={target.partnerId} /> : <input type="hidden" name="portal" value="1" />)}
        <label className="sr-only" htmlFor={`msg-${target.kind}`}>Message</label>
        <textarea id={`msg-${target.kind}`} name="body" rows={compact ? 2 : 3} maxLength={2000} required placeholder="Write a message" className={`${inputClass} resize-y`}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); formRef.current?.requestSubmit(); } }} />
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Ctrl+Enter to send</p>
          <button type="submit" disabled={pending} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">{pending ? 'Sending…' : 'Send'}</button>
        </div>
        {state.status === 'error' && <p role="alert" className="text-sm text-error">{state.message}</p>}
      </form>
    </div>
  );
}
