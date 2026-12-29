import { useState } from 'react';
import { Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';

export function ConversationBar() {
  const conversations = useIdeStore((s) => s.conversations);
  const activeId = useIdeStore((s) => s.activeConversationId);
  const sending = useIdeStore((s) => s.chatSending);
  const newConversation = useIdeStore((s) => s.newConversation);
  const switchConversation = useIdeStore((s) => s.switchConversation);
  const renameConversation = useIdeStore((s) => s.renameConversation);
  const deleteConversation = useIdeStore((s) => s.deleteConversation);

  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const active = conversations.find((c) => c.id === activeId) ?? null;
  const btn =
    'rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)] disabled:opacity-40';

  const finishRename = async (save: boolean) => {
    if (save && active) await renameConversation(active.id, draft);
    setRenaming(false);
  };

  return (
    <div
      aria-label="Conversations"
      className="flex items-center gap-1 border-b border-[var(--color-border-hairline)] bg-[var(--color-chrome)] px-2.5 py-1.5"
    >
      {renaming && active ? (
        <>
          <input
            autoFocus
            aria-label="Conversation title"
            value={draft}
            maxLength={80}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void finishRename(true);
              if (e.key === 'Escape') void finishRename(false);
            }}
            className="min-w-0 flex-1 rounded border border-[var(--color-accent)] bg-[var(--color-canvas)] px-2 py-1 text-[11px] text-[var(--color-ink-primary)] outline-none"
          />
          <button type="button" aria-label="Save title" className={btn} onClick={() => void finishRename(true)}>
            <Check className="h-3.5 w-3.5" />
          </button>
          <button type="button" aria-label="Cancel rename" className={btn} onClick={() => void finishRename(false)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      ) : confirmDelete && active ? (
        <>
          <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--color-caution)]">Delete “{active.title}”?</span>
          <button
            type="button"
            aria-label="Confirm delete conversation"
            className={btn}
            onClick={() => {
              setConfirmDelete(false);
              void deleteConversation(active.id);
            }}
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          <button type="button" aria-label="Keep conversation" className={btn} onClick={() => setConfirmDelete(false)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      ) : (
        <>
          <select
            aria-label="Switch conversation"
            value={activeId ?? ''}
            disabled={sending}
            onChange={(e) => void switchConversation(e.target.value)}
            className="min-w-0 flex-1 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-1 text-[11px] text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)] disabled:opacity-60"
          >
            {!active && <option value="">New conversation</option>}
            {conversations.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({c.messageCount})
              </option>
            ))}
          </select>
          <button type="button" aria-label="New conversation" title="New conversation" disabled={sending} className={btn} onClick={() => void newConversation()}>
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Rename conversation"
            title="Rename"
            disabled={!active || sending}
            className={btn}
            onClick={() => {
              setDraft(active?.title ?? '');
              setRenaming(true);
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Delete conversation"
            title="Delete"
            disabled={!active || sending}
            className={btn}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </div>
  );
}
